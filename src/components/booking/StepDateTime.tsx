"use client";

import {
  addMonths,
  compareDateStr,
  formatDateStr,
  formatLongMelbourneDate,
  formatMelbourneTime,
  formatMonthHeading,
  formatShortMelbourneDate,
  getDaysInMonth,
  getIsoWeekday,
  getMelbourneHour,
  getMonthStrFromDate,
  parseMonthStr,
} from "@/lib/melbourne-time";
import styles from "./BookingFlow.module.css";

interface StepDateTimeProps {
  timezone: string;
  today: string;
  maxDate: string;
  visibleMonth: string;
  availableDates: string[];
  loadingDates: boolean;
  datesError: string | null;
  selectedDate: string | null;
  slots: string[];
  nextAvailableDate: string | null;
  loadingSlots: boolean;
  slotsError: string | null;
  holdingSlotIso: string | null;
  heldSlotIso: string | null;
  onChangeMonth: (nextMonth: string) => void;
  onRetryDates: () => void;
  onSelectDate: (dateStr: string) => void;
  onRetrySlots: () => void;
  onSelectSlot: (slotIso: string) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function StepDateTime({
  timezone,
  today,
  maxDate,
  visibleMonth,
  availableDates,
  loadingDates,
  datesError,
  selectedDate,
  slots,
  nextAvailableDate,
  loadingSlots,
  slotsError,
  holdingSlotIso,
  heldSlotIso,
  onChangeMonth,
  onRetryDates,
  onSelectDate,
  onRetrySlots,
  onSelectSlot,
}: StepDateTimeProps) {
  const monthParts = parseMonthStr(visibleMonth) ?? { year: 2026, month: 1 };
  const daysInMonth = getDaysInMonth(monthParts.year, monthParts.month);
  const firstIsoWeekday = getIsoWeekday(monthParts.year, monthParts.month, 1);
  const leadingSpacers = firstIsoWeekday - 1;

  const minMonth = getMonthStrFromDate(today);
  const maxMonth = getMonthStrFromDate(maxDate);
  const canGoPrev = visibleMonth > minMonth;
  const canGoNext = visibleMonth < maxMonth;

  const availableSet = new Set(availableDates);

  const groupedSlots = (() => {
    if (slots.length <= 6) {
      return [{ label: "Available times", items: slots }];
    }
    const morning: string[] = [];
    const afternoon: string[] = [];
    const evening: string[] = [];

    for (const slot of slots) {
      const hour = getMelbourneHour(slot, timezone);
      if (hour < 12) morning.push(slot);
      else if (hour < 17) afternoon.push(slot);
      else evening.push(slot);
    }

    return [
      { label: "Morning", items: morning },
      { label: "Afternoon", items: afternoon },
      { label: "Evening", items: evening },
    ].filter((g) => g.items.length > 0);
  })();

  const handleJumpToNextDate = (targetDate: string) => {
    const targetMonth = getMonthStrFromDate(targetDate);
    if (targetMonth !== visibleMonth) {
      onChangeMonth(targetMonth);
    }
    onSelectDate(targetDate);
  };

  return (
    <div className={styles.mainCol}>
      <div className={styles.calendarBox} aria-busy={loadingDates}>
        <div className={styles.calendarHeader}>
          <h3 className={styles.monthTitle}>
            {formatMonthHeading(visibleMonth, timezone)}
          </h3>
          <div className={styles.monthNav}>
            <button
              type="button"
              className={styles.monthBtn}
              disabled={!canGoPrev || loadingDates}
              onClick={() => onChangeMonth(addMonths(visibleMonth, -1))}
              aria-label="Previous month"
            >
              Prev
            </button>
            <button
              type="button"
              className={styles.monthBtn}
              disabled={!canGoNext || loadingDates}
              onClick={() => onChangeMonth(addMonths(visibleMonth, 1))}
              aria-label="Next month"
            >
              Next
            </button>
          </div>
        </div>

        {datesError ? (
          <div className={`${styles.alertBanner} ${styles.alertError}`} role="alert">
            <span>{datesError}</span>
            <button
              type="button"
              className="btn btn-outline-charcoal"
              onClick={onRetryDates}
            >
              Try again
            </button>
          </div>
        ) : null}

        <div className={styles.weekdayRow} aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <span key={day} className={styles.weekdayCell}>
              {day}
            </span>
          ))}
        </div>

        <div className={styles.dayGrid} role="grid" aria-label="Choose a date">
          {Array.from({ length: leadingSpacers }).map((_, idx) => (
            <span key={`empty-${idx}`} className={styles.daySpacer} aria-hidden="true" />
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const dateStr = formatDateStr(monthParts.year, monthParts.month, day);
            const inWindow =
              compareDateStr(dateStr, today) >= 0 &&
              compareDateStr(dateStr, maxDate) <= 0;
            const isAvailable = inWindow && !loadingDates && availableSet.has(dateStr);
            const isSelected = selectedDate === dateStr;

            return (
              <button
                key={dateStr}
                type="button"
                disabled={!isAvailable}
                aria-disabled={!isAvailable}
                aria-pressed={isSelected}
                aria-label={`${formatLongMelbourneDate(dateStr, timezone)}${
                  isAvailable ? ", available" : ", unavailable"
                }`}
                className={`${styles.dayCell} ${
                  isSelected
                    ? styles.dayCellSelected
                    : !isAvailable
                      ? styles.dayCellDisabled
                      : ""
                }`}
                onClick={() => onSelectDate(dateStr)}
              >
                {day}
              </button>
            );
          })}
        </div>

        <p className={styles.calendarFootnote}>
          {loadingDates
            ? "Checking available days..."
            : availableDates.length === 0
              ? "No available dates left in this month. Try the next month."
              : "Greyed-out dates are closed or fully booked. All dates and times are in Melbourne time."}
        </p>
      </div>

      {selectedDate ? (
        <div className={styles.slotsBox} aria-busy={loadingSlots}>
          <div className={styles.slotsHeadingRow}>
            <h3 className={styles.slotsHeading}>
              {formatLongMelbourneDate(selectedDate, timezone)}
            </h3>
            <span className={styles.tzTag}>Melbourne time</span>
          </div>

          {loadingSlots ? (
            <p role="status">Loading available times...</p>
          ) : slotsError ? (
            <div className={`${styles.alertBanner} ${styles.alertError}`} role="alert">
              <span>{slotsError}</span>
              <button
                type="button"
                className="btn btn-outline-charcoal"
                onClick={onRetrySlots}
              >
                Retry
              </button>
            </div>
          ) : slots.length === 0 ? (
            <div className={styles.emptySlotsCard} role="status">
              <p>
                There are no free appointment times on{" "}
                {formatShortMelbourneDate(selectedDate, timezone)} for the
                selected treatments.
              </p>
              {nextAvailableDate ? (
                <div>
                  <button
                    type="button"
                    className="btn btn-outline-charcoal"
                    onClick={() => handleJumpToNextDate(nextAvailableDate)}
                  >
                    Go to next available day (
                    {formatShortMelbourneDate(nextAvailableDate, timezone)})
                  </button>
                </div>
              ) : (
                <p>Please try another month or contact the salon directly.</p>
              )}
            </div>
          ) : (
            groupedSlots.map((group) => (
              <div key={group.label} className={styles.slotGroup}>
                <h4 className={styles.slotGroupLabel}>{group.label}</h4>
                <div className={styles.slotGrid}>
                  {group.items.map((slotIso) => {
                    const isHolding = holdingSlotIso === slotIso;
                    const isHeld = heldSlotIso === slotIso;
                    const disabled = holdingSlotIso !== null;

                    return (
                      <button
                        key={slotIso}
                        type="button"
                        disabled={disabled}
                        aria-pressed={isHeld}
                        className={`${styles.slotBtn} ${
                          isHeld ? styles.slotBtnSelected : ""
                        }`}
                        onClick={() => onSelectSlot(slotIso)}
                      >
                        {isHolding
                          ? "Holding..."
                          : formatMelbourneTime(slotIso, timezone)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <p className={styles.calendarFootnote}>
          Choose an available date above to see open times in Melbourne time.
        </p>
      )}
    </div>
  );
}

