"use client";

import { useEffect } from "react";
import {
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  formatPriceAud,
} from "@/lib/melbourne-time";
import type { AdminBooking } from "@/lib/admin/types";
import styles from "./BookingDetailDrawer.module.css";

interface BookingDetailDrawerProps {
  booking: AdminBooking | null;
  onClose: () => void;
  onEdit: (booking: AdminBooking) => void;
  onCancel: (booking: AdminBooking) => void;
  onDelete: (booking: AdminBooking) => void;
}

export function BookingDetailDrawer({
  booking,
  onClose,
  onEdit,
  onCancel,
  onDelete,
}: BookingDetailDrawerProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (booking) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [booking, onClose]);

  if (!booking) return null;

  const dateStr = formatMelbourneDateFromIso(booking.start_at);
  const startTime = formatMelbourneTime(booking.start_at);
  const endTime = formatMelbourneTime(booking.end_at);
  const durationMin = Math.round(
    (new Date(booking.end_at).getTime() - new Date(booking.start_at).getTime()) / 60000
  );

  const sc = booking.safety_check;

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <div>
            <h2 className={styles.headerTitle}>Booking {booking.reference}</h2>
            <div style={{ fontSize: "0.75rem", color: "#666666", marginTop: "2px" }}>
              Status: <strong style={{ textTransform: "uppercase" }}>{booking.status}</strong>
            </div>
          </div>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close drawer">
            &times;
          </button>
        </div>

        {/* Content */}
        <div className={styles.content}>
          {booking.admin_override && (
            <div className={styles.overrideBanner}>
              <strong>Note:</strong> This booking was scheduled with the Admin Availability Override active.
            </div>
          )}

          {/* Customer Details */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Customer Details</div>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Full Name</span>
                <span className={styles.infoValue}>{booking.guest_name || "Guest Customer"}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Phone</span>
                {booking.guest_mobile ? (
                  <a href={`tel:${booking.guest_mobile}`} className={styles.linkValue}>
                    {booking.guest_mobile}
                  </a>
                ) : (
                  <span className={styles.infoValue}>Not provided</span>
                )}
              </div>
              <div className={styles.infoItem} style={{ gridColumn: "1 / -1" }}>
                <span className={styles.infoLabel}>Email</span>
                {booking.guest_email ? (
                  <a href={`mailto:${booking.guest_email}`} className={styles.linkValue}>
                    {booking.guest_email}
                  </a>
                ) : (
                  <span className={styles.infoValue}>Not provided</span>
                )}
              </div>
            </div>
          </div>

          {/* Appointment Schedule */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Schedule</div>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Date</span>
                <span className={styles.infoValue}>{dateStr}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Time</span>
                <span className={styles.infoValue}>
                  {startTime} – {endTime} ({durationMin} min)
                </span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Total Price</span>
                <span className={styles.infoValue} style={{ fontSize: "1rem", color: "#B7418C" }}>
                  {formatPriceAud(booking.total_cents)}
                </span>
              </div>
            </div>
          </div>

          {/* Services Booked */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Services Booked</div>
            {booking.items.length === 0 ? (
              <div style={{ fontSize: "0.8125rem", color: "#888888" }}>No service items attached.</div>
            ) : (
              booking.items.map((it) => (
                <div key={it.id} className={styles.serviceItemCard}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>{it.service_name}</div>
                    {it.option_label && (
                      <div style={{ fontSize: "0.75rem", color: "#666666" }}>
                        Option: {it.option_label}
                      </div>
                    )}
                    <div style={{ fontSize: "0.75rem", color: "#888888" }}>
                      Duration: {it.block_minutes} min
                    </div>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>
                    {formatPriceAud(it.price_cents)}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Customer / Admin Notes */}
          {booking.notes && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>Customer & Booking Notes</div>
              <div style={{ fontSize: "0.875rem", background: "#FAF9F6", padding: "0.75rem", borderRadius: "6px", border: "1px solid #EAE6DF" }}>
                {booking.notes}
              </div>
            </div>
          )}

          {/* Safety Check Answers */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Safety Check Answers</div>
            {sc ? (
              <div className={styles.safetyCheckCard}>
                <div className={styles.safetyItem}>
                  <span className={styles.safetyQuestion}>Allergies:</span>
                  <span className={styles.safetyAnswer}>{sc.allergies || "None reported"}</span>
                </div>
                <div className={styles.safetyItem}>
                  <span className={styles.safetyQuestion}>Skin conditions or sensitivities:</span>
                  <span className={styles.safetyAnswer}>{sc.skin_conditions || "None reported"}</span>
                </div>
                <div className={styles.safetyItem}>
                  <span className={styles.safetyQuestion}>Pregnancy:</span>
                  <span className={styles.safetyAnswer}>{sc.pregnancy || "No"}</span>
                </div>
                <div className={styles.safetyItem}>
                  <span className={styles.safetyQuestion}>Recent treatments or procedures:</span>
                  <span className={styles.safetyAnswer}>{sc.recent_treatments || "None reported"}</span>
                </div>
                {sc.other_notes && (
                  <div className={styles.safetyItem}>
                    <span className={styles.safetyQuestion}>Other medical or safety notes:</span>
                    <span className={styles.safetyAnswer}>{sc.other_notes}</span>
                  </div>
                )}
                <div style={{ fontSize: "0.6875rem", color: "#666666", paddingTop: "0.25rem", borderTop: "1px dashed #E5D5B5" }}>
                  Accuracy Confirmed: {sc.confirmed_accurate ? "Yes" : "No"} &bull; Recorded:{" "}
                  {new Date(sc.created_at).toLocaleDateString("en-AU")}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: "0.8125rem", color: "#888888", fontStyle: "italic" }}>
                No safety check form submitted for this booking (walk-in or legacy booking).
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className={styles.footer}>
          <button type="button" onClick={() => onDelete(booking)} className={styles.deleteBtn}>
            Delete Permanently
          </button>

          <div className={styles.primaryActions}>
            {booking.status !== "cancelled" && (
              <button
                type="button"
                onClick={() => onCancel(booking)}
                className={styles.cancelBookingBtn}
              >
                Cancel Booking
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(booking)}
              className={styles.editBtn}
            >
              Edit Details
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
