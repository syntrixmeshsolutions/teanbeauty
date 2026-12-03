import { verifyAdminSession } from "@/lib/admin/auth";
import { AdminBookingsView } from "@/components/admin/AdminBookingsView";
import type { AdminBooking, AdminBookingItem, AdminSafetyCheck, AdminService } from "@/lib/admin/types";

export const dynamic = "force-dynamic";

type BookingWithRelations = Omit<AdminBooking, "items" | "safety_check"> & {
  booking_items?: AdminBookingItem[] | null;
  booking_safety_checks?: AdminSafetyCheck | AdminSafetyCheck[] | null;
};

export default async function AdminBookingsPage() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return null;
  }

  const { adminClient } = auth;

  const [bookingsRes, servicesRes, optionsRes, categoriesRes] = await Promise.all([
    adminClient
      .from("bookings")
      .select(`
        id,
        reference,
        profile_id,
        user_id,
        start_at,
        end_at,
        blocked_until,
        status,
        hold_expires_at,
        guest_name,
        guest_email,
        guest_mobile,
        notes,
        total_cents,
        cancelled_at,
        cancel_reason,
        admin_override,
        created_at,
        updated_at,
        booking_items (
          id,
          booking_id,
          service_id,
          option_id,
          service_name,
          option_label,
          price_cents,
          block_minutes
        ),
        booking_safety_checks (
          id,
          booking_id,
          allergies,
          skin_conditions,
          pregnancy,
          recent_treatments,
          other_notes,
          confirmed_accurate,
          created_at,
          updated_at
        )
      `)
      .order("start_at", { ascending: true })
      .limit(100),
    adminClient.from("services").select("*").order("sort_order"),
    adminClient.from("service_options").select("*").order("sort_order"),
    adminClient.from("service_categories").select("*"),
  ]);

  const rawBookings = (bookingsRes.data ?? []) as BookingWithRelations[];

  const initialBookings: AdminBooking[] = rawBookings.map((b) => {
    const sc = Array.isArray(b.booking_safety_checks)
      ? b.booking_safety_checks[0] ?? null
      : b.booking_safety_checks ?? null;
    return {
      ...b,
      items: b.booking_items ?? [],
      safety_check: sc,
    };
  });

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
