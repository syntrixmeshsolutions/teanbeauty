import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck } from "@/lib/admin/types";

export async function GET(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const { searchParams } = new URL(request.url);

  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const status = searchParams.get("status");
  const serviceId = searchParams.get("serviceId");
  const query = searchParams.get("q")?.trim().toLowerCase();

  let bookingsQuery = adminClient
    .from("bookings")
    .select(`
      id,
      reference,
      profile_id,
      user_id,
      start_at,
      end_at,
      blocked_until,
      status,
      hold_expires_at,
      guest_name,
      guest_email,
      guest_mobile,
      notes,
      total_cents,
      cancelled_at,
      cancel_reason,
      admin_override,
      created_at,
      updated_at
    `)
    .order("start_at", { ascending: true });

  if (startDate) {
    bookingsQuery = bookingsQuery.gte("start_at", `${startDate}T00:00:00Z`);
  }
  if (endDate) {
    bookingsQuery = bookingsQuery.lte("start_at", `${endDate}T23:59:59Z`);
  }
  if (status && status !== "all") {
    bookingsQuery = bookingsQuery.eq("status", status);
  }

  const { data: rawBookings, error: bookingsErr } = await bookingsQuery;

  if (bookingsErr) {
    console.error("Error fetching admin bookings:", bookingsErr);
    return NextResponse.json({ error: "Failed to fetch bookings" }, { status: 500 });
  }

  if (!rawBookings || rawBookings.length === 0) {
    return NextResponse.json({ bookings: [] });
  }

  const bookingIds = rawBookings.map((b) => b.id);

  // Fetch items and safety checks for all retrieved bookings
  const [{ data: items }, { data: safetyChecks }] = await Promise.all([
    adminClient
      .from("booking_items")
      .select("id, booking_id, service_id, option_id, service_name, option_label, price_cents, block_minutes")
      .in("booking_id", bookingIds),
    adminClient
      .from("booking_safety_checks")
      .select("id, booking_id, allergies, skin_conditions, pregnancy, recent_treatments, other_notes, confirmed_accurate, created_at, updated_at")
      .in("booking_id", bookingIds),
  ]);

  const itemsByBooking = new Map<string, AdminBookingItem[]>();
  for (const item of (items ?? []) as AdminBookingItem[]) {
    const list = itemsByBooking.get(item.booking_id) ?? [];
    list.push(item);
    itemsByBooking.set(item.booking_id, list);
  }

  const safetyByBooking = new Map<string, AdminSafetyCheck>();
  for (const sc of (safetyChecks ?? []) as AdminSafetyCheck[]) {
    safetyByBooking.set(sc.booking_id, sc);
  }

  let enrichedBookings: AdminBooking[] = rawBookings.map((b) => ({
    ...b,
    items: itemsByBooking.get(b.id) ?? [],
    safety_check: safetyByBooking.get(b.id) ?? null,
  }));

  // Filter by serviceId if provided
  if (serviceId && serviceId !== "all") {
    enrichedBookings = enrichedBookings.filter((b) =>
      b.items.some((item) => item.service_id === serviceId)
    );
  }

  // Filter by search query if provided (name, phone, email, reference)
  if (query) {
    enrichedBookings = enrichedBookings.filter((b) => {
      const name = (b.guest_name ?? "").toLowerCase();
      const email = (b.guest_email ?? "").toLowerCase();
      const mobile = (b.guest_mobile ?? "").toLowerCase();
      const ref = (b.reference ?? "").toLowerCase();
      return (
        name.includes(query) ||
        email.includes(query) ||
        mobile.includes(query) ||
        ref.includes(query)
      );
    });
  }

  return NextResponse.json({ bookings: enrichedBookings });
}

export async function POST(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const body = await request.json();

  const {
    customerName,
    customerEmail,
    customerMobile,
    startAt,
    items,
    notes,
    safetyCheck,
    adminOverride = false,
  } = body;

  if (!customerName || typeof customerName !== "string" || !customerName.trim()) {
    return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
  }

  if (!startAt || isNaN(Date.parse(startAt))) {
    return NextResponse.json({ error: "Valid start time is required" }, { status: 400 });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "At least one service must be selected" }, { status: 400 });
  }

  // 1. Fetch service details to compute duration and price
  const serviceIds = items.map((it: { serviceId: string }) => it.serviceId);
  const { data: dbServices, error: svcsErr } = await adminClient
    .from("services")
    .select("id, name, block_minutes, price_cents")
    .in("id", serviceIds);

  if (svcsErr || !dbServices) {
    return NextResponse.json({ error: "Failed to validate services" }, { status: 400 });
  }

  const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

  // Also fetch any service options
  const optionIds = items
    .map((it: { optionId?: string }) => it.optionId)
    .filter(Boolean) as string[];

  let optionMap = new Map<string, { label: string; price_adjustment_cents: number; duration_adjustment_min: number }>();
  if (optionIds.length > 0) {
    const { data: dbOptions } = await adminClient
      .from("service_options")
      .select("id, label, price_adjustment_cents, duration_adjustment_min")
      .in("id", optionIds);
    if (dbOptions) {
      optionMap = new Map(dbOptions.map((o) => [o.id, o]));
    }
  }

  const settings = await readSiteSettings(adminClient);

  let totalBlockMinutes = 0;
  let totalPriceCents = 0;
  const processedItems = [];

  for (const it of items) {
    const svc = serviceMap.get(it.serviceId);
    if (!svc) continue;

    const opt = it.optionId ? optionMap.get(it.optionId) : null;
    const itemBlockMin = svc.block_minutes + (opt?.duration_adjustment_min ?? 0);
    const itemPriceCents = (svc.price_cents ?? 0) + (opt?.price_adjustment_cents ?? 0);

    totalBlockMinutes += itemBlockMin;
    totalPriceCents += itemPriceCents;

    processedItems.push({
      service_id: svc.id,
      option_id: it.optionId || null,
      service_name: svc.name,
      option_label: opt?.label || null,
      price_cents: itemPriceCents,
      block_minutes: itemBlockMin,
    });
  }

  if (totalBlockMinutes <= 0) {
    totalBlockMinutes = 15;
  }

  const startDate = new Date(startAt);
  const endDate = new Date(startDate.getTime() + totalBlockMinutes * 60000);
  const blockedUntil = new Date(endDate.getTime() + settings.buffer_minutes * 60000);

  const startIso = startDate.toISOString();
  const endIso = endDate.toISOString();
  const blockedUntilIso = blockedUntil.toISOString();

  // 2. Check for slot clash if not overridden
  if (!adminOverride) {
    // Check overlapping bookings
    const { data: overlappingBookings } = await adminClient
      .from("bookings")
      .select("id, reference, guest_name, start_at, blocked_until, status")
      .in("status", ["held", "confirmed"])
      .lt("start_at", blockedUntilIso)
      .gt("blocked_until", startIso);

    if (overlappingBookings && overlappingBookings.length > 0) {
      const clash = overlappingBookings[0];
      return NextResponse.json(
        {
          error: `Slot overlaps with existing booking ${clash.reference} (${clash.guest_name ?? "Client"}). Check "Override availability rule" to schedule anyway.`,
          conflict: true,
        },
        { status: 409 }
      );
    }

    // Check time off
    const { data: overlappingTimeOff } = await adminClient
      .from("time_off")
      .select("id, reason, start_at, end_at")
      .lt("start_at", endIso)
      .gt("end_at", startIso);

    if (overlappingTimeOff && overlappingTimeOff.length > 0) {
      return NextResponse.json(
        {
          error: `Slot falls during scheduled salon closure (${overlappingTimeOff[0].reason || "Closed"}). Check "Override availability rule" to schedule anyway.`,
          conflict: true,
        },
        { status: 409 }
      );
    }
  }

  // 3. Insert booking
  const { data: booking, error: insertBookingErr } = await adminClient
    .from("bookings")
    .insert({
      guest_name: customerName.trim(),
      guest_email: customerEmail?.trim() || null,
      guest_mobile: customerMobile?.trim() || null,
      start_at: startIso,
      end_at: endIso,
      blocked_until: blockedUntilIso,
      status: "confirmed",
      total_cents: totalPriceCents,
      notes: notes?.trim() || null,
      admin_override: Boolean(adminOverride),
    })
    .select()
    .single();

  if (insertBookingErr || !booking) {
    console.error("Error inserting admin booking:", insertBookingErr);
    if (insertBookingErr?.code === "23P01") {
      return NextResponse.json(
        {
          error: "Double-booking prevented by salon constraint. Check 'Override availability rule' to force this booking.",
          conflict: true,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to create booking" }, { status: 500 });
  }

  // 4. Insert booking items
  const itemsToInsert = processedItems.map((p) => ({
    ...p,
    booking_id: booking.id,
  }));

  const { data: createdItems, error: itemsErr } = await adminClient
    .from("booking_items")
    .insert(itemsToInsert)
    .select();

  if (itemsErr) {
    console.error("Error inserting booking items:", itemsErr);
  }

  // 5. Insert safety checks if provided
  let createdSafetyCheck: AdminSafetyCheck | null = null;
  if (safetyCheck) {
    const { data: scData, error: scErr } = await adminClient
      .from("booking_safety_checks")
      .insert({
        booking_id: booking.id,
        allergies: safetyCheck.allergies?.trim() || null,
        skin_conditions: safetyCheck.skinConditions?.trim() || null,
        pregnancy: safetyCheck.pregnancy?.trim() || null,
        recent_treatments: safetyCheck.recentTreatments?.trim() || null,
        other_notes: safetyCheck.otherNotes?.trim() || null,
        confirmed_accurate: safetyCheck.confirmedAccurate !== false,
      })
      .select()
      .single();

    if (scErr) {
      console.error("Error inserting safety check:", scErr);
    } else {
      createdSafetyCheck = scData as AdminSafetyCheck;
    }
  }

  const fullBooking: AdminBooking = {
    ...booking,
    items: (createdItems ?? []) as AdminBookingItem[],
    safety_check: createdSafetyCheck,
  };

  return NextResponse.json({ booking: fullBooking }, { status: 201 });
}
