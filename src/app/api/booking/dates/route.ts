import { NextResponse } from "next/server";
import {
  buildAvailabilityContext,
  hasAnyAvailableSlotForDate,
  type BookingIntervalRow,
  type BusinessHoursRow,
  type TimeOffIntervalRow,
} from "@/lib/booking/availability";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import { readSiteSettings } from "@/lib/booking/server-helpers";
import type { DatesApiResponse } from "@/lib/booking/types";
import { datesRequestSchema } from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  compareDateStr,
  getMonthDates,
  getTodayDateStr,
} from "@/lib/melbourne-time";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

interface QuoteRpcRow {
  block_minutes: number;
  total_cents: number;
  service_ids: string[];
}

export async function POST(request: Request) {
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return jsonNotConfiguredError();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_json", "Invalid request body.");
  }

  const parsed = datesRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  const monthDates = getMonthDates(parsed.data.month);
  if (monthDates.length === 0) {
    return jsonError(400, "invalid_month", "Invalid month format.");
  }

  // Pad range by 1 day on both ends to cover timezone offsets safely
  const rangeStartIso = `${addDaysToDateStr(monthDates[0], -1)}T00:00:00Z`;
  const rangeEndIso = `${addDaysToDateStr(monthDates[monthDates.length - 1], 1)}T23:59:59Z`;

  try {
    const [settings, quoteRes, hoursRes, timeOffRes, bookingsRes] = await Promise.all([
      readSiteSettings(supabase),
      supabase.rpc("quote_booking", { p_items: parsed.data.items }),
      supabase.from("business_hours").select("weekday, open_time, close_time"),
      supabase
        .from("time_off")
        .select("start_at, end_at")
        .lt("start_at", rangeEndIso)
        .gt("end_at", rangeStartIso),
      supabase
        .from("bookings")
        .select("start_at, blocked_until, status, hold_expires_at")
        .in("status", ["confirmed", "held"])
        .lt("start_at", rangeEndIso)
        .gt("blocked_until", rangeStartIso),
    ]);

    if (quoteRes.error) {
      throw quoteRes.error;
    }
    if (hoursRes.error) {
      throw hoursRes.error;
    }
    if (timeOffRes.error) {
      throw timeOffRes.error;
    }
    if (bookingsRes.error) {
      throw bookingsRes.error;
    }

    const quoteRow = (
      Array.isArray(quoteRes.data) ? quoteRes.data[0] : quoteRes.data
    ) as QuoteRpcRow | undefined;

    if (!quoteRow) {
      throw new Error("quote_failed");
    }

    const ctx = buildAvailabilityContext({
      settings,
      businessHours: (hoursRes.data ?? []) as BusinessHoursRow[],
      timeOff: (timeOffRes.data ?? []) as TimeOffIntervalRow[],
      bookings: (bookingsRes.data ?? []) as BookingIntervalRow[],
    });

    const today = getTodayDateStr(settings.timezone);
    const maxDate = addDaysToDateStr(today, settings.max_advance_days);

    const eligibleDates = monthDates.filter(
      (dateStr) =>
        compareDateStr(dateStr, today) >= 0 && compareDateStr(dateStr, maxDate) <= 0
    );

    const availableDates = eligibleDates.filter((dateStr) =>
      hasAnyAvailableSlotForDate(ctx, dateStr, quoteRow.block_minutes)
    );

    const response: DatesApiResponse = {
      month: parsed.data.month,
      availableDates,
      today,
      maxDate,
    };

    return NextResponse.json(response);
  } catch (err) {
    return jsonDatabaseError(err);
  }
}
