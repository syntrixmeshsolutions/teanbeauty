import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addDaysToDateStr,
  compareDateStr,
  formatDurationRange,
} from "@/lib/melbourne-time";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import type {
  BookingRpcItem,
  BookingStaff,
  ConfirmedBookingItemView,
  ConfirmedBookingView,
  SiteSettingsRow,
} from "./types";

export interface QuoteComputed {
  blockMinutes: number;
  totalCents: number | null;
  durationLabel: string;
  serviceIds: string[];
}

interface QuoteRpcRow {
  block_minutes: number;
  total_cents: number;
  service_ids: string[];
}

interface SlotRpcRow {
  staff_id: string;
  slot_start: string;
}

export async function readSiteSettings(supabase: SupabaseClient): Promise<SiteSettingsRow> {
  const { data, error } = await supabase
    .from("site_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error || !data) {
    throw error ?? new Error("site_settings_missing");
  }

  return data as SiteSettingsRow;
}

export async function runBookingQuote(
  supabase: SupabaseClient,
  items: BookingRpcItem[]
): Promise<QuoteComputed> {
  const { data, error } = await supabase.rpc("quote_booking", {
    p_items: items,
  });

  if (error) {
    throw error;
  }

  const row = (Array.isArray(data) ? data[0] : data) as QuoteRpcRow | undefined;
  if (!row) {
    throw new Error("quote_failed");
  }

  const serviceIds = row.service_ids ?? [];
  const optionIds = items
    .map((item) => item.option_id)
    .filter((id): id is string => Boolean(id));

  const [servicesRes, optionsRes] = await Promise.all([
    supabase
      .from("services")
      .select("id, duration_min, duration_max, price_cents")
      .in("id", serviceIds),
    optionIds.length > 0
      ? supabase
          .from("service_options")
          .select("id, duration_adjustment_min")
          .in("id", optionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (servicesRes.error) {
    throw servicesRes.error;
  }
  if (optionsRes.error) {
    throw optionsRes.error;
  }

  const servicesList = (servicesRes.data ?? []) as Array<{
    id: string;
    duration_min: number;
    duration_max: number;
    price_cents: number | null;
  }>;
  const optionsList = (optionsRes.data ?? []) as Array<{
    id: string;
    duration_adjustment_min: number;
  }>;

  const hasUnpriced = servicesList.some((s) => s.price_cents === null);
  const optionDurationDelta = optionsList.reduce(
    (sum, opt) => sum + (opt.duration_adjustment_min ?? 0),
    0
  );

  const minSum =
    servicesList.reduce((sum, s) => sum + s.duration_min, 0) + optionDurationDelta;
  const maxSum =
    servicesList.reduce((sum, s) => sum + s.duration_max, 0) + optionDurationDelta;

  const durationLabel =
    minSum > 0 && maxSum >= minSum
      ? formatDurationRange(minSum, maxSum)
      : formatDurationRange(row.block_minutes, row.block_minutes);

  return {
    blockMinutes: row.block_minutes,
    totalCents: hasUnpriced ? null : row.total_cents,
    durationLabel,
    serviceIds,
  };
}

export async function fetchAvailableSlotsForDate(
  supabase: SupabaseClient,
  dateStr: string,
  blockMinutes: number,
  serviceIds: string[],
  staffId?: string | null
): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_available_slots", {
    p_date: dateStr,
    p_block_minutes: blockMinutes,
    p_staff_id: staffId ?? null,
    p_service_ids: serviceIds,
  });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as SlotRpcRow[];
  const unique = new Set<string>();
  for (const row of rows) {
    if (row.slot_start) {
      unique.add(new Date(row.slot_start).toISOString());
    }
  }

  return Array.from(unique).sort();
}

export async function findNextAvailableDate(
  supabase: SupabaseClient,
  afterDateStr: string,
  maxDateStr: string,
  blockMinutes: number,
  serviceIds: string[],
  staffId?: string | null
): Promise<string | null> {
  const batchSize = 10;
  let cursor = addDaysToDateStr(afterDateStr, 1);

  while (compareDateStr(cursor, maxDateStr) <= 0) {
    const batch: string[] = [];
    for (let i = 0; i < batchSize && compareDateStr(cursor, maxDateStr) <= 0; i += 1) {
      batch.push(cursor);
      cursor = addDaysToDateStr(cursor, 1);
    }

    const results = await Promise.all(
      batch.map(async (dateStr) => {
        const slots = await fetchAvailableSlotsForDate(
          supabase,
          dateStr,
          blockMinutes,
          serviceIds,
          staffId
        );
        return slots.length > 0 ? dateStr : null;
      })
    );

    const firstHit = results.find((d): d is string => d !== null);
    if (firstHit) {
      return firstHit;
    }
  }

  return null;
}

export async function fetchStaffForServices(
  supabase: SupabaseClient,
  serviceIds: string[]
): Promise<BookingStaff[]> {
  const { data, error } = await supabase.rpc("staff_for_services", {
    p_service_ids: serviceIds,
  });

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as Array<{
    id: string;
    name: string;
    bio: string | null;
    photo_url: string | null;
    sort_order: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    bio: r.bio,
    photoUrl: r.photo_url,
    sortOrder: r.sort_order,
  }));
}

export async function getStaffName(
  supabase: SupabaseClient,
  staffId: string
): Promise<string> {
  const { data, error } = await supabase
    .from("staff")
    .select("name")
    .eq("id", staffId)
    .maybeSingle();

  if (error || !data) {
    return "Your Stylist";
  }

  return data.name;
}

export async function bookingRequiresSafetyCheck(
  supabase: SupabaseClient,
  bookingId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("booking_items")
    .select("service_id")
    .eq("booking_id", bookingId);

  if (error || !data || data.length === 0) {
    return false;
  }

  const serviceIds = (data as Array<{ service_id: string }>).map((row) => row.service_id);
  const { data: servicesData, error: servicesError } = await supabase
    .from("services")
    .select("id, requires_safety_check")
    .in("id", serviceIds);

  if (servicesError || !servicesData) {
    return false;
  }

  return (servicesData as Array<{ requires_safety_check: boolean }>).some(
    (s) => s.requires_safety_check
  );
}

export async function loadConfirmedBooking(params: {
  id?: string;
  ref?: string;
  token: string;
}): Promise<
  | { status: "unconfigured" }
  | { status: "not_found" }
  | { status: "found"; booking: ConfirmedBookingView }
> {
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return { status: "unconfigured" };
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(params.token)) {
    return { status: "not_found" };
  }

  let query = supabase
    .from("bookings")
    .select(
      "id, reference, manage_token, staff_id, status, start_at, end_at, guest_name, guest_email, guest_mobile, notes, allergy_notes, safety_consent, total_cents"
    )
    .eq("manage_token", params.token)
    .eq("status", "confirmed");

  if (params.id) {
    if (!uuidRegex.test(params.id)) {
      return { status: "not_found" };
    }
    query = query.eq("id", params.id);
  } else if (params.ref) {
    query = query.eq("reference", params.ref.trim().toUpperCase());
  } else {
    return { status: "not_found" };
  }

  const { data: bookingRow, error: bookingErr } = await query.maybeSingle();
  if (bookingErr || !bookingRow) {
    return { status: "not_found" };
  }

  const staffName = bookingRow.staff_id
    ? await getStaffName(supabase, bookingRow.staff_id)
    : "Your Stylist";

  const [settings, itemsRes] = await Promise.all([
    readSiteSettings(supabase),
    supabase
      .from("booking_items")
      .select("id, service_id, service_name, option_label, price_cents, block_minutes")
      .eq("booking_id", bookingRow.id),
  ]);

  const rawItems = (itemsRes.data ?? []) as Array<{
    id: string;
    service_id: string;
    service_name: string;
    option_label: string | null;
    price_cents: number;
    block_minutes: number;
  }>;

  const serviceIds = rawItems.map((item) => item.service_id);
  const priceMap = new Map<string, number | null>();

  if (serviceIds.length > 0) {
    const { data: svcPrices } = await supabase
      .from("services")
      .select("id, price_cents")
      .in("id", serviceIds);

    for (const row of (svcPrices ?? []) as Array<{ id: string; price_cents: number | null }>) {
      priceMap.set(row.id, row.price_cents);
    }
  }

  const hasUnpriced =
    bookingRow.total_cents === 0 &&
    rawItems.some((item) => priceMap.get(item.service_id) === null);

  const items: ConfirmedBookingItemView[] = rawItems.map((item) => ({
    id: item.id,
    serviceName: item.service_name,
    optionLabel: item.option_label,
    priceCents:
      item.price_cents === 0 && priceMap.get(item.service_id) === null
        ? null
        : item.price_cents,
    blockMinutes: item.block_minutes,
  }));

  return {
    status: "found",
    booking: {
      id: bookingRow.id,
      reference: bookingRow.reference,
      manageToken: bookingRow.manage_token,
      status: bookingRow.status,
      startAt: new Date(bookingRow.start_at).toISOString(),
      endAt: new Date(bookingRow.end_at).toISOString(),
      staffId: bookingRow.staff_id,
      staffName,
      guestName: bookingRow.guest_name ?? "",
      guestEmail: bookingRow.guest_email ?? "",
      guestMobile: bookingRow.guest_mobile ?? "",
      notes: bookingRow.notes ?? null,
      allergyNotes: bookingRow.allergy_notes ?? null,
      safetyConsent: Boolean(bookingRow.safety_consent),
      totalCents: hasUnpriced ? null : bookingRow.total_cents,
      timezone: settings.timezone,
      items,
    },
  };
}

