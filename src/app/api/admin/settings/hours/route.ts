import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";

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

  for (const h of hours) {
    const weekday = Number(h.weekday);
    if (weekday < 1 || weekday > 7) continue;

    if (!h.isOpen) {
      // Day is closed: remove row from business_hours
      await adminClient.from("business_hours").delete().eq("weekday", weekday);
    } else {
      const openTime = h.openTime || "10:00";
      const closeTime = h.closeTime || "18:00";

      // Upsert into business_hours
      const { error: upsertErr } = await adminClient
        .from("business_hours")
        .upsert(
          {
            weekday,
            open_time: openTime,
            close_time: closeTime,
          },
          { onConflict: "weekday" }
        );

      if (upsertErr) {
        console.error(`Error saving business hours for weekday ${weekday}:`, upsertErr);
      }
    }
  }

  const { data: updatedHours } = await adminClient
    .from("business_hours")
    .select("*")
    .order("weekday");

  return NextResponse.json({ success: true, hours: updatedHours });
}
