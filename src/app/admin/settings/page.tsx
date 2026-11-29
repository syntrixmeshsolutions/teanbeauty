import { verifyAdminSession } from "@/lib/admin/auth";
import { AdminSettingsView } from "@/components/admin/AdminSettingsView";
import type { AdminSiteSettings, BusinessHourRow, TimeOffRow } from "@/lib/admin/types";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return null;
  }

  const { adminClient } = auth;

  const [settingsRes, hoursRes, timeOffRes] = await Promise.all([
    adminClient.from("site_settings").select("*").eq("id", 1).single(),
    adminClient.from("business_hours").select("*").order("weekday"),
    adminClient.from("time_off").select("*").order("start_at", { ascending: true }),
  ]);

  const rawHours = (hoursRes.data ?? []) as BusinessHourRow[];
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

  return (
    <AdminSettingsView
      initialSettings={settingsRes.data as AdminSiteSettings}
      initialHours={hours}
      initialTimeOff={(timeOffRes.data ?? []) as TimeOffRow[]}
    />
  );
}
