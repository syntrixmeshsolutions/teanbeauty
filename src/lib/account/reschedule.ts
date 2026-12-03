import "server-only";
import {
  buildAvailabilityContext,
  computeAvailableSlotsForDate,
  type BookingIntervalRow,
  type BusinessHoursRow,
  type TimeOffIntervalRow,
} from "@/lib/booking/availability";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { SiteSettingsRow } from "@/lib/booking/types";
import {
  addDaysToDateStr,
  DEFAULT_TIMEZONE,
  getTodayDateStr,
  parseDateStr,
} from "@/lib/melbourne-time";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import {
  getAuthenticatedUserFromRequest,
  isCustomerBookingOwner,
  type AuthenticatedRequestUser,
} from "@/lib/supabase/server-client";

interface RescheduleBookingRow {
  id: string;
  status: string;
  start_at: string;
  end_at: string;
  guest_email: string | null;
  user_id: string | null;
  profile_id: string | null;
}

export interface LoadedRescheduleData {
  adminClient: NonNullable<ReturnType<typeof getAdminSupabaseClient>>;
  authUser: AuthenticatedRequestUser;
  booking: RescheduleBookingRow;
  settings: SiteSettingsRow;
  blockMinutes: number;
  businessHours: BusinessHoursRow[];
  timeOff: TimeOffIntervalRow[];
  otherBookings: BookingIntervalRow[];
}

export type LoadRescheduleResult =
  | { ok: true; data: LoadedRescheduleData }
  | { ok: false; status: number; code?: string; error: string };

/**
 * Authenticates the customer, verifies booking ownership/status/cutoff, and
 * loads availability inputs for a target date or timestamp in parallel.
 */
export async function loadRescheduleContext(params: {
  bookingId: string;
  targetDateStr?: string;
  targetStartMs?: number;
  checkCutoff?: boolean;
}): Promise<LoadRescheduleResult> {
  let rangeStartIso: string;
  let rangeEndIso: string;

  if (params.targetDateStr !== undefined) {
    if (!parseDateStr(params.targetDateStr)) {
      return { ok: false, status: 400, error: "Invalid date format." };
    }
    rangeStartIso = `${addDaysToDateStr(params.targetDateStr, -1)}T00:00:00.000Z`;
    rangeEndIso = `${addDaysToDateStr(params.targetDateStr, 2)}T00:00:00.000Z`;
  } else if (params.targetStartMs !== undefined && Number.isFinite(params.targetStartMs)) {
    rangeStartIso = new Date(params.targetStartMs - 2 * 86_400_000).toISOString();
    rangeEndIso = new Date(params.targetStartMs + 2 * 86_400_000).toISOString();
  } else {
    return { ok: false, status: 400, error: "Invalid target date or time." };
  }

  const authUser = await getAuthenticatedUserFromRequest({ requireEmail: true });
  if (!authUser) {
    return { ok: false, status: 401, error: "Authentication required" };
  }

  const adminClient = getAdminSupabaseClient();
  if (!adminClient) {
    return { ok: false, status: 500, error: "Server configuration error" };
  }

  // Run all DB lookups in parallel to minimize latency
  let bookingRes;
  let itemsRes;
  let settings;
  let hoursRes;
  let timeOffRes;
  let otherBookingsRes;

  try {
    [bookingRes, itemsRes, settings, hoursRes, timeOffRes, otherBookingsRes] =
      await Promise.all([
        adminClient
          .from("bookings")
          .select("id, status, start_at, end_at, guest_email, user_id, profile_id")
          .eq("id", params.bookingId)
          .maybeSingle(),
        adminClient
          .from("booking_items")
          .select("block_minutes")
          .eq("booking_id", params.bookingId),
        readSiteSettings(adminClient),
        adminClient.from("business_hours").select("weekday, open_time, close_time"),
        adminClient
          .from("time_off")
          .select("start_at, end_at")
          .lt("start_at", rangeEndIso)
          .gt("end_at", rangeStartIso),
        adminClient
          .from("bookings")
          .select("start_at, blocked_until, status, hold_expires_at")
          .neq("id", params.bookingId)
          .in("status", ["confirmed", "held"])
          .lt("start_at", rangeEndIso)
          .gt("blocked_until", rangeStartIso),
      ]);
  } catch {
    return { ok: false, status: 500, error: "Could not check salon availability." };
  }

  if (bookingRes.error || !bookingRes.data) {
    return { ok: false, status: 404, error: "Booking not found" };
  }

  const booking = bookingRes.data as RescheduleBookingRow;
  if (!isCustomerBookingOwner(booking, authUser)) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (booking.status !== "confirmed") {
    return {
      ok: false,
      status: 400,
      error: "Only confirmed bookings can be rescheduled.",
    };
  }

  if (params.checkCutoff !== false) {
    const cutoffMs = settings.cancellation_cutoff_hours * 60 * 60 * 1000;
    const msUntilAppointment = Date.parse(booking.start_at) - Date.now();
    if (msUntilAppointment < cutoffMs) {
      return {
        ok: false,
        status: 400,
        code: "too_late_to_reschedule",
        error: `Online rescheduling is only available up to ${settings.cancellation_cutoff_hours} hours before your appointment. Please contact the salon directly on (03) 9000 0000.`,
      };
    }
  }

  if (hoursRes.error || timeOffRes.error || otherBookingsRes.error) {
    return { ok: false, status: 500, error: "Could not check salon availability." };
  }

  const itemsMinutes = (
    (itemsRes.data ?? []) as Array<{ block_minutes: number | null }>
  ).reduce((sum, item) => sum + Number(item.block_minutes ?? 0), 0);
  const diffMinutes = Math.round(
    (Date.parse(booking.end_at) - Date.parse(booking.start_at)) / 60_000
  );
  const blockMinutes = itemsMinutes > 0 ? itemsMinutes : diffMinutes;

  if (!Number.isFinite(blockMinutes) || blockMinutes <= 0) {
    return { ok: false, status: 400, error: "Invalid booking duration." };
  }

  return {
    ok: true,
    data: {
      adminClient,
      authUser,
      booking,
      settings,
      blockMinutes,
      businessHours: (hoursRes.data ?? []) as BusinessHoursRow[],
      timeOff: (timeOffRes.data ?? []) as TimeOffIntervalRow[],
      otherBookings: (otherBookingsRes.data ?? []) as BookingIntervalRow[],
    },
  };
}

export function computeRescheduleSlotsForDate(
  data: LoadedRescheduleData,
  targetDateStr: string
): string[] {
  const ctx = buildAvailabilityContext({
    settings: data.settings,
    businessHours: data.businessHours,
    timeOff: data.timeOff,
    bookings: data.otherBookings,
  });

  return computeAvailableSlotsForDate(ctx, targetDateStr, data.blockMinutes);
}

/**
 * Validates that newStartAt is a currently available slot for the booking, then
 * atomically updates start_at / end_at / blocked_until while enforcing the DB
 * exclusion constraint against concurrent overlaps.
 */
export async function rescheduleBookingAtomic(params: {
  bookingId: string;
  newStartAt: string;
}): Promise<
  | { ok: true; startAt: string; endAt: string }
  | { ok: false; status: number; code?: string; error: string }
> {
  const newStartMs = Date.parse(params.newStartAt);
  if (!Number.isFinite(newStartMs)) {
    return { ok: false, status: 400, error: "Invalid appointment time." };
  }

  const loaded = await loadRescheduleContext({
    bookingId: params.bookingId,
    targetStartMs: newStartMs,
    checkCutoff: true,
  });

  if (!loaded.ok) {
    return loaded;
  }

  const { adminClient, booking, settings, blockMinutes } = loaded.data;
  const tz = settings.timezone || DEFAULT_TIMEZONE;
  const targetDateStr = getTodayDateStr(tz, new Date(newStartMs));
  const availableSlots = computeRescheduleSlotsForDate(loaded.data, targetDateStr);
  const slotMatches = availableSlots.some((slotIso) => Date.parse(slotIso) === newStartMs);

  if (!slotMatches) {
    return {
      ok: false,
      status: 409,
      code: "slot_unavailable",
      error: "That time slot is no longer available. Please choose another time.",
    };
  }

  const startAtIso = new Date(newStartMs).toISOString();
  const endAtIso = new Date(newStartMs + blockMinutes * 60_000).toISOString();
  const blockedUntilIso = new Date(
    newStartMs + (blockMinutes + settings.buffer_minutes) * 60_000
  ).toISOString();

  const { error: updateErr } = await adminClient
    .from("bookings")
    .update({
      start_at: startAtIso,
      end_at: endAtIso,
      blocked_until: blockedUntilIso,
      updated_at: new Date().toISOString(),
    })
    .eq("id", booking.id)
    .eq("status", "confirmed");

  if (updateErr) {
    const msg = updateErr.message?.toLowerCase() ?? "";
    if (updateErr.code === "23P01" || msg.includes("no_overlapping")) {
      return {
        ok: false,
        status: 409,
        code: "slot_unavailable",
        error: "That time slot was just booked. Please choose another time.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: updateErr.message || "Could not reschedule booking. Please try again.",
    };
  }

  return { ok: true, startAt: startAtIso, endAt: endAtIso };
}
