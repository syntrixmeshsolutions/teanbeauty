import {
  addDaysToDateStr,
  compareDateStr,
  DEFAULT_TIMEZONE,
  getIsoWeekday,
  getTodayDateStr,
  parseDateStr,
} from "@/lib/melbourne-time";
import type { SiteSettingsRow } from "./types";

export interface BusinessHoursRow {
  weekday: number;
  open_time: string;
  close_time: string;
}

export interface TimeOffIntervalRow {
  start_at: string;
  end_at: string;
}

export interface BookingIntervalRow {
  start_at: string;
  blocked_until: string;
  status: string;
  hold_expires_at: string | null;
}

interface TimeRangeMs {
  startMs: number;
  endMs: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timezone, fmt);
  }
  return fmt;
}

/**
 * Converts a local wall-clock date (YYYY-MM-DD) and time (HH:MM or HH:MM:SS)
 * in the target IANA timezone into exact UTC milliseconds, handling DST transitions.
 */
export function wallClockToUtcMs(
  dateStr: string,
  timeStr: string,
  timezone: string = DEFAULT_TIMEZONE
): number {
  const dateParts = parseDateStr(dateStr);
  if (!dateParts) return NaN;

  const [hhStr = "0", mmStr = "0", ssStr = "0"] = timeStr.split(":");
  const hour = Number(hhStr);
  const minute = Number(mmStr);
  const second = Number(ssStr);

  const targetAsUtc = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    hour,
    minute,
    second
  );

  const fmt = getPartsFormatter(timezone);

  const getOffsetAt = (utcMs: number): number => {
    const parts = fmt.formatToParts(new Date(utcMs));
    const getNum = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === type)?.value ?? "0");
    const y = getNum("year");
    const m = getNum("month");
    const d = getNum("day");
    const h = getNum("hour") % 24;
    const min = getNum("minute");
    const s = getNum("second");
    return Date.UTC(y, m - 1, d, h, min, s) - utcMs;
  };

  const offset1 = getOffsetAt(targetAsUtc);
  let candidate = targetAsUtc - offset1;
  const offset2 = getOffsetAt(candidate);
  if (offset2 !== offset1) {
    candidate = targetAsUtc - offset2;
  }

  return candidate;
}

export function buildAvailabilityContext(params: {
  settings: SiteSettingsRow;
  businessHours: BusinessHoursRow[];
  timeOff: TimeOffIntervalRow[];
  bookings: BookingIntervalRow[];
  nowMs?: number;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const timezone = params.settings.timezone || DEFAULT_TIMEZONE;
  const today = getTodayDateStr(timezone, new Date(nowMs));
  const maxDate = addDaysToDateStr(today, params.settings.max_advance_days);

  const hoursByWeekday = new Map<number, { openTime: string; closeTime: string }>();
  for (const row of params.businessHours) {
    if (row.open_time && row.close_time) {
      hoursByWeekday.set(row.weekday, {
        openTime: row.open_time,
        closeTime: row.close_time,
      });
    }
  }

  const timeOffRanges: TimeRangeMs[] = params.timeOff
    .map((t) => ({
      startMs: Date.parse(t.start_at),
      endMs: Date.parse(t.end_at),
    }))
    .filter((r) => !Number.isNaN(r.startMs) && !Number.isNaN(r.endMs) && r.endMs > r.startMs);

  const blockedBookingRanges: TimeRangeMs[] = params.bookings
    .filter(
      (b) =>
        b.status === "confirmed" ||
        (b.status === "held" && b.hold_expires_at !== null && Date.parse(b.hold_expires_at) > nowMs)
    )
    .map((b) => ({
      startMs: Date.parse(b.start_at),
      endMs: Date.parse(b.blocked_until),
    }))
    .filter((r) => !Number.isNaN(r.startMs) && !Number.isNaN(r.endMs) && r.endMs > r.startMs);

  return {
    settings: params.settings,
    timezone,
    today,
    maxDate,
    nowMs,
    minNoticeMs: nowMs + params.settings.min_notice_minutes * 60_000,
    hoursByWeekday,
    timeOffRanges,
    blockedBookingRanges,
  };
}

export type AvailabilityContext = ReturnType<typeof buildAvailabilityContext>;

export function computeAvailableSlotsForDate(
  ctx: AvailabilityContext,
  dateStr: string,
  blockMinutes: number
): string[] {
  if (
    compareDateStr(dateStr, ctx.today) < 0 ||
    compareDateStr(dateStr, ctx.maxDate) > 0
  ) {
    return [];
  }

  const parts = parseDateStr(dateStr);
  if (!parts) return [];

  const weekday = getIsoWeekday(parts.year, parts.month, parts.day);
  const hours = ctx.hoursByWeekday.get(weekday);
  if (!hours) return [];

  const openMs = wallClockToUtcMs(dateStr, hours.openTime, ctx.timezone);
  const closeMs = wallClockToUtcMs(dateStr, hours.closeTime, ctx.timezone);

  if (Number.isNaN(openMs) || Number.isNaN(closeMs) || closeMs <= openMs) {
    return [];
  }

  const blockMs = Math.max(1, blockMinutes) * 60_000;
  const bufferMs = Math.max(0, ctx.settings.buffer_minutes) * 60_000;
  const intervalMs = Math.max(1, ctx.settings.slot_interval_minutes) * 60_000;
  const lastStartMs = closeMs - blockMs;

  if (lastStartMs < openMs) {
    return [];
  }

  const slots: string[] = [];

  for (let slotMs = openMs; slotMs <= lastStartMs; slotMs += intervalMs) {
    if (slotMs < ctx.minNoticeMs) {
      continue;
    }

    const slotEndMs = slotMs + blockMs;
    let blockedByTimeOff = false;
    for (const t of ctx.timeOffRanges) {
      if (t.startMs < slotEndMs && slotMs < t.endMs) {
        blockedByTimeOff = true;
        break;
      }
    }
    if (blockedByTimeOff) continue;

    const slotBlockedEndMs = slotEndMs + bufferMs;
    let blockedByBooking = false;
    for (const b of ctx.blockedBookingRanges) {
      if (b.startMs < slotBlockedEndMs && slotMs < b.endMs) {
        blockedByBooking = true;
        break;
      }
    }
    if (blockedByBooking) continue;

    slots.push(new Date(slotMs).toISOString());
  }

  return slots;
}

export function hasAnyAvailableSlotForDate(
  ctx: AvailabilityContext,
  dateStr: string,
  blockMinutes: number
): boolean {
  if (
    compareDateStr(dateStr, ctx.today) < 0 ||
    compareDateStr(dateStr, ctx.maxDate) > 0
  ) {
    return false;
  }

  const parts = parseDateStr(dateStr);
  if (!parts) return false;

  const weekday = getIsoWeekday(parts.year, parts.month, parts.day);
  const hours = ctx.hoursByWeekday.get(weekday);
  if (!hours) return false;

  const openMs = wallClockToUtcMs(dateStr, hours.openTime, ctx.timezone);
  const closeMs = wallClockToUtcMs(dateStr, hours.closeTime, ctx.timezone);

  if (Number.isNaN(openMs) || Number.isNaN(closeMs) || closeMs <= openMs) {
    return false;
  }

  const blockMs = Math.max(1, blockMinutes) * 60_000;
  const bufferMs = Math.max(0, ctx.settings.buffer_minutes) * 60_000;
  const intervalMs = Math.max(1, ctx.settings.slot_interval_minutes) * 60_000;
  const lastStartMs = closeMs - blockMs;

  if (lastStartMs < openMs) {
    return false;
  }

  for (let slotMs = openMs; slotMs <= lastStartMs; slotMs += intervalMs) {
    if (slotMs < ctx.minNoticeMs) {
      continue;
    }

    const slotEndMs = slotMs + blockMs;
    let blocked = false;
    for (const t of ctx.timeOffRanges) {
      if (t.startMs < slotEndMs && slotMs < t.endMs) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const slotBlockedEndMs = slotEndMs + bufferMs;
    for (const b of ctx.blockedBookingRanges) {
      if (b.startMs < slotBlockedEndMs && slotMs < b.endMs) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      return true;
    }
  }

  return false;
}

export function findNextAvailableDateFast(
  ctx: AvailabilityContext,
  afterDateStr: string,
  blockMinutes: number
): string | null {
  let cursor = addDaysToDateStr(afterDateStr, 1);
  while (compareDateStr(cursor, ctx.maxDate) <= 0) {
    if (hasAnyAvailableSlotForDate(ctx, cursor, blockMinutes)) {
      return cursor;
    }
    cursor = addDaysToDateStr(cursor, 1);
  }
  return null;
}
