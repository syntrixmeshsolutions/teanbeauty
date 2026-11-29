"use client";

import {
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  formatPriceAud,
} from "@/lib/melbourne-time";
import type { AdminBooking, BookingStatus } from "@/lib/admin/types";
import styles from "./ListView.module.css";

interface ListViewProps {
  bookings: AdminBooking[];
  onSelectBooking: (booking: AdminBooking) => void;
  onEditBooking: (booking: AdminBooking) => void;
  onDeleteBooking: (booking: AdminBooking) => void;
}

function getStatusBadgeClass(status: BookingStatus) {
  switch (status) {
    case "confirmed":
      return styles.badgeConfirmed;
    case "held":
      return styles.badgeHeld;
    case "completed":
      return styles.badgeCompleted;
    case "cancelled":
      return styles.badgeCancelled;
    case "no_show":
      return styles.badgeNoShow;
    default:
      return "";
  }
}

export function ListView({
  bookings,
  onSelectBooking,
  onEditBooking,
  onDeleteBooking,
}: ListViewProps) {
  if (bookings.length === 0) {
    return null;
  }

  return (
    <div className={styles.tableContainer}>
      <table className={styles.table}>
        <thead className={styles.thead}>
          <tr>
            <th className={styles.th}>Date & Time</th>
            <th className={styles.th}>Ref</th>
            <th className={styles.th}>Customer</th>
            <th className={styles.th}>Services</th>
            <th className={styles.th}>Total</th>
            <th className={styles.th}>Status</th>
            <th className={styles.th} style={{ textAlign: "right" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => {
            const dateStr = formatMelbourneDateFromIso(booking.start_at);
            const startTimeStr = formatMelbourneTime(booking.start_at);
            const endTimeStr = formatMelbourneTime(booking.end_at);
            const badgeClass = getStatusBadgeClass(booking.status);

            const servicesDisplay =
              booking.items.length > 0
                ? booking.items.map((i) => i.service_name).join(", ")
                : "No services listed";

            return (
              <tr key={booking.id} className={styles.tr}>
                <td className={styles.td}>
                  <div className={styles.timePrimary}>
                    {startTimeStr} – {endTimeStr}
                  </div>
                  <div className={styles.timeSecondary}>{dateStr}</div>
                </td>
                <td className={styles.td}>
                  <span className={styles.refCode}>{booking.reference}</span>
                  {booking.admin_override && (
                    <span className={styles.overrideTag} title="Overridden by Admin">
                      OVERRIDE
                    </span>
                  )}
                </td>
                <td className={styles.td}>
                  <div className={styles.customerName}>
                    {booking.guest_name || "Guest Client"}
                  </div>
                  <div className={styles.customerContact}>
                    {booking.guest_mobile && (
                      <a href={`tel:${booking.guest_mobile}`} onClick={(e) => e.stopPropagation()}>
                        {booking.guest_mobile}
                      </a>
                    )}
                    {booking.guest_email && (
                      <a href={`mailto:${booking.guest_email}`} onClick={(e) => e.stopPropagation()}>
                        {booking.guest_email}
                      </a>
                    )}
                  </div>
                </td>
                <td className={styles.td}>
                  <div className={styles.servicesList}>{servicesDisplay}</div>
                </td>
                <td className={styles.td}>
                  <span className={styles.price}>{formatPriceAud(booking.total_cents)}</span>
                </td>
                <td className={styles.td}>
                  <span className={`${styles.badge} ${badgeClass}`}>
                    {booking.status.replace("_", " ")}
                  </span>
                </td>
                <td className={styles.td} style={{ textAlign: "right" }}>
                  <div className={styles.actionsCell} style={{ justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                      onClick={() => onSelectBooking(booking)}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => onEditBooking(booking)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                      onClick={() => onDeleteBooking(booking)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
