import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck } from "@/lib/admin/types";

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

  const [bookingRes, itemsRes, safetyRes] = await Promise.all([
    adminClient.from("bookings").select("*").eq("id", bookingId).single(),
    adminClient.from("booking_items").select("*").eq("booking_id", bookingId),
    adminClient.from("booking_safety_checks").select("*").eq("booking_id", bookingId).maybeSingle(),
  ]);

  if (bookingRes.error || !bookingRes.data) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const booking: AdminBooking = {
    ...bookingRes.data,
    items: (itemsRes.data ?? []) as AdminBookingItem[],
    safety_check: (safetyRes.data ?? null) as AdminSafetyCheck | null,
  };

  return NextResponse.json({ booking });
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

  // Fetch current booking
  const { data: currentBooking, error: fetchErr } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();

  if (fetchErr || !currentBooking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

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

  const settings = await readSiteSettings(adminClient);
  const targetStartAt = body.startAt ? new Date(body.startAt) : new Date(currentBooking.start_at);

  // If items or startAt changed, recalculate time range
  if (body.items && Array.isArray(body.items) && body.items.length > 0) {
    // Reprocess items
    const serviceIds = body.items.map((it: { serviceId: string }) => it.serviceId);
    const { data: dbServices } = await adminClient
      .from("services")
      .select("id, name, block_minutes, price_cents")
      .in("id", serviceIds);

    const serviceMap = new Map((dbServices ?? []).map((s) => [s.id, s]));

    const optionIds = body.items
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

    let totalBlockMinutes = 0;
    let totalPriceCents = 0;
    const newItems = [];

    for (const it of body.items) {
      const svc = serviceMap.get(it.serviceId);
      if (!svc) continue;

      const opt = it.optionId ? optionMap.get(it.optionId) : null;
      const blockMin = svc.block_minutes + (opt?.duration_adjustment_min ?? 0);
      const priceCents = (svc.price_cents ?? 0) + (opt?.price_adjustment_cents ?? 0);

      totalBlockMinutes += blockMin;
      totalPriceCents += priceCents;

      newItems.push({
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

    // Replace booking items
    await adminClient.from("booking_items").delete().eq("booking_id", bookingId);
    if (newItems.length > 0) {
      await adminClient.from("booking_items").insert(newItems);
    }
  } else if (body.startAt) {
    // Only startAt moved; shift end_at and blocked_until proportionally
    const currentStartMs = new Date(currentBooking.start_at).getTime();
    const currentEndMs = new Date(currentBooking.end_at).getTime();
    const durationMs = currentEndMs - currentStartMs;

    const newEndDate = new Date(targetStartAt.getTime() + durationMs);
    const newBlockedUntil = new Date(newEndDate.getTime() + settings.buffer_minutes * 60000);

    updates.start_at = targetStartAt.toISOString();
    updates.end_at = newEndDate.toISOString();
    updates.blocked_until = newBlockedUntil.toISOString();
  }

  const isOverride = "adminOverride" in body ? Boolean(body.adminOverride) : Boolean(currentBooking.admin_override);

  // If time was modified and not overridden, check clashes
  if ((body.startAt || body.items) && !isOverride) {
    const finalStart = (updates.start_at as string) || currentBooking.start_at;
    const finalBlocked = (updates.blocked_until as string) || currentBooking.blocked_until;

    const { data: clashing } = await adminClient
      .from("bookings")
      .select("id, reference, guest_name")
      .neq("id", bookingId)
      .in("status", ["held", "confirmed"])
      .lt("start_at", finalBlocked)
      .gt("blocked_until", finalStart);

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

  // Update booking record
  const { data: updatedBooking, error: updateErr } = await adminClient
    .from("bookings")
    .update(updates)
    .eq("id", bookingId)
    .select()
    .single();

  if (updateErr) {
    console.error("Error updating booking:", updateErr);
    if (updateErr.code === "23P01") {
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

  // Update or insert safety check if passed in body
  if (body.safetyCheck) {
    const sc = body.safetyCheck;
    const { error: scErr } = await adminClient
      .from("booking_safety_checks")
      .upsert(
        {
          booking_id: bookingId,
          allergies: sc.allergies?.trim() || null,
          skin_conditions: sc.skinConditions?.trim() || null,
          pregnancy: sc.pregnancy?.trim() || null,
          recent_treatments: sc.recentTreatments?.trim() || null,
          other_notes: sc.otherNotes?.trim() || null,
          confirmed_accurate: sc.confirmedAccurate !== false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "booking_id" }
      );

    if (scErr) {
      console.error("Error updating safety check:", scErr);
    }
  }

  // Retrieve fresh items and safety checks to return
  const [freshItems, freshSafety] = await Promise.all([
    adminClient.from("booking_items").select("*").eq("booking_id", bookingId),
    adminClient.from("booking_safety_checks").select("*").eq("booking_id", bookingId).maybeSingle(),
  ]);

  const fullBooking: AdminBooking = {
    ...updatedBooking,
    items: (freshItems.data ?? []) as AdminBookingItem[],
    safety_check: (freshSafety.data ?? null) as AdminSafetyCheck | null,
  };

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
