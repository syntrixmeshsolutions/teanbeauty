import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck } from "@/lib/admin/types";

type BookingWithRelations = Omit<AdminBooking, "items" | "safety_check"> & {
  booking_items?: AdminBookingItem[] | null;
  booking_safety_checks?: AdminSafetyCheck | AdminSafetyCheck[] | null;
};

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
      updated_at,
      booking_items (
        id,
        booking_id,
        service_id,
        option_id,
        service_name,
        option_label,
        price_cents,
        block_minutes
      ),
      booking_safety_checks (
        id,
        booking_id,
        allergies,
        skin_conditions,
        pregnancy,
        recent_treatments,
        other_notes,
        confirmed_accurate,
        created_at,
        updated_at
      )
    `)
    .order("start_at", { ascending: true })
    .limit(200);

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

  let enrichedBookings: AdminBooking[] = (rawBookings as BookingWithRelations[]).map((b) => {
    const sc = Array.isArray(b.booking_safety_checks)
      ? b.booking_safety_checks[0] ?? null
      : b.booking_safety_checks ?? null;
    return {
      ...b,
      items: b.booking_items ?? [],
      safety_check: sc,
    };
  });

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

  // 1. Fetch service details, options, and settings IN PARALLEL
  const serviceIds = items.map((it: { serviceId: string }) => it.serviceId);
  const optionIds = items
    .map((it: { optionId?: string }) => it.optionId)
    .filter(Boolean) as string[];

  const [servicesRes, optionsRes, settings] = await Promise.all([
    adminClient
      .from("services")
      .select("id, name, block_minutes, price_cents")
      .in("id", serviceIds),
    optionIds.length > 0
      ? adminClient
          .from("service_options")
          .select("id, label, price_adjustment_cents, duration_adjustment_min")
          .in("id", optionIds)
      : Promise.resolve({ data: [] }),
    readSiteSettings(adminClient),
  ]);

  const dbServices = servicesRes.data;
  if (servicesRes.error || !dbServices) {
    return NextResponse.json({ error: "Failed to validate services" }, { status: 400 });
  }

  const serviceMap = new Map(dbServices.map((s) => [s.id, s]));
  const optionMap = new Map((optionsRes.data ?? []).map((o) => [o.id, o]));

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

  // 2. Check for slot clashes in parallel if not overridden
  if (!adminOverride) {
    const [bookingsClashRes, timeOffClashRes] = await Promise.all([
      adminClient
        .from("bookings")
        .select("id, reference, guest_name")
        .in("status", ["held", "confirmed"])
        .lt("start_at", blockedUntilIso)
        .gt("blocked_until", startIso)
        .limit(1),
      adminClient
        .from("time_off")
        .select("id, reason")
        .lt("start_at", endIso)
        .gt("end_at", startIso)
        .limit(1),
    ]);

    const overlappingBookings = bookingsClashRes.data;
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

    const overlappingTimeOff = timeOffClashRes.data;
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

  // 4. Insert booking items and optional safety checks in parallel
  const itemsToInsert = processedItems.map((p) => ({
    ...p,
    booking_id: booking.id,
  }));

  const [itemsRes, safetyRes] = await Promise.all([
    adminClient.from("booking_items").insert(itemsToInsert).select(),
    safetyCheck
      ? adminClient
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
          .single()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (itemsRes.error) {
    console.error("Error inserting booking items:", itemsRes.error);
  }
  if (safetyRes.error) {
    console.error("Error inserting safety check:", safetyRes.error);
  }

  const fullBooking: AdminBooking = {
    ...booking,
    items: (itemsRes.data ?? []) as AdminBookingItem[],
    safety_check: (safetyRes.data ?? null) as AdminSafetyCheck | null,
  };

  return NextResponse.json({ booking: fullBooking }, { status: 201 });
}
