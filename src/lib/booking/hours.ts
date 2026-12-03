import { unstable_cache } from "next/cache";
import { SITE_CONFIG, type OpeningHour } from "@/config/site";
import { isPublicSupabaseConfigured } from "@/lib/supabase/config";
import { getPublicSupabaseClient } from "@/lib/supabase/public";
import { OPENING_HOURS_CACHE_TAG } from "./cache";

interface RawBusinessHourRow {
  weekday: number;
  open_time: string;
  close_time: string;
}

const WEEKDAY_META: ReadonlyArray<{
  weekday: number;
  day: string;
  shortDay: string;
  schemaDay: string;
}> = [
  { weekday: 1, day: "Monday", shortDay: "Mon", schemaDay: "Monday" },
  { weekday: 2, day: "Tuesday", shortDay: "Tue", schemaDay: "Tuesday" },
  { weekday: 3, day: "Wednesday", shortDay: "Wed", schemaDay: "Wednesday" },
  { weekday: 4, day: "Thursday", shortDay: "Thu", schemaDay: "Thursday" },
  { weekday: 5, day: "Friday", shortDay: "Fri", schemaDay: "Friday" },
  { weekday: 6, day: "Saturday", shortDay: "Sat", schemaDay: "Saturday" },
  { weekday: 7, day: "Sunday", shortDay: "Sun", schemaDay: "Sunday" },
];

export interface PublicOpeningHoursData {
  hours: OpeningHour[];
  timezone: string;
  timezoneLabel: string;
  summaryText: string;
  isLiveFromDb: boolean;
}

function normalizeHhMm(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const hour24 = Number(hStr);
  const minute = Number(mStr);
  const period = hour24 >= 12 ? "pm" : "am";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

/**
 * Formats normalized 7-day hours into a concise single-line footer summary.
 */
export function buildOpeningHoursSummary(
  hours: OpeningHour[],
  timezoneLabel: string = SITE_CONFIG.timezoneLabel
): string {
  const openRuns: Array<{ startShort: string; endShort: string; display: string }> = [];

  for (const item of hours) {
    if (item.closed || !item.opens || !item.closes) {
      continue;
    }
    const last = openRuns[openRuns.length - 1];
    // Extend run only when previous entry was directly adjacent in the 7-day order
    const prevIdx = hours.indexOf(item) - 1;
    const prevWasOpenAndSame =
      prevIdx >= 0 &&
      !hours[prevIdx].closed &&
      hours[prevIdx].display === item.display &&
      last;

    if (prevWasOpenAndSame) {
      last.endShort = item.shortDay;
    } else {
      openRuns.push({
        startShort: item.shortDay,
        endShort: item.shortDay,
        display: item.display,
      });
    }
  }

  if (openRuns.length === 0) {
    return `By appointment · ${timezoneLabel}`;
  }

  const segments = openRuns.map((run) => {
    const dayRange =
      run.startShort === run.endShort ? run.startShort : `${run.startShort}–${run.endShort}`;
    return `${dayRange} ${run.display}`;
  });

  return `${segments.join(" · ")} · ${timezoneLabel}`;
}

export function normalizeBusinessHoursRows(rows: RawBusinessHourRow[]): OpeningHour[] {
  const byWeekday = new Map<number, RawBusinessHourRow>();
  for (const row of rows) {
    byWeekday.set(Number(row.weekday), row);
  }

  return WEEKDAY_META.map((meta) => {
    const row = byWeekday.get(meta.weekday);
    const opens = normalizeHhMm(row?.open_time);
    const closes = normalizeHhMm(row?.close_time);

    if (!opens || !closes || closes <= opens) {
      return {
        day: meta.day,
        shortDay: meta.shortDay,
        schemaDay: meta.schemaDay,
        opens: null,
        closes: null,
        display: "Closed",
        closed: true,
      };
    }

    return {
      day: meta.day,
      shortDay: meta.shortDay,
      schemaDay: meta.schemaDay,
      opens,
      closes,
      display: `${formatTime12h(opens)} – ${formatTime12h(closes)}`,
      closed: false,
    };
  });
}

async function fetchPublicOpeningHoursOnce(): Promise<{
  hours: OpeningHour[];
  timezone: string;
}> {
  const supabase = getPublicSupabaseClient();
  if (!supabase) {
    throw new Error("supabase_unconfigured");
  }

  const [hoursRes, settingsRes] = await Promise.all([
    supabase
      .from("business_hours")
      .select("weekday, open_time, close_time")
      .order("weekday", { ascending: true }),
    supabase.from("site_settings").select("timezone").eq("id", 1).maybeSingle(),
  ]);

  if (hoursRes.error) {
    throw new Error(hoursRes.error.message || "hours_fetch_failed");
  }

  const rows = (hoursRes.data ?? []) as RawBusinessHourRow[];
  const tz =
    (settingsRes.data as { timezone?: string } | null)?.timezone?.trim() ||
    SITE_CONFIG.timezone;

  return {
    hours: normalizeBusinessHoursRows(rows),
    timezone: tz,
  };
}

const getCachedPublicOpeningHours = unstable_cache(
  async () => fetchPublicOpeningHoursOnce(),
  ["public-opening-hours-v1"],
  {
    revalidate: 60,
    tags: [OPENING_HOURS_CACHE_TAG],
  }
);

/**
 * Loads live opening hours managed in /admin/settings with a safe fallback to SITE_CONFIG defaults.
 */
export async function loadPublicOpeningHours(): Promise<PublicOpeningHoursData> {
  const fallbackHours = SITE_CONFIG.openingHours;
  const timezoneLabel = SITE_CONFIG.timezoneLabel;

  if (!isPublicSupabaseConfigured()) {
    return {
      hours: fallbackHours,
      timezone: SITE_CONFIG.timezone,
      timezoneLabel,
      summaryText: buildOpeningHoursSummary(fallbackHours, timezoneLabel),
      isLiveFromDb: false,
    };
  }

  try {
    const { hours, timezone } = await getCachedPublicOpeningHours();
    return {
      hours,
      timezone,
      timezoneLabel,
      summaryText: buildOpeningHoursSummary(hours, timezoneLabel),
      isLiveFromDb: true,
    };
  } catch {
    return {
      hours: fallbackHours,
      timezone: SITE_CONFIG.timezone,
      timezoneLabel,
      summaryText: buildOpeningHoursSummary(fallbackHours, timezoneLabel),
      isLiveFromDb: false,
    };
  }
}
