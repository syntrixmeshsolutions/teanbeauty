import { verifyAdminSession } from "@/lib/admin/auth";
import { AdminServicesView } from "@/components/admin/AdminServicesView";
import type { AdminService, ServiceCategory, ServiceOption } from "@/lib/admin/types";

export const dynamic = "force-dynamic";

export default async function AdminServicesPage() {
  const auth = await verifyAdminSession();
  if (!auth.ok) {
    return null;
  }

  const { adminClient } = auth;

  const [categoriesRes, servicesRes, optionsRes] = await Promise.all([
    adminClient.from("service_categories").select("*").order("sort_order"),
    adminClient.from("services").select("*").order("sort_order"),
    adminClient.from("service_options").select("*").order("sort_order"),
  ]);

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

  return (
    <AdminServicesView
      initialServices={services}
      categories={categories}
    />
  );
}
