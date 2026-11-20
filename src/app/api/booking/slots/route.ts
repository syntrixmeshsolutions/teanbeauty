import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import {
  fetchAvailableSlotsForDate,
  findNextAvailableDate,
  readSiteSettings,
  runBookingQuote,
} from "@/lib/booking/server-helpers";
import type { SlotsApiResponse } from "@/lib/booking/types";
import { slotsRequestSchema } from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  compareDateStr,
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

  const parsed = slotsRequestSchema.safeParse(body);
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

    const slots = await fetchAvailableSlotsForDate(
      supabase,
      parsed.data.date,
      quote.blockMinutes,
      quote.serviceIds,
      parsed.data.staffId
    );

    let nextAvailableDate: string | null = null;
    if (slots.length === 0) {
      const searchStart =
        compareDateStr(parsed.data.date, today) < 0
          ? addDaysToDateStr(today, -1)
          : parsed.data.date;
      nextAvailableDate = await findNextAvailableDate(
        supabase,
        searchStart,
        maxDate,
        quote.blockMinutes,
        quote.serviceIds,
        parsed.data.staffId
      );
    }

    const response: SlotsApiResponse = {
      date: parsed.data.date,
      slots,
      nextAvailableDate,
    };

    return NextResponse.json(response);
  } catch (err) {
    return jsonDatabaseError(err);
  }
}

