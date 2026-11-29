import { verifyAdminSession } from "@/lib/admin/auth";
import { AdminBookingsView } from "@/components/admin/AdminBookingsView";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck, AdminService } from "@/lib/admin/types";

export const dynamic = "force-dynamic";

export default async function AdminBookingsPage() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return null;
  }

  const { adminClient } = auth;

  // Load initial bookings (last 30 days and upcoming)
  const [bookingsRes, servicesRes, itemsRes, safetyRes, optionsRes, categoriesRes] = await Promise.all([
    adminClient
      .from("bookings")
      .select("*")
      .order("start_at", { ascending: true })
      .limit(100),
    adminClient.from("services").select("*").order("sort_order"),
    adminClient.from("booking_items").select("*"),
    adminClient.from("booking_safety_checks").select("*"),
    adminClient.from("service_options").select("*").order("sort_order"),
    adminClient.from("service_categories").select("*"),
  ]);

  const rawBookings = bookingsRes.data ?? [];
  const rawItems = (itemsRes.data ?? []) as AdminBookingItem[];
  const rawSafety = (safetyRes.data ?? []) as AdminSafetyCheck[];

  const itemsByBooking = new Map<string, AdminBookingItem[]>();
  for (const item of rawItems) {
    const list = itemsByBooking.get(item.booking_id) ?? [];
    list.push(item);
    itemsByBooking.set(item.booking_id, list);
  }

  const safetyByBooking = new Map<string, AdminSafetyCheck>();
  for (const sc of rawSafety) {
    safetyByBooking.set(sc.booking_id, sc);
  }

  const initialBookings: AdminBooking[] = rawBookings.map((b) => ({
    ...b,
    items: itemsByBooking.get(b.id) ?? [],
    safety_check: safetyByBooking.get(b.id) ?? null,
  }));

  const optionsByService = new Map<string, typeof optionsRes.data>();
  for (const opt of optionsRes.data ?? []) {
    const list = optionsByService.get(opt.service_id) ?? [];
    list.push(opt);
    optionsByService.set(opt.service_id, list);
  }

  const catMap = new Map((categoriesRes.data ?? []).map((c) => [c.id, c.name]));

  const services: AdminService[] = (servicesRes.data ?? []).map((s) => ({
    ...s,
    category_name: catMap.get(s.category_id) || "General",
    options: optionsByService.get(s.id) ?? [],
  }));

  return (
    <AdminBookingsView
      initialBookings={initialBookings}
      services={services}
    />
  );
}
