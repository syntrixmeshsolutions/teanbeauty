import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck } from "@/lib/admin/types";

type BookingWithRelations = Omit<AdminBooking, "items" | "safety_check"> & {
  booking_items?: AdminBookingItem[] | null;
  booking_safety_checks?: AdminSafetyCheck | AdminSafetyCheck[] | null;
};

function unwrapRelations(row: BookingWithRelations): AdminBooking {
  const sc = Array.isArray(row.booking_safety_checks)
    ? row.booking_safety_checks[0] ?? null
    : row.booking_safety_checks ?? null;
  return {
    ...row,
    items: row.booking_items ?? [],
    safety_check: sc,
  };
}

const NESTED_BOOKING_SELECT = `
  *,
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
`;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: bookingId } = await params;
  const { adminClient } = auth;

  const { data, error } = await adminClient
    .from("bookings")
    .select(NESTED_BOOKING_SELECT)
    .eq("id", bookingId)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  return NextResponse.json({ booking: unwrapRelations(data as BookingWithRelations) });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: bookingId } = await params;
  const { adminClient } = auth;
  const body = await request.json();

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if ("customerName" in body) updates.guest_name = String(body.customerName).trim();
  if ("customerEmail" in body) updates.guest_email = body.customerEmail ? String(body.customerEmail).trim() : null;
  if ("customerMobile" in body) updates.guest_mobile = body.customerMobile ? String(body.customerMobile).trim() : null;
  if ("notes" in body) updates.notes = body.notes ? String(body.notes).trim() : null;
  if ("status" in body) {
    updates.status = body.status;
    if (body.status === "cancelled") {
      updates.cancelled_at = new Date().toISOString();
      updates.cancel_reason = body.cancelReason || "cancelled_by_admin";
    }
  }
  if ("totalCents" in body && typeof body.totalCents === "number") {
    updates.total_cents = body.totalCents;
  }
  if ("adminOverride" in body) {
    updates.admin_override = Boolean(body.adminOverride);
  }

  const hasItemsChange = Array.isArray(body.items) && body.items.length > 0;
  const hasStartAtChange = Boolean(body.startAt);
  const hasSafetyChange = Boolean(body.safetyCheck);

  // Fast path: status / contact / notes updates without schedule or item recalculation (1 DB roundtrip!)
  if (!hasItemsChange && !hasStartAtChange) {
    const updatePromise = adminClient
      .from("bookings")
      .update(updates)
      .eq("id", bookingId)
      .select(NESTED_BOOKING_SELECT)
      .single();

    const safetyPromise = hasSafetyChange
      ? adminClient
          .from("booking_safety_checks")
          .upsert(
            {
              booking_id: bookingId,
              allergies: body.safetyCheck.allergies?.trim() || null,
              skin_conditions: body.safetyCheck.skinConditions?.trim() || null,
              pregnancy: body.safetyCheck.pregnancy?.trim() || null,
              recent_treatments: body.safetyCheck.recentTreatments?.trim() || null,
              other_notes: body.safetyCheck.otherNotes?.trim() || null,
              confirmed_accurate: body.safetyCheck.confirmedAccurate !== false,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "booking_id" }
          )
          .select()
          .single()
      : null;

    const [bookingRes, safetyRes] = await Promise.all([updatePromise, safetyPromise]);

    if (bookingRes.error || !bookingRes.data) {
      console.error("Error updating booking:", bookingRes.error);
      if (bookingRes.error?.code === "23P01") {
        return NextResponse.json(
          {
            error: "Double-booking prevented by salon constraint. Check 'Override availability rule' to force this update.",
            conflict: true,
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Booking not found or failed to update" }, { status: 404 });
    }

    const fullBooking = unwrapRelations(bookingRes.data as BookingWithRelations);
    if (safetyRes?.data) {
      fullBooking.safety_check = safetyRes.data as AdminSafetyCheck;
    }

    return NextResponse.json({ booking: fullBooking });
  }

  // Schedule or items changed: fetch current booking, settings, services, and options IN PARALLEL
  const serviceIds: string[] = hasItemsChange
    ? body.items.map((it: { serviceId: string }) => it.serviceId)
    : [];
  const optionIds: string[] = hasItemsChange
    ? (body.items.map((it: { optionId?: string }) => it.optionId).filter(Boolean) as string[])
    : [];

  const [bookingFetchRes, settings, servicesFetchRes, optionsFetchRes] = await Promise.all([
    adminClient.from("bookings").select("*").eq("id", bookingId).single(),
    readSiteSettings(adminClient),
    serviceIds.length > 0
      ? adminClient
          .from("services")
          .select("id, name, block_minutes, price_cents")
          .in("id", serviceIds)
      : Promise.resolve({ data: [] }),
    optionIds.length > 0
      ? adminClient
          .from("service_options")
          .select("id, label, price_adjustment_cents, duration_adjustment_min")
          .in("id", optionIds)
      : Promise.resolve({ data: [] }),
  ]);

  if (bookingFetchRes.error || !bookingFetchRes.data) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const currentBooking = bookingFetchRes.data;
  const targetStartAt = body.startAt ? new Date(body.startAt) : new Date(currentBooking.start_at);

  let newItemsToInsert: Array<{
    booking_id: string;
    service_id: string;
    option_id: string | null;
    service_name: string;
    option_label: string | null;
    price_cents: number;
    block_minutes: number;
  }> | null = null;

  if (hasItemsChange) {
    const serviceMap = new Map((servicesFetchRes.data ?? []).map((s) => [s.id, s]));
    const optionMap = new Map((optionsFetchRes.data ?? []).map((o) => [o.id, o]));

    let totalBlockMinutes = 0;
    let totalPriceCents = 0;
    const prepared = [];

    for (const it of body.items) {
      const svc = serviceMap.get(it.serviceId);
      if (!svc) continue;

      const opt = it.optionId ? optionMap.get(it.optionId) : null;
      const blockMin = svc.block_minutes + (opt?.duration_adjustment_min ?? 0);
      const priceCents = (svc.price_cents ?? 0) + (opt?.price_adjustment_cents ?? 0);

      totalBlockMinutes += blockMin;
      totalPriceCents += priceCents;

      prepared.push({
        booking_id: bookingId,
        service_id: svc.id,
        option_id: it.optionId || null,
        service_name: svc.name,
        option_label: opt?.label || null,
        price_cents: priceCents,
        block_minutes: blockMin,
      });
    }

    const endDate = new Date(targetStartAt.getTime() + totalBlockMinutes * 60000);
    const blockedUntil = new Date(endDate.getTime() + settings.buffer_minutes * 60000);

    updates.start_at = targetStartAt.toISOString();
    updates.end_at = endDate.toISOString();
    updates.blocked_until = blockedUntil.toISOString();
    if (!("totalCents" in body)) {
      updates.total_cents = totalPriceCents;
    }

    newItemsToInsert = prepared;
  } else if (hasStartAtChange) {
    const currentStartMs = new Date(currentBooking.start_at).getTime();
    const currentEndMs = new Date(currentBooking.end_at).getTime();
    const durationMs = currentEndMs - currentStartMs;

    const newEndDate = new Date(targetStartAt.getTime() + durationMs);
    const newBlockedUntil = new Date(newEndDate.getTime() + settings.buffer_minutes * 60000);

    updates.start_at = targetStartAt.toISOString();
    updates.end_at = newEndDate.toISOString();
    updates.blocked_until = newBlockedUntil.toISOString();
  }

  const isOverride =
    "adminOverride" in body ? Boolean(body.adminOverride) : Boolean(currentBooking.admin_override);

  // Check slot clash BEFORE mutating booking_items
  if (!isOverride) {
    const finalStart = (updates.start_at as string) || currentBooking.start_at;
    const finalBlocked = (updates.blocked_until as string) || currentBooking.blocked_until;

    const { data: clashing } = await adminClient
      .from("bookings")
      .select("id, reference, guest_name")
      .neq("id", bookingId)
      .in("status", ["held", "confirmed"])
      .lt("start_at", finalBlocked)
      .gt("blocked_until", finalStart)
      .limit(1);

    if (clashing && clashing.length > 0) {
      return NextResponse.json(
        {
          error: `Time overlaps with existing booking ${clashing[0].reference} (${clashing[0].guest_name ?? "Client"}). Check 'Override availability rule' to force this change.`,
          conflict: true,
        },
        { status: 409 }
      );
    }
  }

  // Update booking record first (enforces Postgres exclusion constraint)
  const { data: updatedBooking, error: updateErr } = await adminClient
    .from("bookings")
    .update(updates)
    .eq("id", bookingId)
    .select(NESTED_BOOKING_SELECT)
    .single();

  if (updateErr || !updatedBooking) {
    console.error("Error updating booking:", updateErr);
    if (updateErr?.code === "23P01") {
      return NextResponse.json(
        {
          error: "Double-booking prevented by salon constraint. Check 'Override availability rule' to force this update.",
          conflict: true,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
  }

  // Replace items and safety check in parallel if provided
  const replaceItemsPromise =
    newItemsToInsert !== null
      ? (async () => {
          await adminClient.from("booking_items").delete().eq("booking_id", bookingId);
          if (newItemsToInsert.length === 0) return [];
          const { data } = await adminClient
            .from("booking_items")
            .insert(newItemsToInsert)
            .select();
          return (data ?? []) as AdminBookingItem[];
        })()
      : null;

  const upsertSafetyPromise = hasSafetyChange
    ? adminClient
        .from("booking_safety_checks")
        .upsert(
          {
            booking_id: bookingId,
            allergies: body.safetyCheck.allergies?.trim() || null,
            skin_conditions: body.safetyCheck.skinConditions?.trim() || null,
            pregnancy: body.safetyCheck.pregnancy?.trim() || null,
            recent_treatments: body.safetyCheck.recentTreatments?.trim() || null,
            other_notes: body.safetyCheck.otherNotes?.trim() || null,
            confirmed_accurate: body.safetyCheck.confirmedAccurate !== false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "booking_id" }
        )
        .select()
        .single()
    : null;

  const [replacedItems, updatedSafetyRes] = await Promise.all([
    replaceItemsPromise,
    upsertSafetyPromise,
  ]);

  const fullBooking = unwrapRelations(updatedBooking as BookingWithRelations);
  if (replacedItems !== null) {
    fullBooking.items = replacedItems;
  }
  if (updatedSafetyRes?.data) {
    fullBooking.safety_check = updatedSafetyRes.data as AdminSafetyCheck;
  }

  return NextResponse.json({ booking: fullBooking });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: bookingId } = await params;
  const { adminClient } = auth;

  const { error } = await adminClient.from("bookings").delete().eq("id", bookingId);

  if (error) {
    console.error("Error deleting booking:", error);
    return NextResponse.json({ error: "Failed to delete booking" }, { status: 500 });
  }

  return NextResponse.json({ success: true, deletedId: bookingId });
}
