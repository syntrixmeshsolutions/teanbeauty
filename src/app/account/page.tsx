import { redirect } from "next/navigation";
import {
  AccountView,
  type AccountBooking,
  type AccountSafetySummary,
  type AccountServiceSuggestion,
} from "@/components/account/AccountView";
import { loadBookingCatalog } from "@/lib/booking/catalog";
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
  const dbClient = adminClient ?? userClient;
  const userEmail = (user.email ?? "").trim().toLowerCase();

  let bookingsQuery = dbClient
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
      guest_mobile,
      notes,
      created_at,
      booking_items (
        id,
        service_id,
        service_name,
        option_label,
        price_cents,
        block_minutes
      ),
      booking_safety_checks (
        allergies,
        skin_conditions,
        pregnancy,
        recent_treatments,
        other_notes,
        updated_at
      )
    `)
    .order("start_at", { ascending: false });

  if (userEmail) {
    bookingsQuery = bookingsQuery.or(
      `user_id.eq.${user.id},profile_id.eq.${user.id},guest_email.ilike.${userEmail}`
    );
  } else {
    bookingsQuery = bookingsQuery.or(`user_id.eq.${user.id},profile_id.eq.${user.id}`);
  }

  const [settings, bookingsRes, profileRes, catalogResult] = await Promise.all([
    adminClient
      ? readSiteSettings(adminClient).catch(() => ({
          cancellation_cutoff_hours: 24,
          timezone: "Australia/Melbourne",
        }))
      : Promise.resolve({
          cancellation_cutoff_hours: 24,
          timezone: "Australia/Melbourne",
        }),
    bookingsQuery,
    dbClient
      .from("profiles")
      .select("first_name, last_name, mobile, marketing_consent")
      .eq("id", user.id)
      .maybeSingle(),
    loadBookingCatalog(),
  ]);

  if (bookingsRes.error) {
    console.error("[account/page] failed to load bookings:", bookingsRes.error.message);
  }

  const serviceSlugById = new Map<string, string>();
  const serviceCategoryById = new Map<string, string>();
  const quickRebookSuggestions: AccountServiceSuggestion[] = [];

  if (catalogResult.status === "ready") {
    for (const cat of catalogResult.data.categories) {
      for (const svc of cat.services) {
        serviceSlugById.set(svc.id, svc.slug);
        serviceCategoryById.set(svc.id, cat.name);
        if (quickRebookSuggestions.length < 4) {
          quickRebookSuggestions.push({
            id: svc.id,
            slug: svc.slug,
            name: svc.name,
            categoryName: cat.name,
            durationMin: svc.durationMin,
            durationMax: svc.durationMax,
            priceCents: svc.priceCents,
          });
        }
      }
    }
  }

  type RawBookingRow = {
    id: string;
    reference: string;
    status: string;
    start_at: string;
    end_at: string;
    total_cents: number | null;
    guest_name: string | null;
    guest_email: string | null;
    guest_mobile: string | null;
    notes: string | null;
    created_at: string;
    booking_items: Array<{
      id: string;
      service_id: string;
      service_name: string;
      option_label: string | null;
      price_cents: number | null;
      block_minutes: number;
    }>;
    booking_safety_checks?:
      | {
          allergies?: string | null;
          skin_conditions?: string | null;
          pregnancy?: string | null;
          recent_treatments?: string | null;
          other_notes?: string | null;
          updated_at?: string | null;
        }
      | Array<{
          allergies?: string | null;
          skin_conditions?: string | null;
          pregnancy?: string | null;
          recent_treatments?: string | null;
          other_notes?: string | null;
          updated_at?: string | null;
        }>
      | null;
  };

  const rawList = (bookingsRes.data ?? []) as RawBookingRow[];
  const fallbackMobile = rawList.find((b) => Boolean(b.guest_mobile))?.guest_mobile ?? "";

  const latestSafetyRow = rawList
    .map((b) =>
      Array.isArray(b.booking_safety_checks)
        ? b.booking_safety_checks[0]
        : b.booking_safety_checks
    )
    .find((sc) => Boolean(sc));

  const latestSafety: AccountSafetySummary | null = latestSafetyRow
    ? {
        allergies: latestSafetyRow.allergies ?? null,
        skinConditions: latestSafetyRow.skin_conditions ?? null,
        pregnancy: latestSafetyRow.pregnancy ?? null,
        recentTreatments: latestSafetyRow.recent_treatments ?? null,
        otherNotes: latestSafetyRow.other_notes ?? null,
        updatedAt: latestSafetyRow.updated_at ?? null,
      }
    : null;

  const bookings: AccountBooking[] = rawList.map((b) => ({
    id: b.id,
    reference: b.reference,
    status: b.status as AccountBooking["status"],
    startAt: new Date(b.start_at).toISOString(),
    endAt: new Date(b.end_at).toISOString(),
    totalCents: b.total_cents,
    guestName: b.guest_name ?? "",
    guestEmail: b.guest_email ?? "",
    notes: b.notes ?? null,
    createdAt: b.created_at,
    items: (b.booking_items ?? []).map((it) => ({
      id: it.id,
      serviceId: it.service_id,
      serviceSlug: serviceSlugById.get(it.service_id) ?? null,
      categoryName: serviceCategoryById.get(it.service_id) ?? null,
      serviceName: it.service_name,
      optionLabel: it.option_label,
      priceCents: it.price_cents,
      blockMinutes: it.block_minutes,
    })),
  }));

  const metaFirst =
    (user.user_metadata?.full_name as string | undefined)?.split(" ")[0] ||
    (user.user_metadata?.name as string | undefined)?.split(" ")[0] ||
    (user.user_metadata?.first_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "";
  const metaLast =
    (user.user_metadata?.full_name as string | undefined)?.split(" ").slice(1).join(" ") ||
    (user.user_metadata?.name as string | undefined)?.split(" ").slice(1).join(" ") ||
    (user.user_metadata?.last_name as string | undefined) ||
    "";

  const firstName = profileRes.data?.first_name || metaFirst || "Client";
  const lastName = profileRes.data?.last_name ?? metaLast ?? "";
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim() || "Client";

  return (
    <AccountView
      user={{
        id: user.id,
        email: user.email ?? "",
        name: fullName,
        firstName,
        lastName,
        mobile: profileRes.data?.mobile || fallbackMobile || "",
        marketingConsent: Boolean(profileRes.data?.marketing_consent),
      }}
      initialBookings={bookings}
      latestSafety={latestSafety}
      popularServices={quickRebookSuggestions}
      cancellationCutoffHours={settings.cancellation_cutoff_hours}
      timezone={settings.timezone}
    />
  );
}
