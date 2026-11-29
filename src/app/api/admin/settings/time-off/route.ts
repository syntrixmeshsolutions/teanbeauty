import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";

export async function POST(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const body = await request.json();
  const { startAt, endAt, reason } = body;

  if (!startAt || !endAt || isNaN(Date.parse(startAt)) || isNaN(Date.parse(endAt))) {
    return NextResponse.json({ error: "Valid start and end dates are required" }, { status: 400 });
  }

  if (new Date(endAt) <= new Date(startAt)) {
    return NextResponse.json({ error: "End date must be after start date" }, { status: 400 });
  }

  const { data: newClosure, error: insertErr } = await adminClient
    .from("time_off")
    .insert({
      start_at: new Date(startAt).toISOString(),
      end_at: new Date(endAt).toISOString(),
      reason: reason?.trim() || "Salon Closure",
    })
    .select()
    .single();

  if (insertErr || !newClosure) {
    console.error("Error creating time off:", insertErr);
    return NextResponse.json({ error: "Failed to schedule closure" }, { status: 500 });
  }

  return NextResponse.json({ timeOff: newClosure }, { status: 201 });
}
