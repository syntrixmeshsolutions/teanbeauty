export const DEFAULT_TIMEZONE = "Australia/Melbourne";

export interface CalendarDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function parseDateStr(dateStr: string): CalendarDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatDateStr(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseMonthStr(monthStr: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function formatMonthStr(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function getMonthStrFromDate(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function addMonths(monthStr: string, delta: number): string {
  const parts = parseMonthStr(monthStr);
  if (!parts) return monthStr;
  const totalMonths = parts.year * 12 + (parts.month - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return formatMonthStr(nextYear, nextMonth);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const parts = parseDateStr(dateStr);
  if (!parts) return dateStr;
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return formatDateStr(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

export function compareDateStr(a: string, b: string): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * ISO weekday: 1 = Monday ... 7 = Sunday.
 */
export function getIsoWeekday(year: number, month: number, day: number): number {
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

export function getMonthDates(monthStr: string): string[] {
  const parts = parseMonthStr(monthStr);
  if (!parts) return [];
  const count = getDaysInMonth(parts.year, parts.month);
  const dates: string[] = [];
  for (let day = 1; day <= count; day += 1) {
    dates.push(formatDateStr(parts.year, parts.month, day));
  }
  return dates;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Australia/Melbourne (or configured timezone).
 */
export function getTodayDateStr(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Convert a calendar YYYY-MM-DD into a safe midday Melbourne instant
 * (02:00 UTC = 12:00 AEST / 13:00 AEDT, guaranteed same calendar date in Melbourne).
 */
function calendarDateToMiddayInstant(dateStr: string): Date {
  const parts = parseDateStr(dateStr);
  if (!parts) return new Date(0);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 2, 0, 0));
}

export function formatMonthHeading(
  monthStr: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  const parts = parseMonthStr(monthStr);
  if (!parts) return monthStr;
  const instant = new Date(Date.UTC(parts.year, parts.month - 1, 15, 2, 0, 0));
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    month: "long",
    year: "numeric",
  }).format(instant);
}

export function formatLongMelbourneDate(
  dateStr: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  const instant = calendarDateToMiddayInstant(dateStr);
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(instant);
}

export function formatShortMelbourneDate(
  dateStr: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  const instant = calendarDateToMiddayInstant(dateStr);
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(instant);
}

export function formatMelbourneTime(
  isoUtc: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(isoUtc));
}

export function formatMelbourneDateFromIso(
  isoUtc: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(isoUtc));
}

export function formatMelbourneDateTime(
  isoUtc: string,
  timezone: string = DEFAULT_TIMEZONE
): string {
  const datePart = new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(isoUtc));
  const timePart = formatMelbourneTime(isoUtc, timezone);
  return `${datePart}, ${timePart}`;
}

export function getMelbourneHour(
  isoUtc: string,
  timezone: string = DEFAULT_TIMEZONE
): number {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: timezone,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(isoUtc));
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
  return Number(hourStr);
}

export function formatMinutesHuman(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) {
    return hours === 1 ? "1 hr" : `${hours} hrs`;
  }
  return `${hours} hr ${rem} min`;
}

export function formatDurationRange(minMinutes: number, maxMinutes: number): string {
  if (minMinutes === maxMinutes) {
    return formatMinutesHuman(minMinutes);
  }
  if (maxMinutes < 60) {
    return `${minMinutes}–${maxMinutes} min`;
  }
  return `${formatMinutesHuman(minMinutes)} – ${formatMinutesHuman(maxMinutes)}`;
}

export function formatAudPrice(priceCents: number | null): string {
  if (priceCents === null || Number.isNaN(priceCents)) {
    return "Price TBC";
  }
  const dollars = priceCents / 100;
  if (dollars % 1 === 0) {
    return `$${dollars.toFixed(0)}`;
  }
  return `$${dollars.toFixed(2)}`;
}

export const formatPriceAud = formatAudPrice;

export function formatIcsLocalStamp(isoUtc: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(isoUtc));

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return `${get("year")}${get("month")}${get("day")}T${get("hour")}${get("minute")}${get("second")}`;
}

export function buildGoogleCalendarUrl(params: {
  startAtIso: string;
  endAtIso: string;
  summary: string;
  description: string;
  location: string;
  timezone?: string;
}): string {
  const tz = params.timezone ?? DEFAULT_TIMEZONE;
  const startLocal = formatIcsLocalStamp(params.startAtIso, tz);
  const endLocal = formatIcsLocalStamp(params.endAtIso, tz);

  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: params.summary,
    dates: `${startLocal}/${endLocal}`,
    ctz: tz,
    details: params.description,
    location: params.location,
  });

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

function formatIcsUtcStamp(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function buildBookingIcs(params: {
  reference: string;
  startAtIso: string;
  endAtIso: string;
  summary: string;
  description: string;
  location: string;
  timezone?: string;
}): string {
  const tz = params.timezone ?? DEFAULT_TIMEZONE;
  const dtStamp = formatIcsUtcStamp(new Date());
  const dtStart = formatIcsLocalStamp(params.startAtIso, tz);
  const dtEnd = formatIcsLocalStamp(params.endAtIso, tz);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tea N Beauty//Melbourne Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:Australia/Melbourne",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+1100",
    "TZOFFSETTO:+1000",
    "TZNAME:AEST",
    "DTSTART:19700405T030000",
    "RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:+1000",
    "TZOFFSETTO:+1100",
    "TZNAME:AEDT",
    "DTSTART:19701004T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(params.reference)}@teanbeauty.com.au`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=${tz}:${dtStart}`,
    `DTEND;TZID=${tz}:${dtEnd}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `LOCATION:${escapeIcsText(params.location)}`,
    "STATUS:CONFIRMED",
    "SEQUENCE:0",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Reminder: ${params.summary}`)}`,
    "TRIGGER:-PT60M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.join("\r\n")}\r\n`;
}

