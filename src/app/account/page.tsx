import { redirect } from "next/navigation";
import { AccountView, type AccountBooking } from "@/components/account/AccountView";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "My Account & Bookings",
  description: "View and manage your appointments at Tea N Beauty Melbourne.",
  path: "/account",
  noIndex: true,
});

export default async function AccountPage() {
  const userClient = await createServerSupabaseClient();
  if (!userClient) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await userClient.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/account");
  }

  const adminClient = getAdminSupabaseClient();
  const settings = adminClient
    ? await readSiteSettings(adminClient).catch(() => ({
        cancellation_cutoff_hours: 24,
        timezone: "Australia/Melbourne",
      }))
    : { cancellation_cutoff_hours: 24, timezone: "Australia/Melbourne" };

  // Fetch bookings linked to user_id, profile_id, or guest_email matching user.email
  const userEmail = (user.email ?? "").trim().toLowerCase();
  let query = (adminClient ?? userClient)
    .from("bookings")
    .select(`
      id,
      reference,
      status,
      start_at,
      end_at,
      total_cents,
      guest_name,
      guest_email,
      created_at,
      booking_items (
        id,
        service_id,
        service_name,
        option_label,
        price_cents,
        block_minutes
      )
    `)
    .order("start_at", { ascending: false });

  if (userEmail) {
    query = query.or(
      `user_id.eq.${user.id},profile_id.eq.${user.id},guest_email.ilike.${userEmail}`
    );
  } else {
    query = query.or(`user_id.eq.${user.id},profile_id.eq.${user.id}`);
  }

  const { data: rawBookings, error: bookingsErr } = await query;
  if (bookingsErr) {
    console.error("[account/page] failed to load bookings:", bookingsErr.message);
  }

  const bookings: AccountBooking[] = ((rawBookings ?? []) as Array<{
    id: string;
    reference: string;
    status: string;
    start_at: string;
    end_at: string;
    total_cents: number | null;
    guest_name: string | null;
    guest_email: string | null;
    created_at: string;
    booking_items: Array<{
      id: string;
      service_id: string;
      service_name: string;
      option_label: string | null;
      price_cents: number | null;
      block_minutes: number;
    }>;
  }>).map((b) => ({
    id: b.id,
    reference: b.reference,
    status: b.status as AccountBooking["status"],
    startAt: new Date(b.start_at).toISOString(),
    endAt: new Date(b.end_at).toISOString(),
    totalCents: b.total_cents,
    guestName: b.guest_name ?? "",
    guestEmail: b.guest_email ?? "",
    createdAt: b.created_at,
    items: (b.booking_items ?? []).map((it) => ({
      id: it.id,
      serviceId: it.service_id,
      serviceName: it.service_name,
      optionLabel: it.option_label,
      priceCents: it.price_cents,
      blockMinutes: it.block_minutes,
    })),
  }));

  const fullName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    [user.user_metadata?.first_name, user.user_metadata?.last_name]
      .filter(Boolean)
      .join(" ") ||
    user.email?.split("@")[0] ||
    "Client";

  return (
    <AccountView
      user={{
        id: user.id,
        email: user.email ?? "",
        name: fullName,
      }}
      initialBookings={bookings}
      cancellationCutoffHours={settings.cancellation_cutoff_hours}
      timezone={settings.timezone}
    />
  );
}
