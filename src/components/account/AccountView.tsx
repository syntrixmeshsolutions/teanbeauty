"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AddToCalendarButton } from "@/components/booking/AddToCalendarButton";
import { SITE_CONFIG } from "@/config/site";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  formatAudPrice,
  formatDurationRange,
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
  serviceSlug: string | null;
  categoryName: string | null;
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
  notes?: string | null;
  createdAt: string;
  items: AccountBookingItem[];
}

export interface AccountSafetySummary {
  allergies: string | null;
  skinConditions: string | null;
  pregnancy: string | null;
  recentTreatments: string | null;
  otherNotes: string | null;
  updatedAt: string | null;
}

export interface AccountServiceSuggestion {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  durationMin: number;
  durationMax: number;
  priceCents: number | null;
}

interface AccountViewProps {
  user: {
    id: string;
    email: string;
    name: string;
    firstName: string;
    lastName: string;
    mobile: string;
    marketingConsent: boolean;
  };
  initialBookings: AccountBooking[];
  latestSafety: AccountSafetySummary | null;
  popularServices: AccountServiceSuggestion[];
  cancellationCutoffHours: number;
  timezone: string;
}

const subscribeNoop = () => () => {};

function detectIsAppleDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

function getCountdownLabel(startAtIso: string, nowMs: number): string {
  const diffMs = Date.parse(startAtIso) - nowMs;
  if (diffMs <= 0) return "Starting shortly";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  if (days >= 2) return `In ${days} days`;
  if (days === 1) return "Tomorrow";
  if (hours >= 1) return `In ${hours} hr${hours === 1 ? "" : "s"}`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `In ${mins} min`;
}

function getChecklistForBooking(booking: AccountBooking): Array<{ id: string; label: string }> {
  const names = booking.items.map((i) => i.serviceName.toLowerCase()).join(" ");
  const items: Array<{ id: string; label: string }> = [
    {
      id: "tea-arrival",
      label: "Arrive 5 minutes early to unwind with a warm cup of herbal tea.",
    },
  ];

  if (/lash|eyelash|brow|tint|henna|lamination/.test(names)) {
    items.push({
      id: "clean-eyes",
      label: "Come with clean eyes and brows — avoid waterproof mascara or facial oils today.",
    });
  }
  if (/facial|wax|lip|chin|face|arm|leg|underarm/.test(names)) {
    items.push({
      id: "skip-actives",
      label: "Pause retinol, AHA/BHA exfoliants and self-tanner 48 hours beforehand.",
    });
  }
  if (/wax|arm|leg|underarm/.test(names)) {
    items.push({
      id: "loose-wear",
      label: "Wear comfortable, breathable clothing to keep freshly treated skin calm.",
    });
  }
  return items;
}

const AFTERCARE_CARDS = [
  {
    key: "brows",
    title: "Brows & Tinting",
    cadence: "Recommended every 3–4 weeks",
    slug: "eyebrow-wax-or-threading",
    tips: [
      "Keep brows dry and steam-free for the first 24 hours after tint, henna or lamination.",
      "Avoid oil-based cleansers directly over tinted or laminated hairs.",
    ],
  },
  {
    key: "lashes",
    title: "Lashes & Extensions",
    cadence: "Infills every 2–3 weeks",
    slug: "lash-lift-with-tint",
    tips: [
      "Keep lashes dry for 24 hours after a lift or fresh set.",
      "Brush gently each morning with a clean spoolie and avoid oil makeup removers.",
    ],
  },
  {
    key: "facials",
    title: "Facials & Skin Glow",
    cadence: "Recommended every 4–6 weeks",
    slug: "fruit-hydration-glow-facial",
    tips: [
      "Stay hydrated and apply gentle SPF the morning after treatment.",
      "Hold off strong exfoliants or vitamin C serums for 48 hours.",
    ],
  },
  {
    key: "waxing",
    title: "Gentle Waxing",
    cadence: "Recommended every 4 weeks",
    slug: "half-legs",
    tips: [
      "Avoid hot baths, saunas and heavy workouts for 24 hours post-wax.",
      "Begin light exfoliation after 3 days to keep skin smooth and clear.",
    ],
  },
];

export function AccountView({
  user,
  initialBookings,
  latestSafety,
  popularServices,
  cancellationCutoffHours,
  timezone,
}: AccountViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"upcoming" | "past" | "profile">("upcoming");
  const [cancellingBooking, setCancellingBooking] = useState<AccountBooking | null>(null);
  const [reschedulingBooking, setReschedulingBooking] = useState<AccountBooking | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [nowMs] = useState(() => Date.now());
  const [checkedPrep, setCheckedPrep] = useState<Record<string, boolean>>({});

  // Profile form state
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [mobile, setMobile] = useState(user.mobile);
  const [marketingConsent, setMarketingConsent] = useState(user.marketingConsent);
  const [savingProfile, setSavingProfile] = useState(false);

  const isApple = useSyncExternalStore(subscribeNoop, detectIsAppleDevice, () => false);

  const upcomingBookings = initialBookings
    .filter((b) => Date.parse(b.startAt) >= nowMs && b.status === "confirmed")
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));

  const pastBookings = initialBookings.filter((b) => {
    const isPast = Date.parse(b.startAt) < nowMs;
    return isPast || b.status === "completed" || b.status === "cancelled";
  });

  const spotlightBooking = upcomingBookings[0] ?? null;
  const remainingUpcoming = upcomingBookings.slice(1);

  // Completed / past valid salon visits count toward the 5-visit Tea Ritual Card
  const validVisitsCount = initialBookings.filter(
    (b) => b.status === "completed" || (b.status === "confirmed" && Date.parse(b.startAt) < nowMs)
  ).length;
  const teaStampsFilled = validVisitsCount === 0 ? 0 : ((validVisitsCount - 1) % 5) + 1;

  // Hydrate saved prep checklist for the next appointment cleanly
  useEffect(() => {
    if (!spotlightBooking) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(`tnb_prep_${spotlightBooking.id}`);
        if (raw) {
          setCheckedPrep(JSON.parse(raw) as Record<string, boolean>);
        }
      } catch {
        // Ignore storage error
      }
    });
    return () => {
      active = false;
    };
  }, [spotlightBooking]);

  const togglePrepItem = (bookingId: string, itemId: string) => {
    setCheckedPrep((prev) => {
      const next = { ...prev, [itemId]: !prev[itemId] };
      try {
        window.localStorage.setItem(`tnb_prep_${bookingId}`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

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
    setBanner({ type: "success", text: message });
    router.refresh();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          mobile,
          marketingConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not save your profile." });
        setSavingProfile(false);
        return;
      }
      setMobile(data.profile.mobile);
      setBanner({
        type: "success",
        text: "Profile saved. Your details will auto-fill next time you book.",
      });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error while saving profile." });
    } finally {
      setSavingProfile(false);
    }
  };

  const mapsDestinationUrl = isApple
    ? `https://maps.apple.com/?q=${encodeURIComponent(SITE_CONFIG.contact.fullAddress)}`
    : `https://maps.google.com/?q=${encodeURIComponent(SITE_CONFIG.contact.fullAddress)}`;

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

    const firstRebookSlug = booking.items.find((i) => i.serviceSlug)?.serviceSlug;
    const rebookHref = firstRebookSlug
      ? `/book?service=${encodeURIComponent(firstRebookSlug)}`
      : "/book";

    return (
      <article key={booking.id} className={styles.bookingCard}>
        <div className={styles.cardHeader}>
          <div>
            <span className={styles.refBadge}>REF: {booking.reference}</span>
            <div className={styles.dateTimeRow}>{dateStr}</div>
            <div style={{ fontSize: "0.95rem", opacity: 0.85, marginTop: "0.2rem" }}>
              {startStr} – {endStr} (Melbourne time)
            </div>
          </div>
          <span className={`${styles.statusPill} ${statusClass}`}>
            {booking.status.replace("_", " ")}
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
              <Link href={rebookHref} className="btn btn-outline-charcoal">
                Book this again
              </Link>
            )}
          </div>
        </div>
      </article>
    );
  };

  // Deduplicate user's past treatments for Quick Rebook suggestions
  const seenSlugs = new Set<string>();
  const personalRebooks: AccountServiceSuggestion[] = [];
  for (const b of initialBookings) {
    for (const item of b.items) {
      if (item.serviceSlug && !seenSlugs.has(item.serviceSlug) && personalRebooks.length < 4) {
        seenSlugs.add(item.serviceSlug);
        personalRebooks.push({
          id: item.serviceId,
          slug: item.serviceSlug,
          name: item.serviceName,
          categoryName: item.categoryName || "Favourite",
          durationMin: item.blockMinutes,
          durationMax: item.blockMinutes,
          priceCents: item.priceCents,
        });
      }
    }
  }
  const rebookShelf = personalRebooks.length > 0 ? personalRebooks : popularServices;

  const spotlightChecklist = spotlightBooking ? getChecklistForBooking(spotlightBooking) : [];
  const spotlightCheckedCount = spotlightChecklist.filter((i) => checkedPrep[i.id]).length;

  return (
    <section className={styles.section} aria-labelledby="account-heading">
      <div className="container">
        {/* Top Bar — Sign out removed here so mobile users never tap it accidentally */}
        <header className={styles.topBar}>
          <div>
            <span className={styles.welcomeEyebrow}>Client Sanctuary</span>
            <h1 id="account-heading" className={styles.welcomeHeading}>
              Welcome back, {firstName || user.name}
            </h1>
            <p className={styles.welcomeEmail}>{user.email}</p>
          </div>

          <div className={styles.topActions}>
            <Link href="/book" className={`btn btn-primary ${styles.bookMainBtn}`}>
              Book appointment
            </Link>
          </div>
        </header>

        {/* Client Care & Tea Ritual Overview Strip */}
        <div className={styles.ritualGrid} aria-label="Salon summary">
          <div className={styles.ritualCard}>
            <span className={styles.ritualLabel}>Next Session</span>
            {spotlightBooking ? (
              <>
                <div className={styles.ritualValue}>
                  {getCountdownLabel(spotlightBooking.startAt, nowMs)}
                </div>
                <p className={styles.ritualSub}>
                  {formatMelbourneDateFromIso(spotlightBooking.startAt, timezone)} at{" "}
                  {formatMelbourneTime(spotlightBooking.startAt, timezone)}
                </p>
              </>
            ) : (
              <>
                <div className={styles.ritualValue}>Ready when you are</div>
                <p className={styles.ritualSub}>No upcoming sessions booked yet</p>
              </>
            )}
          </div>

          <div className={`${styles.ritualCard} ${styles.ritualCardDark}`}>
            <span className={styles.ritualLabel}>Tea Ritual Visits</span>
            <div className={styles.teaStampsRow} aria-label={`${teaStampsFilled} of 5 salon visits completed`}>
              {Array.from({ length: 5 }).map((_, idx) => {
                const filled = idx < teaStampsFilled;
                return (
                  <span
                    key={idx}
                    className={`${styles.teaCup} ${filled ? styles.teaCupFilled : ""}`}
                    title={filled ? "Visit completed" : "Upcoming visit stamp"}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
                      <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
                    </svg>
                  </span>
                );
              })}
            </div>
            <p className={styles.ritualSub}>
              {validVisitsCount === 0
                ? "Your tea ritual begins on your first visit"
                : `${teaStampsFilled} of 5 visits towards your next complimentary tea treat`}
            </p>
          </div>

          <div className={styles.ritualCard}>
            <span className={styles.ritualLabel}>Salon Care Profile</span>
            <div className={styles.ritualValue}>
              {initialBookings.filter((b) => b.status !== "cancelled").length} total bookings
            </div>
            <p className={styles.ritualSub}>
              {latestSafety
                ? "Safety & skin profile saved on file"
                : "Safety form completes during booking"}
            </p>
          </div>
        </div>

        {banner ? (
          <div
            className={`${styles.noticeBanner} ${
              banner.type === "error" ? styles.noticeError : styles.noticeSuccess
            }`}
            role="status"
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className={styles.noticeClose}
              aria-label="Dismiss notice"
            >
              &times;
            </button>
          </div>
        ) : null}

        {/* Navigation Tabs */}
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
            Upcoming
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
            History &amp; Aftercare
            <span className={styles.tabBadge}>{pastBookings.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "profile"}
            className={`${styles.tabBtn} ${
              activeTab === "profile" ? styles.tabBtnActive : ""
            }`}
            onClick={() => setActiveTab("profile")}
          >
            Profile &amp; Safety
          </button>
        </div>

        {/* Tab 1: Upcoming Bookings */}
        {activeTab === "upcoming" ? (
          upcomingBookings.length === 0 ? (
            <div className={styles.emptyState}>
              <h2 className={styles.emptyTitle}>No upcoming appointments</h2>
              <p className={styles.emptyText}>
                You don&apos;t have any upcoming bookings scheduled. Explore our
                treatments below or book your next unhurried visit.
              </p>
              <Link href="/book" className="btn btn-primary">
                Book a treatment
              </Link>
            </div>
          ) : (
            <div>
              {spotlightBooking ? (
                <article className={styles.spotlightCard} aria-label="Next appointment spotlight">
                  <div className={styles.spotlightTopRow}>
                    <div>
                      <span className={styles.countdownPill}>
                        {getCountdownLabel(spotlightBooking.startAt, nowMs)}
                      </span>
                      <div className={styles.dateTimeRow} style={{ marginTop: "0.6rem" }}>
                        {formatMelbourneDateFromIso(spotlightBooking.startAt, timezone)}
                      </div>
                      <div style={{ fontSize: "1rem", opacity: 0.88, marginTop: "0.2rem" }}>
                        {formatMelbourneTime(spotlightBooking.startAt, timezone)} –{" "}
                        {formatMelbourneTime(spotlightBooking.endAt, timezone)} (Melbourne time) &middot;{" "}
                        <strong>REF: {spotlightBooking.reference}</strong>
                      </div>
                    </div>

                    <div className={styles.totalAmount}>
                      {formatAudPrice(spotlightBooking.totalCents)}
                    </div>
                  </div>

                  <ul className={styles.serviceList}>
                    {spotlightBooking.items.map((item) => (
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

                  {/* Interactive Before-You-Arrive Checklist */}
                  <div className={styles.prepBox}>
                    <div className={styles.prepHeader}>
                      <span className={styles.prepTitle}>Before you arrive</span>
                      <span className={styles.prepCount}>
                        {spotlightCheckedCount} of {spotlightChecklist.length} ready
                      </span>
                    </div>
                    <div className={styles.prepList}>
                      {spotlightChecklist.map((prep) => {
                        const isChecked = Boolean(checkedPrep[prep.id]);
                        return (
                          <label key={prep.id} className={styles.prepItem}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => togglePrepItem(spotlightBooking.id, prep.id)}
                            />
                            <span className={isChecked ? styles.prepDone : undefined}>
                              {prep.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className={styles.cardFooter}>
                    <div className={styles.spotlightMetaActions}>
                      <AddToCalendarButton
                        reference={spotlightBooking.reference}
                        startAtIso={spotlightBooking.startAt}
                        endAtIso={spotlightBooking.endAt}
                        summary={`Tea N Beauty — ${spotlightBooking.items
                          .map((i) =>
                            i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName
                          )
                          .join(", ")}`}
                        description={[
                          `Booking reference: ${spotlightBooking.reference}`,
                          `Treatments: ${spotlightBooking.items
                            .map((i) =>
                              i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName
                            )
                            .join(", ")}`,
                          `Salon phone: ${SITE_CONFIG.contact.phoneDisplay}`,
                        ].join("\n")}
                        location={SITE_CONFIG.contact.fullAddress}
                        timezone={timezone}
                      />

                      <a
                        href={mapsDestinationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.utilityLinkBtn}
                      >
                        Directions
                      </a>

                      <a href={SITE_CONFIG.contact.phoneHref} className={styles.utilityLinkBtn}>
                        Call salon
                      </a>
                    </div>

                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        className="btn btn-outline-charcoal"
                        onClick={() => setReschedulingBooking(spotlightBooking)}
                      >
                        Change time
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-charcoal"
                        style={{ color: "#991b1b", borderColor: "#fca5a5" }}
                        onClick={() => setCancellingBooking(spotlightBooking)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </article>
              ) : null}

              {remainingUpcoming.length > 0 ? (
                <div className={styles.bookingGrid}>
                  {remainingUpcoming.map((b) => renderBookingCard(b, true))}
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* Tab 2: History & Aftercare */}
        {activeTab === "past" ? (
          <div>
            {pastBookings.length === 0 ? (
              <div className={styles.emptyState}>
                <h2 className={styles.emptyTitle}>No past visits yet</h2>
                <p className={styles.emptyText}>
                  Your completed or previous visits and 1-tap rebooking options will appear here.
                </p>
                <Link href="/book" className="btn btn-primary">
                  Book your first visit
                </Link>
              </div>
            ) : (
              <div className={styles.bookingGrid}>
                {pastBookings.map((b) => renderBookingCard(b, false))}
              </div>
            )}

            <section className={styles.quickSection} aria-labelledby="aftercare-heading">
              <div>
                <h2 id="aftercare-heading" className={styles.sectionSubTitle}>
                  Aftercare &amp; maintenance guide
                </h2>
                <p style={{ fontSize: "0.9375rem", opacity: 0.85, marginTop: "0.25rem" }}>
                  Simple ways to protect your brows, lashes and skin between salon appointments.
                </p>
              </div>

              <div className={styles.aftercareGrid}>
                {AFTERCARE_CARDS.map((card) => (
                  <article key={card.key} className={styles.aftercareCard}>
                    <span className={styles.aftercareCadence}>{card.cadence}</span>
                    <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "1.05rem", fontWeight: 700 }}>
                      {card.title}
                    </h3>
                    <ul className={styles.aftercareList}>
                      {card.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                    <div style={{ paddingTop: "0.25rem" }}>
                      <Link
                        href={`/book?service=${encodeURIComponent(card.slug)}`}
                        className={styles.quickBookLink}
                      >
                        Book maintenance &rarr;
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* Tab 3: Profile, Safety & Sign Out */}
        {activeTab === "profile" ? (
          <div>
            <div className={styles.profileLayout}>
              <form onSubmit={handleSaveProfile} className={styles.profileCard}>
                <div>
                  <h2 className={styles.sectionSubTitle}>Your personal details</h2>
                  <p style={{ fontSize: "0.9rem", opacity: 0.8, marginTop: "0.25rem" }}>
                    Save your mobile number so future bookings fill in automatically.
                  </p>
                </div>

                <div className={styles.formRowTwo}>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="profile-first-name" className={styles.fieldLabel}>
                      First name
                    </label>
                    <input
                      id="profile-first-name"
                      type="text"
                      className={styles.textInput}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </div>
                  <div className={styles.fieldGroup}>
                    <label htmlFor="profile-last-name" className={styles.fieldLabel}>
                      Last name
                    </label>
                    <input
                      id="profile-last-name"
                      type="text"
                      className={styles.textInput}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="profile-email" className={styles.fieldLabel}>
                    Email address (linked with Google)
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    className={styles.textInput}
                    value={user.email}
                    disabled
                    style={{ opacity: 0.7 }}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="profile-mobile" className={styles.fieldLabel}>
                    Australian mobile number
                  </label>
                  <input
                    id="profile-mobile"
                    type="tel"
                    className={styles.textInput}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="04XX XXX XXX"
                  />
                </div>

                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                  />
                  <span>
                    Send occasional seasonal skincare tips &amp; salon care updates (never spam).
                  </span>
                </label>

                <div>
                  <button type="submit" disabled={savingProfile} className="btn btn-primary">
                    {savingProfile ? "Saving details..." : "Save details"}
                  </button>
                </div>
              </form>

              <aside className={styles.profileCard} aria-label="Safety notes on file">
                <div>
                  <h2 className={styles.sectionSubTitle}>Safety notes on file</h2>
                  <p style={{ fontSize: "0.9rem", opacity: 0.8, marginTop: "0.25rem" }}>
                    From your most recent consultation form so we prepare safe products.
                  </p>
                </div>

                {latestSafety ? (
                  <dl style={{ display: "grid", gap: "0.75rem", fontSize: "0.92rem" }}>
                    <div>
                      <dt style={{ fontWeight: 700, color: "var(--color-pink-ink)" }}>
                        Allergies
                      </dt>
                      <dd>{latestSafety.allergies || "None reported"}</dd>
                    </div>
                    <div>
                      <dt style={{ fontWeight: 700, color: "var(--color-pink-ink)" }}>
                        Skin conditions / sensitivities
                      </dt>
                      <dd>{latestSafety.skinConditions || "None reported"}</dd>
                    </div>
                    <div>
                      <dt style={{ fontWeight: 700, color: "var(--color-pink-ink)" }}>
                        Pregnancy
                      </dt>
                      <dd style={{ textTransform: "capitalize" }}>
                        {latestSafety.pregnancy || "No"}
                      </dd>
                    </div>
                    <div>
                      <dt style={{ fontWeight: 700, color: "var(--color-pink-ink)" }}>
                        Recent treatments
                      </dt>
                      <dd>{latestSafety.recentTreatments || "None reported"}</dd>
                    </div>
                    {latestSafety.otherNotes ? (
                      <div>
                        <dt style={{ fontWeight: 700, color: "var(--color-pink-ink)" }}>
                          Other notes
                        </dt>
                        <dd>{latestSafety.otherNotes}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : (
                  <p style={{ fontSize: "0.92rem", opacity: 0.82 }}>
                    You haven&apos;t submitted a safety check yet. It takes less than 30 seconds
                    during booking.
                  </p>
                )}
              </aside>
            </div>

            {/* Sign out placed safely inside Profile & Safety rather than beside Book appointment */}
            <div className={styles.sessionFooterCard}>
              <div>
                <strong style={{ display: "block", fontSize: "0.98rem" }}>
                  Signed in as {user.email}
                </strong>
                <span style={{ fontSize: "0.85rem", opacity: 0.8 }}>
                  Need to switch Google accounts or sign out on a shared device?
                </span>
              </div>
              <button
                type="button"
                className="btn btn-outline-charcoal"
                onClick={handleSignOut}
              >
                Sign out
              </button>
            </div>
          </div>
        ) : null}

        {/* Quick Rebook / Suggested Treatments (shown on Upcoming & History tabs) */}
        {activeTab !== "profile" && rebookShelf.length > 0 ? (
          <section className={styles.quickSection} aria-labelledby="quick-rebook-heading">
            <div>
              <h2 id="quick-rebook-heading" className={styles.sectionSubTitle}>
                {personalRebooks.length > 0 ? "Your usual treatments" : "Popular treatments"}
              </h2>
              <p style={{ fontSize: "0.92rem", opacity: 0.82, marginTop: "0.2rem" }}>
                Jump straight to selecting your date and time with one tap.
              </p>
            </div>

            <div className={styles.quickGrid}>
              {rebookShelf.map((svc) => (
                <article key={svc.id} className={styles.quickCard}>
                  <div>
                    <div className={styles.ritualLabel}>{svc.categoryName}</div>
                    <h3 className={styles.quickName}>{svc.name}</h3>
                    <div className={styles.quickMeta}>
                      {formatDurationRange(svc.durationMin, svc.durationMax)} &middot;{" "}
                      <strong>{formatAudPrice(svc.priceCents)}</strong>
                    </div>
                  </div>
                  <Link
                    href={`/book?service=${encodeURIComponent(svc.slug)}`}
                    className={styles.quickBookLink}
                  >
                    Book again &rarr;
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ) : null}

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
