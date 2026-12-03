import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import {
  revalidateBookingCatalog,
  revalidateOpeningHours,
} from "@/lib/booking/cache";

export async function PUT(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const body = await request.json();
  const { hours } = body; // Array of { weekday: number, isOpen: boolean, openTime: string, closeTime: string }

  if (!Array.isArray(hours)) {
    return NextResponse.json({ error: "Invalid hours payload" }, { status: 400 });
  }

  const closedWeekdays: number[] = [];
  const openRows: Array<{ weekday: number; open_time: string; close_time: string }> = [];

  for (const h of hours) {
    const weekday = Number(h.weekday);
    if (weekday < 1 || weekday > 7) continue;

    if (!h.isOpen) {
      closedWeekdays.push(weekday);
    } else {
      openRows.push({
        weekday,
        open_time: h.openTime || "10:00",
        close_time: h.closeTime || "18:00",
      });
    }
  }

  await Promise.all([
    closedWeekdays.length > 0
      ? adminClient.from("business_hours").delete().in("weekday", closedWeekdays)
      : Promise.resolve(),
    openRows.length > 0
      ? adminClient.from("business_hours").upsert(openRows, { onConflict: "weekday" })
      : Promise.resolve(),
  ]);

  const { data: updatedHours } = await adminClient
    .from("business_hours")
    .select("*")
    .order("weekday");

  revalidateOpeningHours();
  revalidateBookingCatalog();

  return NextResponse.json({ success: true, hours: updatedHours });
}
