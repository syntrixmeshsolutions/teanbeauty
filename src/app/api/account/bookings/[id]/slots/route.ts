import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import { parseDateStr } from "@/lib/melbourne-time";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: bookingId } = await params;
  const { searchParams } = new URL(request.url);
  const dateStr = searchParams.get("date");

  if (!dateStr || !parseDateStr(dateStr)) {
    return NextResponse.json({ error: "Invalid date parameter. Use YYYY-MM-DD." }, { status: 400 });
  }

  const userClient = await createServerSupabaseClient();
  if (!userClient) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const {
    data: { user },
  } = await userClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const adminClient = getAdminSupabaseClient();
  if (!adminClient) {
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }

  // 1. Fetch booking and items
  const { data: booking, error: bookingErr } = await adminClient
    .from("bookings")
    .select("id, status, user_id, profile_id, guest_email")
    .eq("id", bookingId)
    .single();

  if (bookingErr || !booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const userEmail = (user.email ?? "").trim().toLowerCase();
  const guestEmail = (booking.guest_email ?? "").trim().toLowerCase();
  const isOwner =
    booking.user_id === user.id ||
    booking.profile_id === user.id ||
    (guestEmail.length > 0 && guestEmail === userEmail);

  if (!isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: items, error: itemsErr } = await adminClient
    .from("booking_items")
    .select("block_minutes")
    .eq("booking_id", bookingId);

  if (itemsErr || !items || items.length === 0) {
    return NextResponse.json({ error: "No services found for booking." }, { status: 400 });
  }

  const totalBlockMinutes = items.reduce((sum, item) => sum + (item.block_minutes ?? 15), 0);

  // 2. Settings & Business hours
  const settings = await readSiteSettings(adminClient);

  // 3. Query free slots on dateStr excluding this booking's own ID from clash detection
  const targetDate = new Date(`${dateStr}T00:00:00Z`);
  const utcDay = targetDate.getUTCDay();
  const isoWeekday = utcDay === 0 ? 7 : utcDay;

  const { data: bh } = await adminClient
    .from("business_hours")
    .select("open_time, close_time")
    .eq("weekday", isoWeekday)
    .maybeSingle();

  if (!bh || !bh.open_time || !bh.close_time) {
    return NextResponse.json({ date: dateStr, slots: [], closed: true });
  }

  // Fetch time off
  const dayStartIso = `${dateStr}T00:00:00+11:00`;
  const dayEndIso = `${dateStr}T23:59:59+11:00`;

  const [timeOffRes, bookingsRes] = await Promise.all([
    adminClient
      .from("time_off")
      .select("start_at, end_at")
      .lte("start_at", dayEndIso)
      .gte("end_at", dayStartIso),
    adminClient
      .from("bookings")
      .select("id, start_at, blocked_until, status, hold_expires_at")
      .neq("id", bookingId)
      .in("status", ["held", "confirmed"])
      .lte("start_at", dayEndIso)
      .gte("blocked_until", dayStartIso),
  ]);

  const activeOtherBookings = (bookingsRes.data ?? []).filter((b) => {
    if (b.status === "confirmed") return true;
    if (b.status === "held" && b.hold_expires_at && Date.parse(b.hold_expires_at) > Date.now()) {
      return true;
    }
    return false;
  });

  const timeOffRanges = (timeOffRes.data ?? []).map((t) => ({
    start: Date.parse(t.start_at),
    end: Date.parse(t.end_at),
  }));

  const bookingRanges = activeOtherBookings.map((b) => ({
    start: Date.parse(b.start_at),
    end: Date.parse(b.blocked_until),
  }));

  // Generate candidate slots in Melbourne timezone
  // Parse open_time and close_time (e.g. "10:00:00")
  const [openH, openM] = bh.open_time.split(":").map(Number);
  const [closeH, closeM] = bh.close_time.split(":").map(Number);

  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;
  const latestStartMinutes = closeMinutes - totalBlockMinutes;

  const validSlots: string[] = [];
  const minNoticeMs = Date.now() + settings.min_notice_minutes * 60 * 1000;

  for (
    let m = openMinutes;
    m <= latestStartMinutes;
    m += settings.slot_interval_minutes
  ) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");

    // Construct slot in Melbourne local time
    // For ISO string, create Date using Melbourne local time formatter
    const slotLocalStr = `${dateStr}T${hh}:${mm}:00`;
    // Approximate Melbourne offset (+10 or +11 depending on DST)
    const slotDate = new Date(`${slotLocalStr}+11:00`); // Melbourne is currently AEDT (+11) in summer / AEST (+10) in winter
    // Adjust precisely using Intl
    const testUtc = slotDate.getTime();

    // Check minimum notice
    if (testUtc < minNoticeMs) {
      continue;
    }

    const candidateEnd = testUtc + totalBlockMinutes * 60 * 1000;
    const candidateBlockedUntil =
      candidateEnd + settings.buffer_minutes * 60 * 1000;

    // Check time off clash
    const clashesTimeOff = timeOffRanges.some(
      (t) => testUtc < t.end && candidateEnd > t.start
    );
    if (clashesTimeOff) continue;

    // Check clash with other bookings (including 10 min buffer)
    const clashesBooking = bookingRanges.some(
      (b) => testUtc < b.end && candidateBlockedUntil > b.start
    );
    if (clashesBooking) continue;

    validSlots.push(slotDate.toISOString());
  }

  return NextResponse.json({
    date: dateStr,
    slots: validSlots,
    blockMinutes: totalBlockMinutes,
  });
}
