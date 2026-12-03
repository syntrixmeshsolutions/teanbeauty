import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { revalidateBookingCatalog } from "@/lib/booking/cache";
import type { BusinessHourRow, TimeOffRow, AdminSiteSettings } from "@/lib/admin/types";

export async function GET() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;

  const [settingsRes, hoursRes, timeOffRes] = await Promise.all([
    adminClient.from("site_settings").select("*").eq("id", 1).single(),
    adminClient.from("business_hours").select("*").order("weekday"),
    adminClient.from("time_off").select("*").order("start_at", { ascending: true }),
  ]);

  if (settingsRes.error) {
    console.error("Error reading site settings:", settingsRes.error);
    return NextResponse.json({ error: "Failed to read settings" }, { status: 500 });
  }

  const rawHours = (hoursRes.data ?? []) as BusinessHourRow[];
  // Build a normalized list for weekdays 1 through 7
  const hoursMap = new Map(rawHours.map((h) => [h.weekday, h]));
  const hours: BusinessHourRow[] = [];
  for (let w = 1; w <= 7; w++) {
    const existing = hoursMap.get(w);
    if (existing) {
      hours.push({ ...existing, is_open: true });
    } else {
      hours.push({
        id: `closed-${w}`,
        weekday: w,
        open_time: "10:00:00",
        close_time: "18:00:00",
        is_open: false,
      });
    }
  }

  return NextResponse.json({
    settings: settingsRes.data as AdminSiteSettings,
    hours,
    timeOff: (timeOffRes.data ?? []) as TimeOffRow[],
  });
}

export async function PATCH(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const body = await request.json();

  const updates: Partial<AdminSiteSettings> = {};
  if ("bufferMinutes" in body) updates.buffer_minutes = Number(body.bufferMinutes);
  if ("slotIntervalMinutes" in body) updates.slot_interval_minutes = Number(body.slotIntervalMinutes);
  if ("minNoticeMinutes" in body) updates.min_notice_minutes = Number(body.minNoticeMinutes);
  if ("maxAdvanceDays" in body) updates.max_advance_days = Number(body.maxAdvanceDays);
  if ("cancellationCutoffHours" in body) updates.cancellation_cutoff_hours = Number(body.cancellationCutoffHours);

  const { data: updatedSettings, error: updateErr } = await adminClient
    .from("site_settings")
    .update(updates)
    .eq("id", 1)
    .select()
    .single();

  if (updateErr) {
    console.error("Error updating settings:", updateErr);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 400 });
  }

  revalidateBookingCatalog();
  return NextResponse.json({ settings: updatedSettings });
}
