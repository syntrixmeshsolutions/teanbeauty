import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { revalidateBookingCatalog } from "@/lib/booking/cache";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: serviceId } = await params;
  const { adminClient } = auth;
  const body = await request.json();

  const updates: Record<string, unknown> = {};

  if ("name" in body) updates.name = String(body.name).trim();
  if ("slug" in body) updates.slug = String(body.slug).trim();
  if ("categoryId" in body) updates.category_id = body.categoryId;
  if ("description" in body) updates.description = String(body.description || "");
  if ("priceCents" in body) {
    updates.price_cents = typeof body.priceCents === "number" ? body.priceCents : null;
  }
  if ("durationMin" in body) updates.duration_min = Number(body.durationMin);
  if ("durationMax" in body) updates.duration_max = Number(body.durationMax);
  if ("blockMinutes" in body) updates.block_minutes = Number(body.blockMinutes);
  if ("isActive" in body) updates.is_active = Boolean(body.isActive);
  if ("requiresSafetyCheck" in body) updates.requires_safety_check = Boolean(body.requiresSafetyCheck);
  if ("sortOrder" in body) updates.sort_order = Number(body.sortOrder);

  const { data: updatedService, error: updateErr } = await adminClient
    .from("services")
    .update(updates)
    .eq("id", serviceId)
    .select("*, service_categories(name), service_options(*)")
    .single();

  if (updateErr || !updatedService) {
    console.error("Error updating service:", updateErr);
    return NextResponse.json({ error: "Failed to update service" }, { status: 400 });
  }

  const catRel = updatedService.service_categories as { name?: string } | { name?: string }[] | null;
  const catName = Array.isArray(catRel) ? catRel[0]?.name : catRel?.name;
  const optionsList = Array.isArray(updatedService.service_options)
    ? updatedService.service_options
    : [];

  revalidateBookingCatalog();
  return NextResponse.json({
    service: {
      ...updatedService,
      category_name: catName || "General",
      options: optionsList,
    },
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: serviceId } = await params;
  const { adminClient } = auth;

  // Check if service is referenced in past bookings
  const { count } = await adminClient
    .from("booking_items")
    .select("*", { count: "exact", head: true })
    .eq("service_id", serviceId);

  if (count && count > 0) {
    // Soft-deactivate to prevent foreign key errors on historical bookings
    const { error: deactivateErr } = await adminClient
      .from("services")
      .update({ is_active: false })
      .eq("id", serviceId);

    if (deactivateErr) {
      return NextResponse.json({ error: "Failed to deactivate service" }, { status: 500 });
    }

    revalidateBookingCatalog();
    return NextResponse.json({
      success: true,
      deactivated: true,
      message: "Service is linked to historical bookings and was deactivated instead of deleted.",
    });
  }

  const { error: deleteErr } = await adminClient
    .from("services")
    .delete()
    .eq("id", serviceId);

  if (deleteErr) {
    console.error("Error deleting service:", deleteErr);
    return NextResponse.json({ error: "Failed to delete service" }, { status: 500 });
  }

  revalidateBookingCatalog();
  return NextResponse.json({ success: true, deleted: true });
}
