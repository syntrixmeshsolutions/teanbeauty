"use client";

import { useState } from "react";
import { formatMelbourneDateFromIso, formatMelbourneTime } from "@/lib/melbourne-time";
import { SITE_CONFIG } from "@/config/site";
import styles from "./AccountView.module.css";

interface CancelModalProps {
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

export function CancelModal({
  booking,
  cancellationCutoffHours,
  onClose,
  onSuccess,
}: CancelModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const startMs = Date.parse(booking.startAt);
  const msUntilAppointment = startMs - nowMs;
  const cutoffMs = cancellationCutoffHours * 60 * 60 * 1000;
  const isInsideCutoff = msUntilAppointment < cutoffMs;

  const dateStr = formatMelbourneDateFromIso(booking.startAt, booking.timezone);
  const timeStr = formatMelbourneTime(booking.startAt, booking.timezone);

  const handleConfirmCancel = async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await fetch(`/api/account/bookings/${booking.id}/cancel`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Could not cancel booking. Please try again.");
        setLoading(false);
        return;
      }
      onSuccess();
    } catch {
      setErrorMessage("Network error. Please check your connection and try again.");
      setLoading(false);
    }
  };

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <div className={styles.modalContent}>
        <h2 className={styles.modalTitle}>Cancel appointment</h2>

        {isInsideCutoff ? (
          <>
            <div className={styles.modalAlert}>
              <strong>Notice:</strong> Online cancellations can only be made at least{" "}
              <strong>{cancellationCutoffHours} hours</strong> before your appointment.
              Because your visit is scheduled within this window, please contact the
              salon directly to discuss your booking.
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
              Are you sure you want to cancel your appointment on{" "}
              <strong>{dateStr}</strong> at <strong>{timeStr}</strong>?
            </p>
            <p style={{ fontSize: "0.875rem", color: "var(--color-charcoal)", opacity: 0.85, marginBottom: "1.5rem" }}>
              Your reserved time slot will be released immediately so another guest can book.
            </p>

            {errorMessage ? (
              <div className={styles.modalAlert} style={{ backgroundColor: "#fee2e2", borderColor: "#ef4444", color: "#991b1b" }}>
                {errorMessage}
              </div>
            ) : null}

            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn-outline-charcoal"
                onClick={onClose}
                disabled={loading}
              >
                Keep appointment
              </button>
              <button
                type="button"
                className={styles.btnDanger}
                onClick={handleConfirmCancel}
                disabled={loading}
              >
                {loading ? "Cancelling..." : "Yes, cancel appointment"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
