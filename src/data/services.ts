export type ServiceCategory =
  | "Brows"
  | "Lashes"
  | "Face hair removal"
  | "Facials"
  | "Body waxing";

export interface ServiceItem {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  durationMin: number;
  durationMax: number;
  /**
   * Longest value of the duration range, used by Phase 2 scheduling.
   */
  blockMinutes: number;
  priceCents: number | null;
  description: string;
  requiresOnlinePayment: boolean;
  options?: readonly string[];
}

export interface CategoryMeta {
  category: ServiceCategory;
  slug: string;
  eyebrow: string;
  intro: string;
  optionNote?: string;
}

export const SERVICE_CATEGORIES: readonly CategoryMeta[] = [
  {
    category: "Brows",
    slug: "brows",
    eyebrow: "01 / Brows",
    intro: "Measured to suit your natural arch, whether you prefer wax, thread, tint, henna or lamination.",
  },
  {
    category: "Lashes",
    slug: "lashes",
    eyebrow: "02 / Lashes",
    intro: "From a simple lift and tint to natural, classic, hybrid or volume lash extensions.",
  },
  {
    category: "Face hair removal",
    slug: "face-hair-removal",
    eyebrow: "03 / Face hair removal",
    intro: "Quick, tidy facial hair removal — let us know if you prefer warm wax or threading.",
    optionNote: "Choose wax or thread",
  },
  {
    category: "Facials",
    slug: "facials",
    eyebrow: "04 / Facials",
    intro: "Quiet skin time tailored to how your skin feels on the day, from a 15-minute refresh to a deep cleanse.",
  },
  {
    category: "Body waxing",
    slug: "body-waxing",
    eyebrow: "05 / Body waxing",
    intro: "Unrushed, gentle waxing for arms, underarms and lower legs.",
  },
] as const;

export const SERVICES: readonly ServiceItem[] = [
  // Brows
  {
    id: "brow-wax-or-threading",
    slug: "eyebrow-wax-or-threading",
    name: "Eyebrow Wax or Threading",
    category: "Brows",
    durationMin: 10,
    durationMax: 15,
    blockMinutes: 15,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Wax", "Thread"],
  },
  {
    id: "eyebrow-tint",
    slug: "eyebrow-tint",
    name: "Eyebrow Tint",
    category: "Brows",
    durationMin: 12,
    durationMax: 15,
    blockMinutes: 15,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "eyebrow-henna",
    slug: "eyebrow-henna",
    name: "Eyebrow Henna",
    category: "Brows",
    durationMin: 15,
    durationMax: 20,
    blockMinutes: 20,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "eyebrow-lamination",
    slug: "eyebrow-lamination",
    name: "Eyebrow Lamination",
    category: "Brows",
    durationMin: 45,
    durationMax: 45,
    blockMinutes: 45,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },

  // Lashes
  {
    id: "lash-lift-with-tint",
    slug: "lash-lift-with-tint",
    name: "Lash Lift with Tint",
    category: "Lashes",
    durationMin: 45,
    durationMax: 55,
    blockMinutes: 55,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "eyelash-tint",
    slug: "eyelash-tint",
    name: "Eyelash Tint",
    category: "Lashes",
    durationMin: 12,
    durationMax: 15,
    blockMinutes: 15,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "lash-extensions-natural-classic",
    slug: "lash-extensions-natural-classic",
    name: "Lash Extensions, Natural or Classic",
    category: "Lashes",
    durationMin: 60,
    durationMax: 60,
    blockMinutes: 60,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Natural", "Classic"],
  },
  {
    id: "lash-extensions-hybrid-volume",
    slug: "lash-extensions-hybrid-volume",
    name: "Lash Extensions, Hybrid or Volume",
    category: "Lashes",
    durationMin: 90,
    durationMax: 90,
    blockMinutes: 90,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Hybrid", "Volume"],
  },

  // Face hair removal
  {
    id: "upper-lip",
    slug: "upper-lip",
    name: "Upper Lip",
    category: "Face hair removal",
    durationMin: 5,
    durationMax: 5,
    blockMinutes: 5,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Wax", "Thread"],
  },
  {
    id: "chin",
    slug: "chin",
    name: "Chin",
    category: "Face hair removal",
    durationMin: 5,
    durationMax: 5,
    blockMinutes: 5,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Wax", "Thread"],
  },
  {
    id: "full-face",
    slug: "full-face",
    name: "Full Face",
    category: "Face hair removal",
    durationMin: 25,
    durationMax: 30,
    blockMinutes: 30,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
    options: ["Wax", "Thread"],
  },

  // Facials
  {
    id: "mini-facial",
    slug: "mini-facial",
    name: "Mini Facial",
    category: "Facials",
    durationMin: 15,
    durationMax: 15,
    blockMinutes: 15,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "fruit-hydration-glow-facial",
    slug: "fruit-hydration-glow-facial",
    name: "Fruit, Hydration and Glow Facial",
    category: "Facials",
    durationMin: 30,
    durationMax: 30,
    blockMinutes: 30,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "deep-cleanse-deluxe-facial",
    slug: "deep-cleanse-deluxe-facial",
    name: "Deep Cleanse / Deluxe Facial",
    category: "Facials",
    durationMin: 45,
    durationMax: 45,
    blockMinutes: 45,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },

  // Body waxing
  {
    id: "underarms",
    slug: "underarms",
    name: "Underarms",
    category: "Body waxing",
    durationMin: 10,
    durationMax: 10,
    blockMinutes: 10,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "half-arms",
    slug: "half-arms",
    name: "Half Arms",
    category: "Body waxing",
    durationMin: 15,
    durationMax: 15,
    blockMinutes: 15,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "full-arms",
    slug: "full-arms",
    name: "Full Arms",
    category: "Body waxing",
    durationMin: 25,
    durationMax: 30,
    blockMinutes: 30,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
  {
    id: "half-legs",
    slug: "half-legs",
    name: "Half Legs",
    category: "Body waxing",
    durationMin: 25,
    durationMax: 25,
    blockMinutes: 25,
    priceCents: null,
    description: "",
    requiresOnlinePayment: false,
  },
] as const;

export function getServicesByCategory(category: ServiceCategory): ServiceItem[] {
  return SERVICES.filter((service) => service.category === category);
}

export function getGroupedServices(): Array<{
  meta: CategoryMeta;
  items: ServiceItem[];
}> {
  return SERVICE_CATEGORIES.map((meta) => ({
    meta,
    items: getServicesByCategory(meta.category),
  }));
}

export function formatDuration(service: Pick<ServiceItem, "durationMin" | "durationMax">): string {
  if (service.durationMin === service.durationMax) {
    return `${service.durationMin} min`;
  }
  return `${service.durationMin}–${service.durationMax} min`;
}

export function formatPrice(priceCents: number | null): string {
  if (priceCents === null || Number.isNaN(priceCents)) {
    return "Price TBC";
  }
  const dollars = priceCents / 100;
  if (dollars % 1 === 0) {
    return `$${dollars.toFixed(0)}`;
  }
  return `$${dollars.toFixed(2)}`;
}

