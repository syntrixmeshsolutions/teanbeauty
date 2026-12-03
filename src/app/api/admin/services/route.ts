import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin/auth";
import { revalidateBookingCatalog } from "@/lib/booking/cache";
import type { AdminService, ServiceCategory, ServiceOption } from "@/lib/admin/types";

export async function GET() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;

  const [categoriesRes, servicesRes, optionsRes] = await Promise.all([
    adminClient.from("service_categories").select("*").order("sort_order"),
    adminClient.from("services").select("*").order("sort_order"),
    adminClient.from("service_options").select("*").order("sort_order"),
  ]);

  if (servicesRes.error) {
    console.error("Error fetching services:", servicesRes.error);
    return NextResponse.json({ error: "Failed to fetch services" }, { status: 500 });
  }

  const categories = (categoriesRes.data ?? []) as ServiceCategory[];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const options = (optionsRes.data ?? []) as ServiceOption[];
  const optionsByService = new Map<string, ServiceOption[]>();
  for (const opt of options) {
    const list = optionsByService.get(opt.service_id) ?? [];
    list.push(opt);
    optionsByService.set(opt.service_id, list);
  }

  const services: AdminService[] = (servicesRes.data ?? []).map((s) => ({
    ...s,
    category_name: categoryMap.get(s.category_id) || "General",
    options: optionsByService.get(s.id) ?? [],
  }));

  return NextResponse.json({ services, categories });
}

export async function POST(request: Request) {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { adminClient } = auth;
  const body = await request.json();

  const {
    name,
    slug,
    categoryId,
    description = "",
    priceCents = null,
    durationMin = 30,
    durationMax = 30,
    blockMinutes = 30,
    requiresSafetyCheck = false,
    isActive = true,
  } = body;

  if (!name || !name.trim()) {
    return NextResponse.json({ error: "Service name is required" }, { status: 400 });
  }

  const generatedSlug = (slug || name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  let catId = categoryId;
  if (!catId) {
    // Pick the first existing category or create a Default category
    const { data: firstCat } = await adminClient.from("service_categories").select("id").limit(1).maybeSingle();
    if (firstCat) {
      catId = firstCat.id;
    } else {
      const { data: newCat } = await adminClient
        .from("service_categories")
        .insert({ name: "General", sort_order: 0 })
        .select()
        .single();
      catId = newCat?.id;
    }
  }

  const { data: newService, error: insertErr } = await adminClient
    .from("services")
    .insert({
      name: name.trim(),
      slug: generatedSlug,
      category_id: catId,
      description: description?.trim() || "",
      price_cents: typeof priceCents === "number" ? priceCents : null,
      duration_min: Number(durationMin) || 15,
      duration_max: Math.max(Number(durationMax) || 15, Number(durationMin) || 15),
      block_minutes: Number(blockMinutes) || Math.max(Number(durationMax) || 15, Number(durationMin) || 15),
      requires_safety_check: Boolean(requiresSafetyCheck),
      is_active: Boolean(isActive),
    })
    .select()
    .single();

  if (insertErr || !newService) {
    console.error("Error creating service:", insertErr);
    return NextResponse.json({ error: "Failed to create service. Slug might already exist." }, { status: 400 });
  }

  const { data: catRow } = await adminClient
    .from("service_categories")
    .select("name")
    .eq("id", catId)
    .maybeSingle();

  revalidateBookingCatalog();
  return NextResponse.json(
    {
      service: {
        ...newService,
        category_name: catRow?.name || "General",
        options: [],
      },
    },
    { status: 201 }
  );
}
