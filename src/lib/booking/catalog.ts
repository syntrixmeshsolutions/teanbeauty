import { unstable_cache } from "next/cache";
import { isPublicSupabaseConfigured } from "@/lib/supabase/config";
import { getPublicSupabaseClient } from "@/lib/supabase/public";
import { BOOKING_CATALOG_CACHE_TAG } from "./cache";
import type {
  BookingCatalogData,
  BookingCategoryGroup,
  BookingService,
  BookingServiceOption,
  SiteSettingsRow,
} from "./types";

export type CatalogLoadResult =
  | { status: "unconfigured" }
  | { status: "error"; message: string }
  | { status: "ready"; data: BookingCatalogData };

interface RawCategoryRow {
  id: string;
  name: string;
  sort_order: number;
}

interface RawServiceRow {
  id: string;
  category_id: string;
  slug: string;
  name: string;
  description: string;
  duration_min: number;
  duration_max: number;
  block_minutes: number;
  price_cents: number | null;
  requires_online_payment: boolean;
  requires_safety_check: boolean;
  is_active: boolean;
  sort_order: number;
}

interface RawOptionRow {
  id: string;
  service_id: string;
  label: string;
  price_adjustment_cents: number;
  duration_adjustment_min: number;
  sort_order: number;
}

async function fetchCatalogFromSupabaseOnce(): Promise<BookingCatalogData> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) {
    throw new Error("supabase_unconfigured");
  }

  const [settingsRes, categoriesRes, servicesRes, optionsRes] = await Promise.all([
    supabase.from("site_settings").select("*").eq("id", 1).single(),
    supabase.from("service_categories").select("id, name, sort_order").order("sort_order", { ascending: true }),
    supabase
      .from("services")
      .select(
        "id, category_id, slug, name, description, duration_min, duration_max, block_minutes, price_cents, requires_online_payment, requires_safety_check, is_active, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("service_options")
      .select("id, service_id, label, price_adjustment_cents, duration_adjustment_min, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  if (settingsRes.error || categoriesRes.error || servicesRes.error || optionsRes.error) {
    const firstErr =
      settingsRes.error ?? categoriesRes.error ?? servicesRes.error ?? optionsRes.error;
    throw new Error(firstErr?.message ?? "catalog_fetch_failed");
  }

  const settings = settingsRes.data as SiteSettingsRow;
  const rawCategories = (categoriesRes.data ?? []) as RawCategoryRow[];
  const rawServices = (servicesRes.data ?? []) as RawServiceRow[];
  const rawOptions = (optionsRes.data ?? []) as RawOptionRow[];

  const optionsByService = new Map<string, BookingServiceOption[]>();
  for (const opt of rawOptions) {
    const list = optionsByService.get(opt.service_id) ?? [];
    list.push({
      id: opt.id,
      serviceId: opt.service_id,
      label: opt.label,
      priceAdjustmentCents: opt.price_adjustment_cents,
      durationAdjustmentMin: opt.duration_adjustment_min,
      sortOrder: opt.sort_order,
    });
    optionsByService.set(opt.service_id, list);
  }

  const servicesByCategory = new Map<string, BookingService[]>();
  for (const svc of rawServices) {
    const list = servicesByCategory.get(svc.category_id) ?? [];
    list.push({
      id: svc.id,
      categoryId: svc.category_id,
      slug: svc.slug,
      name: svc.name,
      description: svc.description ?? "",
      durationMin: svc.duration_min,
      durationMax: svc.duration_max,
      blockMinutes: svc.block_minutes,
      priceCents: svc.price_cents,
      requiresOnlinePayment: svc.requires_online_payment,
      requiresSafetyCheck: svc.requires_safety_check,
      sortOrder: svc.sort_order,
      options: optionsByService.get(svc.id) ?? [],
    });
    servicesByCategory.set(svc.category_id, list);
  }

  const categories: BookingCategoryGroup[] = rawCategories
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      sortOrder: cat.sort_order,
      services: servicesByCategory.get(cat.id) ?? [],
    }))
    .filter((cat) => cat.services.length > 0);

  return { settings, categories };
}

async function fetchCatalogWithRetry(): Promise<BookingCatalogData> {
  try {
    return await fetchCatalogFromSupabaseOnce();
  } catch {
    // Brief retry once on transient Supabase connection/cold-start hiccup
    await new Promise((resolve) => setTimeout(resolve, 250));
    return await fetchCatalogFromSupabaseOnce();
  }
}

const getCachedCatalog = unstable_cache(
  fetchCatalogWithRetry,
  ["booking-catalog-v1"],
  {
    revalidate: 60,
    tags: [BOOKING_CATALOG_CACHE_TAG],
  }
);

export async function loadBookingCatalog(): Promise<CatalogLoadResult> {
  if (!isPublicSupabaseConfigured()) {
    return { status: "unconfigured" };
  }

  try {
    const data = await getCachedCatalog();
    return { status: "ready", data };
  } catch (err) {
    console.error("[catalog] loadBookingCatalog failed:", err);
    return {
      status: "error",
      message: "We could not load our treatment list right now. Please try again shortly.",
    };
  }
}
