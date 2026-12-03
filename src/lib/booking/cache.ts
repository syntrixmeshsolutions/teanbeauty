import { revalidatePath, revalidateTag } from "next/cache";

export const BOOKING_CATALOG_CACHE_TAG = "booking-catalog";
export const OPENING_HOURS_CACHE_TAG = "opening-hours";

/**
 * Purges cached catalog, prices, and booking/service pages immediately after admin updates.
 */
export function revalidateBookingCatalog() {
  try {
    revalidateTag(BOOKING_CATALOG_CACHE_TAG, "max");
    revalidatePath("/");
    revalidatePath("/book");
    revalidatePath("/services");
  } catch (err) {
    console.warn("[cache] Failed to revalidate booking catalog:", err);
  }
}

/**
 * Purges cached business hours across Home, Contact, Book, and SiteFooter after admin hours updates.
 */
export function revalidateOpeningHours() {
  try {
    revalidateTag(OPENING_HOURS_CACHE_TAG, "max");
    revalidatePath("/");
    revalidatePath("/contact");
    revalidatePath("/book");
    revalidatePath("/services");
    revalidatePath("/about");
  } catch (err) {
    console.warn("[cache] Failed to revalidate opening hours:", err);
  }
}
