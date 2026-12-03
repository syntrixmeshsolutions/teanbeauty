import { NextResponse } from "next/server";
import {
  buildAvailabilityContext,
  computeAvailableSlotsForDate,
  findNextAvailableDateFast,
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
import type { SlotsApiResponse } from "@/lib/booking/types";
import { slotsRequestSchema } from "@/lib/booking/validation";
import {
  addDaysToDateStr,
  compareDateStr,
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

  const parsed = slotsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  // Cover from yesterday through 100 days ahead in case nextAvailableDate is needed
  const now = new Date();
  const rangeStartIso = new Date(now.getTime() - 2 * 86_400_000).toISOString();
  const rangeEndIso = new Date(now.getTime() + 100 * 86_400_000).toISOString();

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
      nowMs: now.getTime(),
    });

    const today = getTodayDateStr(settings.timezone, now);
    const slots = computeAvailableSlotsForDate(
      ctx,
      parsed.data.date,
      quoteRow.block_minutes
    );

    let nextAvailableDate: string | null = null;
    if (slots.length === 0) {
      const searchStart =
        compareDateStr(parsed.data.date, today) < 0
          ? addDaysToDateStr(today, -1)
          : parsed.data.date;
      nextAvailableDate = findNextAvailableDateFast(
        ctx,
        searchStart,
        quoteRow.block_minutes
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
