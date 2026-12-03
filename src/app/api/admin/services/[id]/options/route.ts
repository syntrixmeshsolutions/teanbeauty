import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { revalidateBookingCatalog } from "@/lib/booking/cache";

export async function POST(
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

  const {
    label,
    priceAdjustmentCents = 0,
    durationAdjustmentMin = 0,
    sortOrder = 0,
  } = body;

  if (!label || !label.trim()) {
    return NextResponse.json({ error: "Option label is required" }, { status: 400 });
  }

  const { data: option, error: insertErr } = await adminClient
    .from("service_options")
    .insert({
      service_id: serviceId,
      label: label.trim(),
      price_adjustment_cents: Number(priceAdjustmentCents) || 0,
      duration_adjustment_min: Number(durationAdjustmentMin) || 0,
      sort_order: Number(sortOrder) || 0,
    })
    .select()
    .single();

  if (insertErr || !option) {
    console.error("Error creating service option:", insertErr);
    return NextResponse.json({ error: "Failed to create option" }, { status: 400 });
  }

  revalidateBookingCatalog();
  return NextResponse.json({ option }, { status: 201 });
}
