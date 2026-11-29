"use client";

import { useEffect, useState } from "react";
import {
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  getTodayDateStr,
  addDaysToDateStr,
} from "@/lib/melbourne-time";
import { SITE_CONFIG } from "@/config/site";
import styles from "./AccountView.module.css";

interface RescheduleModalProps {
  booking: {
    id: string;
    reference: string;
    startAt: string;
    timezone: string;
  };
  cancellationCutoffHours: number;
  onClose: () => void;
  onSuccess: () => void;
}

export function RescheduleModal({
  booking,
  cancellationCutoffHours,
  onClose,
  onSuccess,
}: RescheduleModalProps) {
  const [selectedDate, setSelectedDate] = useState(() => {
    return getTodayDateStr(booking.timezone);
  });
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const startMs = Date.parse(booking.startAt);
  const msUntilAppointment = startMs - nowMs;
  const cutoffMs = cancellationCutoffHours * 60 * 60 * 1000;
  const isInsideCutoff = msUntilAppointment < cutoffMs;

  const minDate = getTodayDateStr(booking.timezone);
  const maxDate = addDaysToDateStr(minDate, 60);

  useEffect(() => {
    if (isInsideCutoff) return;

    let active = true;
    const fetchSlots = async () => {
      setLoadingSlots(true);
      setErrorMessage(null);
      setSelectedSlot(null);
      try {
        const res = await fetch(
          `/api/account/bookings/${booking.id}/slots?date=${selectedDate}`
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMessage(data.error || "Could not load times for this date.");
          setSlots([]);
        } else {
          setSlots(data.slots || []);
        }
      } catch {
        if (!active) return;
        setErrorMessage("Network error loading available times.");
        setSlots([]);
      } finally {
        if (active) setLoadingSlots(false);
      }
    };

    void fetchSlots();
    return () => {
      active = false;
    };
  }, [selectedDate, booking.id, isInsideCutoff]);

  const handleConfirmReschedule = async () => {
    if (!selectedSlot) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);
      const res = await fetch(`/api/account/bookings/${booking.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newStartAt: selectedSlot }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Could not reschedule appointment. Please try again.");
        setSubmitting(false);
        return;
      }
      onSuccess();
    } catch {
      setErrorMessage("Network error. Please check your connection and try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <div className={styles.modalContent}>
        <h2 className={styles.modalTitle}>Change appointment time</h2>

        {isInsideCutoff ? (
          <>
            <div className={styles.modalAlert}>
              <strong>Notice:</strong> Online rescheduling is only available up to{" "}
              <strong>{cancellationCutoffHours} hours</strong> before your appointment.
              Because your visit is scheduled within this window, please contact the
              salon directly to reschedule.
            </div>
            <p className={styles.modalSubcopy}>
              Call us on{" "}
              <a href={SITE_CONFIG.contact.phoneHref} style={{ fontWeight: 600 }}>
                {SITE_CONFIG.contact.phoneDisplay}
              </a>{" "}
              quoting reference <strong>{booking.reference}</strong>.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.modalSubcopy}>
              Current time:{" "}
              <strong>
                {formatMelbourneDateFromIso(booking.startAt, booking.timezone)} at{" "}
                {formatMelbourneTime(booking.startAt, booking.timezone)}
              </strong>
            </p>

            <div style={{ marginBottom: "1.25rem" }}>
              <label
                htmlFor="reschedule-date"
                style={{
                  display: "block",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  marginBottom: "0.4rem",
                  color: "var(--color-charcoal)",
                }}
              >
                Choose new date (Melbourne time)
              </label>
              <input
                id="reschedule-date"
                type="date"
                min={minDate}
                max={maxDate}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                style={{
                  width: "100%",
                  padding: "0.65rem 0.85rem",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border-on-cream)",
                  backgroundColor: "var(--color-cream-light)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "0.95rem",
                  color: "var(--color-charcoal)",
                }}
              />
            </div>

            <div>
              <span
                style={{
                  display: "block",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  marginBottom: "0.4rem",
                  color: "var(--color-charcoal)",
                }}
              >
                Available times
              </span>

              {loadingSlots ? (
                <div style={{ padding: "1.5rem", textAlign: "center", fontSize: "0.875rem", opacity: 0.8 }}>
                  Checking available times...
                </div>
              ) : slots.length === 0 ? (
                <div style={{ padding: "1.25rem", textAlign: "center", fontSize: "0.875rem", opacity: 0.8 }}>
                  No open appointments on this day. Please choose another date above.
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(85px, 1fr))",
                    gap: "0.5rem",
                    maxHeight: "180px",
                    overflowY: "auto",
                    padding: "0.25rem",
                    marginBottom: "1.25rem",
                  }}
                >
                  {slots.map((slotIso) => {
                    const isSelected = selectedSlot === slotIso;
                    const timeLabel = formatMelbourneTime(slotIso, booking.timezone);
                    return (
                      <button
                        key={slotIso}
                        type="button"
                        onClick={() => setSelectedSlot(slotIso)}
                        style={{
                          padding: "0.5rem 0.65rem",
                          borderRadius: "var(--radius-sm)",
                          border: isSelected
                            ? "2px solid var(--color-pink-deep)"
                            : "1px solid var(--border-on-cream)",
                          backgroundColor: isSelected
                            ? "var(--color-pink-deep)"
                            : "var(--color-cream-light)",
                          color: isSelected ? "var(--color-cream)" : "var(--color-charcoal)",
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          cursor: "pointer",
                        }}
                      >
                        {timeLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {errorMessage ? (
              <div
                className={styles.modalAlert}
                style={{ backgroundColor: "#fee2e2", borderColor: "#ef4444", color: "#991b1b" }}
              >
                {errorMessage}
              </div>
            ) : null}

            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn-outline-charcoal"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmReschedule}
                disabled={!selectedSlot || submitting}
              >
                {submitting ? "Rescheduling..." : "Confirm new time"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
