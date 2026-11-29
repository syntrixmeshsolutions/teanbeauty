import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import { readSiteSettings } from "@/lib/booking/server-helpers";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: bookingId } = await params;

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

  // 1. Fetch booking and verify ownership (user_id, profile_id, or guest_email matching user.email)
  const { data: booking, error: fetchErr } = await adminClient
    .from("bookings")
    .select("id, status, start_at, guest_email, user_id, profile_id")
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) {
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

  if (booking.status !== "confirmed") {
    return NextResponse.json(
      { error: "Only confirmed bookings can be cancelled." },
      { status: 400 }
    );
  }

  // 2. Verify cancellation cutoff from site_settings
  const settings = await readSiteSettings(adminClient);
  const cutoffMs = settings.cancellation_cutoff_hours * 60 * 60 * 1000;
  const startMs = Date.parse(booking.start_at);
  const msUntilAppointment = startMs - Date.now();

  if (msUntilAppointment < cutoffMs) {
    return NextResponse.json(
      {
        code: "too_late_to_cancel",
        error: `Online cancellation is only available up to ${settings.cancellation_cutoff_hours} hours before your appointment. Please contact the salon directly on (03) 9000 0000.`,
      },
      { status: 400 }
    );
  }

  // 3. Mark booking as cancelled
  const { error: cancelErr } = await adminClient
    .from("bookings")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancel_reason: "cancelled_by_customer_account",
      updated_at: new Date().toISOString(),
    })
    .eq("id", bookingId);

  if (cancelErr) {
    return NextResponse.json(
      { error: "Could not cancel booking. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, bookingId });
}
