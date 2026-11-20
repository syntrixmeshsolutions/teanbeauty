import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import {
  fetchAvailableSlotsForDate,
  readSiteSettings,
  runBookingQuote,
} from "@/lib/booking/server-helpers";
import type { DatesApiResponse } from "@/lib/booking/types";
import { datesRequestSchema } from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  compareDateStr,
  getMonthDates,
  getTodayDateStr,
} from "@/lib/melbourne-time";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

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

  try {
    const [settings, quote] = await Promise.all([
      readSiteSettings(supabase),
      runBookingQuote(supabase, parsed.data.items),
    ]);

    const today = getTodayDateStr(settings.timezone);
    const maxDate = addDaysToDateStr(today, settings.max_advance_days);
    const monthDates = getMonthDates(parsed.data.month).filter(
      (dateStr) =>
        compareDateStr(dateStr, today) >= 0 && compareDateStr(dateStr, maxDate) <= 0
    );

    const checks = await Promise.all(
      monthDates.map(async (dateStr) => {
        const slots = await fetchAvailableSlotsForDate(
          supabase,
          dateStr,
          quote.blockMinutes,
          quote.serviceIds,
          parsed.data.staffId
        );
        return slots.length > 0 ? dateStr : null;
      })
    );

    const availableDates = checks.filter((d): d is string => d !== null);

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

