export interface SalonPhotoItem {
  id: string;
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
  priority?: boolean;
}

export const HERO_SALON_SLIDES: readonly SalonPhotoItem[] = [
  {
    id: "reception-showcase",
    src: "/images/salon/salon-reception-showcase.jpg",
    alt: "Tea N Beauty salon reception counter, pink panelling and arched sign",
    caption: "Reception desk & studio entry",
    width: 1500,
    height: 1125,
    priority: true,
  },
  {
    id: "feature-wall",
    src: "/images/salon/salon-feature-wall.jpg",
    alt: "Tea N Beauty front feature wall with brow threading and facial artwork",
    caption: "Brow, lash & skin studio signage",
    width: 1500,
    height: 1125,
  },
  {
    id: "logo-charcoal-arch",
    src: "/images/salon/salon-logo-charcoal-arch.jpg",
    alt: "Illuminated Tea N Beauty logo arch inside the salon",
    caption: "Signature Tea N Beauty arch",
    width: 1500,
    height: 1125,
  },
  {
    id: "front-kiosk",
    src: "/images/salon/salon-front-kiosk.jpg",
    alt: "Curved white, gold and pink salon exterior counter with menu board",
    caption: "Studio counter & displayed menu",
    width: 1500,
    height: 1125,
  },
];

export const ABOUT_INTERIOR_SLIDES: readonly SalonPhotoItem[] = [
  {
    id: "stations-wide",
    src: "/images/salon/salon-stations-wide.jpg",
    alt: "Two reclining salon chairs facing illuminated brass vanity mirrors",
    caption: "Treatment chairs & warm vanity lighting",
    width: 1500,
    height: 1125,
  },
  {
    id: "chair-mirrors-detail",
    src: "/images/salon/salon-chair-mirrors-detail.jpg",
    alt: "Clean treatment counter with globe lights, mirror and brow chair",
    caption: "Tidy stations prepared between appointments",
    width: 1500,
    height: 1125,
  },
  {
    id: "entry-wide",
    src: "/images/salon/salon-entry-wide.jpg",
    alt: "View from Tea N Beauty reception into the lit treatment bay",
    caption: "Walk-in reception opening to styling chairs",
    width: 1500,
    height: 1125,
  },
  {
    id: "signage-white-arch",
    src: "/images/salon/salon-signage-white-arch.jpg",
    alt: "Close-up of the white Tea N Beauty arch beside treatment stations",
    caption: "Welcome arch & check-in counter",
    width: 1500,
    height: 1125,
  },
];

export const TREATMENT_MENU_SLIDES: readonly SalonPhotoItem[] = [
  {
    id: "menu-feature-wall",
    src: "/images/salon/salon-feature-wall.jpg",
    alt: "Tea N Beauty front wall highlighting brow threading and facial care",
    caption: "Brows, lashes, facials & waxing",
    width: 1500,
    height: 1125,
  },
  {
    id: "menu-kiosk-wide",
    src: "/images/salon/salon-kiosk-wide.jpg",
    alt: "Wide view of Tea N Beauty kiosk reception and treatment space",
    caption: "Dedicated studio bays for unhurried sessions",
    width: 1500,
    height: 1125,
  },
  {
    id: "menu-walkway-view",
    src: "/images/salon/salon-walkway-view.jpg",
    alt: "Approach view showing reception timber panelling and treatment chairs",
    caption: "Easy walk-up access inside the centre",
    width: 1500,
    height: 1125,
  },
];

export const STUDIO_PORTRAIT_SLIDES: readonly SalonPhotoItem[] = [
  {
    id: "chairs-portrait",
    src: "/images/salon/salon-chairs-portrait.jpg",
    alt: "Vertical interior view of reclining black beauty chairs and mirrors",
    caption: "Quiet treatment bay & mirrors",
    width: 1125,
    height: 1500,
  },
  {
    id: "reception-portrait",
    src: "/images/salon/salon-reception-portrait.jpg",
    alt: "Fluted wood reception counter with Tea N Beauty arch sign above",
    caption: "Fluted timber reception desk",
    width: 1125,
    height: 1500,
  },
  {
    id: "entry-portrait",
    src: "/images/salon/salon-entry-portrait.jpg",
    alt: "Portrait view looking straight into Tea N Beauty reception and chairs",
    caption: "Calm entry walkway into the studio",
    width: 1125,
    height: 1500,
  },
];

/**
 * Full 13-photo swipeable tour showcasing every corner and orientation of the real Tea N Beauty salon.
 */
export const STUDIO_GALLERY_ALL: readonly SalonPhotoItem[] = [
  {
    id: "gal-reception-showcase",
    src: "/images/salon/salon-reception-showcase.jpg",
    alt: "Tea N Beauty front reception counter and pink panelling",
    caption: "Front reception & signage",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-chairs-portrait",
    src: "/images/salon/salon-chairs-portrait.jpg",
    alt: "Reclining treatment chairs and warm vanity mirrors",
    caption: "Reclining brow & lash chairs",
    width: 1125,
    height: 1500,
  },
  {
    id: "gal-stations-wide",
    src: "/images/salon/salon-stations-wide.jpg",
    alt: "Wide view inside Tea N Beauty mirrors, globe sconces and prep counter",
    caption: "Bright mirrors & prep counter",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-reception-portrait",
    src: "/images/salon/salon-reception-portrait.jpg",
    alt: "Vertical view of fluted wood check-in counter and Tea N Beauty sign",
    caption: "Fluted wood check-in counter",
    width: 1125,
    height: 1500,
  },
  {
    id: "gal-feature-wall",
    src: "/images/salon/salon-feature-wall.jpg",
    alt: "Front feature wall with brow threading and glowing skin portraits",
    caption: "Feature wall & brow artwork",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-entry-portrait",
    src: "/images/salon/salon-entry-portrait.jpg",
    alt: "Front doorway between reception and curved bay divider",
    caption: "Studio entrance & waiting space",
    width: 1125,
    height: 1500,
  },
  {
    id: "gal-chair-mirrors-detail",
    src: "/images/salon/salon-chair-mirrors-detail.jpg",
    alt: "Detailed look at station setup with tissues, tabletop mirror and pump bottles",
    caption: "Individual treatment station",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-entry-wide",
    src: "/images/salon/salon-entry-wide.jpg",
    alt: "Wide view from entry into sunlit treatment chairs",
    caption: "Reception looking into chairs",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-logo-charcoal-arch",
    src: "/images/salon/salon-logo-charcoal-arch.jpg",
    alt: "Close-up of charcoal arch with Tea N Beauty logo",
    caption: "Charcoal logo feature arch",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-signage-white-arch",
    src: "/images/salon/salon-signage-white-arch.jpg",
    alt: "White reception arch logo with station in background",
    caption: "White reception logo arch",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-walkway-view",
    src: "/images/salon/salon-walkway-view.jpg",
    alt: "Walkway approach showing kiosk reception and pink curve",
    caption: "Walkway view of studio entrance",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-kiosk-wide",
    src: "/images/salon/salon-kiosk-wide.jpg",
    alt: "Full wide shot of Tea N Beauty kiosk exterior",
    caption: "Full salon kiosk overview",
    width: 1500,
    height: 1125,
  },
  {
    id: "gal-front-kiosk",
    src: "/images/salon/salon-front-kiosk.jpg",
    alt: "Frosted panel and curved front counter with menu card",
    caption: "Frosted counter & menu display",
    width: 1500,
    height: 1125,
  },
];
