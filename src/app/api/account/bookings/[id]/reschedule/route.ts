import { NextResponse } from "next/server";
import { rescheduleBookingAtomic } from "@/lib/account/reschedule";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: bookingId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawStart = (body as { newStartAt?: unknown } | null)?.newStartAt;
  const newStartAt = typeof rawStart === "string" ? rawStart.trim() : "";
  if (!newStartAt || Number.isNaN(Date.parse(newStartAt))) {
    return NextResponse.json(
      { error: "A valid new start time is required." },
      { status: 400 }
    );
  }

  const result = await rescheduleBookingAtomic({ bookingId, newStartAt });
  if (!result.ok) {
    return NextResponse.json(
      result.code ? { code: result.code, error: result.error } : { error: result.error },
      { status: result.status }
    );
  }

  return NextResponse.json({
    success: true,
    bookingId,
    newStartAt: result.startAt,
    startAt: result.startAt,
    endAt: result.endAt,
  });
}
