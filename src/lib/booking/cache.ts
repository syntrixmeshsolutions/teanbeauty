import { revalidatePath, revalidateTag } from "next/cache";

export const BOOKING_CATALOG_CACHE_TAG = "booking-catalog";

/**
 * Purges cached catalog, prices, and booking/service pages immediately after admin updates.
 */
export function revalidateBookingCatalog() {
  try {
    revalidateTag(BOOKING_CATALOG_CACHE_TAG, "max");
    revalidatePath("/book");
    revalidatePath("/services");
  } catch (err) {
    console.warn("[cache] Failed to revalidate booking catalog:", err);
  }
}
