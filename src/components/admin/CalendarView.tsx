"use client";

import { useState } from "react";
import {
  formatDateStr,
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  getMelbourneHour,
} from "@/lib/melbourne-time";
import type { AdminBooking, BookingStatus } from "@/lib/admin/types";
import styles from "./CalendarView.module.css";

interface CalendarViewProps {
  bookings: AdminBooking[];
  onSelectBooking: (booking: AdminBooking) => void;
}

const START_HOUR = 8; // 8:00 AM
const END_HOUR = 20; // 8:00 PM
const TOTAL_HOURS = END_HOUR - START_HOUR;
const HOUR_HEIGHT = 60; // 60px per hour => 1px per minute

function getMinutesFromDayStart(isoUtc: string): number {
  const d = new Date(isoUtc);
  const hour = getMelbourneHour(isoUtc);
  const minParts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    minute: "2-digit",
  }).formatToParts(d);
  const minutes = Number(minParts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minutes;
}

function getCardThemeClass(status: BookingStatus) {
  switch (status) {
    case "confirmed":
      return styles.cardConfirmed;
    case "held":
      return styles.cardHeld;
    case "completed":
      return styles.cardCompleted;
    case "cancelled":
      return styles.cardCancelled;
    case "no_show":
      return styles.cardNoShow;
    default:
      return styles.cardConfirmed;
  }
}

export function CalendarView({ bookings, onSelectBooking }: CalendarViewProps) {
  const [subMode, setSubMode] = useState<"day" | "week">("day");
  const [currentDate, setCurrentDate] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  });

  const hoursList = Array.from({ length: TOTAL_HOURS }, (_, i) => START_HOUR + i);

  // Nav helpers
  const handlePrev = () => {
    const delta = subMode === "day" ? -1 : -7;
    setCurrentDate((d) => new Date(d.getTime() + delta * 86400000));
  };

  const handleNext = () => {
    const delta = subMode === "day" ? 1 : 7;
    setCurrentDate((d) => new Date(d.getTime() + delta * 86400000));
  };

  const handleToday = () => {
    const now = new Date();
    setCurrentDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
  };

  // Day string for filter: YYYY-MM-DD
  const curYear = currentDate.getUTCFullYear();
  const curMonth = currentDate.getUTCMonth() + 1;
  const curDay = currentDate.getUTCDate();
  const currentDateStr = formatDateStr(curYear, curMonth, curDay);

  // Compute 7 days of the week for week view (Monday to Sunday)
  const dayOfWeek = currentDate.getUTCDay(); // 0 is Sun, 1 is Mon
  const monOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const weekStart = new Date(currentDate.getTime() + monOffset * 86400000);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart.getTime() + i * 86400000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const dateNum = d.getUTCDate();
    const dateStr = formatDateStr(y, m, dateNum);
    const dayName = new Intl.DateTimeFormat("en-AU", { weekday: "short" }).format(d);
    return { date: d, dateStr, dayName, dayNum: dateNum };
  });

  // Filter bookings for current day in day view
  const dayBookings = bookings.filter((b) => {
    const bookingDateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Australia/Melbourne",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(b.start_at));
    return bookingDateParts === currentDateStr;
  });

  return (
    <div className={styles.calendarContainer}>
      {/* Toolbar */}
      <div className={styles.calendarToolbar}>
        <div className={styles.navGroup}>
          <button type="button" onClick={handlePrev} className={styles.navBtn} aria-label="Previous">
            &larr; Prev
          </button>
          <button type="button" onClick={handleToday} className={styles.navBtn}>
            Today
          </button>
          <button type="button" onClick={handleNext} className={styles.navBtn} aria-label="Next">
            Next &rarr;
          </button>
          <span className={styles.currentRangeText}>
            {subMode === "day"
              ? formatMelbourneDateFromIso(currentDate.toISOString())
              : `Week of ${weekDays[0].dayNum} ${new Intl.DateTimeFormat("en-AU", { month: "short" }).format(weekDays[0].date)} – ${weekDays[6].dayNum} ${new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric" }).format(weekDays[6].date)}`}
          </span>
        </div>

        <div className={styles.subModeGroup}>
          <button
            type="button"
            className={`${styles.subModeBtn} ${subMode === "day" ? styles.subModeBtnActive : ""}`}
            onClick={() => setSubMode("day")}
          >
            Day
          </button>
          <button
            type="button"
            className={`${styles.subModeBtn} ${subMode === "week" ? styles.subModeBtnActive : ""}`}
            onClick={() => setSubMode("week")}
          >
            Week
          </button>
        </div>
      </div>

      {/* Day View */}
      {subMode === "day" && (
        <div className={styles.dayViewWrapper}>
          <div className={styles.timeGrid}>
            <div className={styles.hoursCol}>
              {hoursList.map((h) => (
                <div key={h} className={styles.hourRowLabel}>
                  {h % 12 === 0 ? 12 : h % 12} {h < 12 ? "AM" : "PM"}
                </div>
              ))}
            </div>

            <div className={styles.daySlotsCol}>
              {hoursList.map((h) => (
                <div key={h} className={styles.hourRowGridLine} />
              ))}

              {dayBookings.map((b) => {
                const startMins = getMinutesFromDayStart(b.start_at);
                const endMins = getMinutesFromDayStart(b.end_at);
                const top = Math.max(0, startMins - START_HOUR * 60) * (HOUR_HEIGHT / 60);
                const durationMins = Math.max(20, endMins - startMins);
                const height = Math.max(38, durationMins * (HOUR_HEIGHT / 60));
                const themeClass = getCardThemeClass(b.status);

                const serviceNames =
                  b.items.length > 0
                    ? b.items.map((i) => i.service_name).join(", ")
                    : "Salon Service";

                return (
                  <div
                    key={b.id}
                    className={`${styles.eventCard} ${themeClass}`}
                    style={{ top: `${top}px`, height: `${height}px` }}
                    onClick={() => onSelectBooking(b)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectBooking(b);
                      }
                    }}
                  >
                    <div className={styles.eventTime}>
                      {formatMelbourneTime(b.start_at)} – {formatMelbourneTime(b.end_at)}
                      {b.admin_override && " (OVERRIDE)"}
                    </div>
                    <div className={styles.eventTitle}>
                      {b.guest_name || "Client"}
                    </div>
                    <div className={styles.eventSub}>{serviceNames}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Week View */}
      {subMode === "week" && (
        <div className={styles.weekBodyWrapper}>
          <div className={styles.weekHeaderRow}>
            <div className={styles.weekHeaderGutter} />
            {weekDays.map((wd) => {
              const isToday =
                wd.dateStr ===
                formatDateStr(
                  new Date().getFullYear(),
                  new Date().getMonth() + 1,
                  new Date().getDate()
                );
              return (
                <div key={wd.dateStr} className={styles.weekDayHeader}>
                  <div className={styles.weekDayName}>{wd.dayName}</div>
                  <div className={`${styles.weekDayNum} ${isToday ? styles.weekDayToday : ""}`}>
                    {wd.dayNum}
                  </div>
                </div>
              );
            })}
          </div>

          <div className={styles.timeGrid}>
            <div className={styles.hoursCol} style={{ width: "60px" }}>
              {hoursList.map((h) => (
                <div key={h} className={styles.hourRowLabel} style={{ fontSize: "0.625rem" }}>
                  {h % 12 === 0 ? 12 : h % 12} {h < 12 ? "A" : "P"}
                </div>
              ))}
            </div>

            <div className={styles.weekColumnsWrapper} style={{ flex: 1 }}>
              {weekDays.map((wd) => {
                const columnBookings = bookings.filter((b) => {
                  const bDate = new Intl.DateTimeFormat("en-CA", {
                    timeZone: "Australia/Melbourne",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                  }).format(new Date(b.start_at));
                  return bDate === wd.dateStr;
                });

                return (
                  <div key={wd.dateStr} className={styles.weekDayCol}>
                    {hoursList.map((h) => (
                      <div key={h} className={styles.hourRowGridLine} />
                    ))}

                    {columnBookings.map((b) => {
                      const startMins = getMinutesFromDayStart(b.start_at);
                      const endMins = getMinutesFromDayStart(b.end_at);
                      const top = Math.max(0, startMins - START_HOUR * 60) * (HOUR_HEIGHT / 60);
                      const durationMins = Math.max(20, endMins - startMins);
                      const height = Math.max(34, durationMins * (HOUR_HEIGHT / 60));
                      const themeClass = getCardThemeClass(b.status);

                      return (
                        <div
                          key={b.id}
                          className={`${styles.weekEventCard} ${themeClass}`}
                          style={{ top: `${top}px`, height: `${height}px` }}
                          onClick={() => onSelectBooking(b)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectBooking(b);
                            }
                          }}
                        >
                          <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {formatMelbourneTime(b.start_at)} {b.guest_name || "Client"}
                          </div>
                          <div style={{ opacity: 0.8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {b.items.map((i) => i.service_name).join(", ")}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
