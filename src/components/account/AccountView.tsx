"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddToCalendarButton } from "@/components/booking/AddToCalendarButton";
import { SITE_CONFIG } from "@/config/site";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  formatAudPrice,
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  formatMinutesHuman,
} from "@/lib/melbourne-time";
import { CancelModal } from "./CancelModal";
import { RescheduleModal } from "./RescheduleModal";
import styles from "./AccountView.module.css";

export interface AccountBookingItem {
  id: string;
  serviceId: string;
  serviceName: string;
  optionLabel: string | null;
  priceCents: number | null;
  blockMinutes: number;
}

export interface AccountBooking {
  id: string;
  reference: string;
  status: "held" | "confirmed" | "completed" | "cancelled" | "expired" | "no_show";
  startAt: string;
  endAt: string;
  totalCents: number | null;
  guestName: string;
  guestEmail: string;
  createdAt: string;
  items: AccountBookingItem[];
}

interface AccountViewProps {
  user: {
    id: string;
    email: string;
    name: string;
  };
  initialBookings: AccountBooking[];
  cancellationCutoffHours: number;
  timezone: string;
}

export function AccountView({
  user,
  initialBookings,
  cancellationCutoffHours,
  timezone,
}: AccountViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"upcoming" | "past">("upcoming");
  const [cancellingBooking, setCancellingBooking] = useState<AccountBooking | null>(
    null
  );
  const [reschedulingBooking, setReschedulingBooking] = useState<AccountBooking | null>(
    null
  );
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const upcomingBookings = initialBookings.filter((b) => {
    const isFuture = Date.parse(b.startAt) >= nowMs;
    return isFuture && b.status === "confirmed";
  });

  const pastBookings = initialBookings.filter((b) => {
    const isPast = Date.parse(b.startAt) < nowMs;
    return isPast || b.status === "completed" || b.status === "cancelled";
  });

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/");
      router.refresh();
    }
  };

  const handleActionSuccess = (message: string) => {
    setCancellingBooking(null);
    setReschedulingBooking(null);
    setActionNotice(message);
    router.refresh();
  };

  const renderBookingCard = (booking: AccountBooking, isUpcoming: boolean) => {
    const dateStr = formatMelbourneDateFromIso(booking.startAt, timezone);
    const startStr = formatMelbourneTime(booking.startAt, timezone);
    const endStr = formatMelbourneTime(booking.endAt, timezone);

    const summaryTitle = `Tea N Beauty — ${booking.items
      .map((i) => (i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName))
      .join(", ")}`;

    const calendarDescription = [
      `Booking reference: ${booking.reference}`,
      `Treatments: ${booking.items
        .map((i) => (i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName))
        .join(", ")}`,
      `Salon phone: ${SITE_CONFIG.contact.phoneDisplay}`,
    ].join("\n");

    const statusClass =
      booking.status === "confirmed"
        ? styles.statusConfirmed
        : booking.status === "completed"
          ? styles.statusCompleted
          : styles.statusCancelled;

    return (
      <article key={booking.id} className={styles.bookingCard}>
        <div className={styles.cardHeader}>
          <div>
            <span className={styles.refBadge}>REF: {booking.reference}</span>
            <div className={styles.dateTimeRow}>
              {dateStr}
            </div>
            <div style={{ fontSize: "0.95rem", color: "var(--color-charcoal)", opacity: 0.85, marginTop: "0.2rem" }}>
              {startStr} – {endStr} (Melbourne time)
            </div>
          </div>
          <span className={`${styles.statusPill} ${statusClass}`}>
            {booking.status}
          </span>
        </div>

        <ul className={styles.serviceList}>
          {booking.items.map((item) => (
            <li key={item.id} className={styles.serviceItem}>
              <div>
                <span className={styles.serviceName}>{item.serviceName}</span>
                {item.optionLabel ? (
                  <span className={styles.serviceOption}> &middot; {item.optionLabel}</span>
                ) : null}
                <span style={{ fontSize: "0.85rem", opacity: 0.75 }}>
                  {" "}
                  ({formatMinutesHuman(item.blockMinutes)})
                </span>
              </div>
              <strong>{formatAudPrice(item.priceCents)}</strong>
            </li>
          ))}
        </ul>

        <div className={styles.cardFooter}>
          <div className={styles.totalAmount}>
            Total: {formatAudPrice(booking.totalCents)}
          </div>

          <div className={styles.cardActions}>
            {isUpcoming ? (
              <>
                <button
                  type="button"
                  className="btn btn-outline-charcoal"
                  onClick={() => setReschedulingBooking(booking)}
                >
                  Change time
                </button>
                <button
                  type="button"
                  className="btn btn-outline-charcoal"
                  style={{ color: "#991b1b", borderColor: "#fca5a5" }}
                  onClick={() => setCancellingBooking(booking)}
                >
                  Cancel
                </button>
                <AddToCalendarButton
                  reference={booking.reference}
                  startAtIso={booking.startAt}
                  endAtIso={booking.endAt}
                  summary={summaryTitle}
                  description={calendarDescription}
                  location={SITE_CONFIG.contact.fullAddress}
                  timezone={timezone}
                />
              </>
            ) : (
              <Link href="/book" className="btn btn-outline-charcoal">
                Book again
              </Link>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className={styles.section} aria-labelledby="account-heading">
      <div className="container">
        <header className={styles.topBar}>
          <div>
            <span className={styles.welcomeEyebrow}>Client Area</span>
            <h1 id="account-heading" className={styles.welcomeHeading}>
              Welcome back, {user.name}
            </h1>
            <p className={styles.welcomeEmail}>{user.email}</p>
          </div>

          <div className={styles.topActions}>
            <Link href="/book" className="btn btn-primary">
              Book appointment
            </Link>
            <button
              type="button"
              className="btn btn-outline-charcoal"
              onClick={handleSignOut}
            >
              Sign out
            </button>
          </div>
        </header>

        {actionNotice ? (
          <div
            style={{
              backgroundColor: "#dcfce7",
              border: "1px solid #86efac",
              color: "#166534",
              padding: "0.85rem 1.25rem",
              borderRadius: "var(--radius-sm)",
              marginBottom: "1.5rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              style={{
                background: "transparent",
                border: "none",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              &times;
            </button>
          </div>
        ) : null}

        {/* Tabs */}
        <div className={styles.tabsList} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "upcoming"}
            className={`${styles.tabBtn} ${
              activeTab === "upcoming" ? styles.tabBtnActive : ""
            }`}
            onClick={() => setActiveTab("upcoming")}
          >
            Upcoming bookings
            <span className={styles.tabBadge}>{upcomingBookings.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "past"}
            className={`${styles.tabBtn} ${
              activeTab === "past" ? styles.tabBtnActive : ""
            }`}
            onClick={() => setActiveTab("past")}
          >
            Past visits &amp; history
            <span className={styles.tabBadge}>{pastBookings.length}</span>
          </button>
        </div>

        {/* Tab Panels */}
        {activeTab === "upcoming" ? (
          upcomingBookings.length === 0 ? (
            <div className={styles.emptyState}>
              <h2 className={styles.emptyTitle}>No upcoming appointments</h2>
              <p className={styles.emptyText}>
                You don&apos;t have any upcoming bookings scheduled. Explore our
                treatments to book your next session.
              </p>
              <Link href="/book" className="btn btn-primary">
                Book a treatment
              </Link>
            </div>
          ) : (
            <div className={styles.bookingGrid}>
              {upcomingBookings.map((b) => renderBookingCard(b, true))}
            </div>
          )
        ) : pastBookings.length === 0 ? (
          <div className={styles.emptyState}>
            <h2 className={styles.emptyTitle}>No past bookings</h2>
            <p className={styles.emptyText}>
              Your completed or previous visit history will be listed here.
            </p>
            <Link href="/book" className="btn btn-primary">
              Book your first appointment
            </Link>
          </div>
        ) : (
          <div className={styles.bookingGrid}>
            {pastBookings.map((b) => renderBookingCard(b, false))}
          </div>
        )}

        {/* Modals */}
        {cancellingBooking ? (
          <CancelModal
            booking={{
              id: cancellingBooking.id,
              reference: cancellingBooking.reference,
              startAt: cancellingBooking.startAt,
              timezone,
            }}
            cancellationCutoffHours={cancellationCutoffHours}
            onClose={() => setCancellingBooking(null)}
            onSuccess={() =>
              handleActionSuccess("Your booking has been cancelled successfully.")
            }
          />
        ) : null}

        {reschedulingBooking ? (
          <RescheduleModal
            booking={{
              id: reschedulingBooking.id,
              reference: reschedulingBooking.reference,
              startAt: reschedulingBooking.startAt,
              timezone,
            }}
            cancellationCutoffHours={cancellationCutoffHours}
            onClose={() => setReschedulingBooking(null)}
            onSuccess={() =>
              handleActionSuccess("Your appointment has been rescheduled successfully.")
            }
          />
        ) : null}
      </div>
    </section>
  );
}
