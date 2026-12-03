"use client";

import type { AdminBooking } from "@/lib/admin/types";
import styles from "./BookingModals.module.css";

interface DeleteBookingDialogProps {
  open: boolean;
  booking: AdminBooking | null;
  onClose: () => void;
  onConfirmDelete: (booking: AdminBooking) => void;
}

export function DeleteBookingDialog({
  open,
  booking,
  onClose,
  onConfirmDelete,
}: DeleteBookingDialogProps) {
  if (!open || !booking) return null;

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modal} style={{ maxWidth: "480px" }} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Delete Booking</h2>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
            &times;
          </button>
        </div>

        <div className={styles.modalBody}>
          <p style={{ fontSize: "0.875rem", color: "#333333", lineHeight: 1.5 }}>
            Are you sure you want to permanently delete booking <strong>{booking.reference}</strong> for{" "}
            <strong>{booking.guest_name || "Customer"}</strong>?
          </p>
          <p style={{ fontSize: "0.8125rem", color: "#991B1B", lineHeight: 1.4 }}>
            This action cannot be undone. All associated service items and safety check records will be permanently removed.
          </p>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" onClick={onClose} className={styles.cancelBtn}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirmDelete(booking)}
            className={styles.submitBtn}
            style={{ backgroundColor: "#DC2626" }}
          >
            Permanently Delete
          </button>
        </div>
      </div>
    </div>
  );
}
