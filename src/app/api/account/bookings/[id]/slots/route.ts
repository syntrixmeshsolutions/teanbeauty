import { NextResponse } from "next/server";
import {
  computeRescheduleSlotsForDate,
  loadRescheduleContext,
} from "@/lib/account/reschedule";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: bookingId } = await params;
  const { searchParams } = new URL(request.url);
  const dateStr = searchParams.get("date")?.trim() ?? "";

  if (!dateStr) {
    return NextResponse.json(
      { error: "Invalid date parameter. Use YYYY-MM-DD." },
      { status: 400 }
    );
  }

  const loaded = await loadRescheduleContext({
    bookingId,
    targetDateStr: dateStr,
    checkCutoff: false,
  });

  if (!loaded.ok) {
    return NextResponse.json(
      loaded.code ? { code: loaded.code, error: loaded.error } : { error: loaded.error },
      { status: loaded.status }
    );
  }

  const slots = computeRescheduleSlotsForDate(loaded.data, dateStr);

  return NextResponse.json({
    date: dateStr,
    slots,
    blockMinutes: loaded.data.blockMinutes,
  });
}
