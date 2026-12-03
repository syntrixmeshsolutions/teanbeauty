import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { revalidateBookingCatalog } from "@/lib/booking/cache";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; optionId: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { optionId } = await params;
  const { adminClient } = auth;
  const body = await request.json();

  const updates: Record<string, unknown> = {};
  if ("label" in body) updates.label = String(body.label).trim();
  if ("priceAdjustmentCents" in body) updates.price_adjustment_cents = Number(body.priceAdjustmentCents);
  if ("durationAdjustmentMin" in body) updates.duration_adjustment_min = Number(body.durationAdjustmentMin);
  if ("sortOrder" in body) updates.sort_order = Number(body.sortOrder);

  const { data: option, error: updateErr } = await adminClient
    .from("service_options")
    .update(updates)
    .eq("id", optionId)
    .select()
    .single();

  if (updateErr) {
    console.error("Error updating option:", updateErr);
    return NextResponse.json({ error: "Failed to update option" }, { status: 400 });
  }

  revalidateBookingCatalog();
  return NextResponse.json({ option });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; optionId: string }> }
) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { optionId } = await params;
  const { adminClient } = auth;

  const { error: deleteErr } = await adminClient
    .from("service_options")
    .delete()
    .eq("id", optionId);

  if (deleteErr) {
    console.error("Error deleting option:", deleteErr);
    return NextResponse.json({ error: "Failed to delete option" }, { status: 500 });
  }

  revalidateBookingCatalog();
  return NextResponse.json({ success: true, deletedId: optionId });
}
