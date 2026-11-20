import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCalendarButton } from "@/components/booking/AddToCalendarButton";
import { SteamCurl } from "@/components/SteamCurl";
import { SITE_CONFIG } from "@/config/site";
import { loadConfirmedBooking } from "@/lib/booking/server-helpers";
import {
  formatAudPrice,
  formatMelbourneDateFromIso,
  formatMelbourneTime,
  formatMinutesHuman,
} from "@/lib/melbourne-time";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Booking Confirmed",
  description: "Your Tea N Beauty appointment summary and Melbourne time details.",
  path: "/book/confirmed",
  noIndex: true,
});

interface ConfirmedPageProps {
  searchParams: Promise<{
    id?: string;
    ref?: string;
    token?: string;
    any?: string;
    matched?: string;
  }>;
}

export default async function BookingConfirmedPage({
  searchParams,
}: ConfirmedPageProps) {
  const params = await searchParams;
  const token = params.token?.trim();

  if (!token || (!params.id && !params.ref)) {
    notFound();
  }

  const result = await loadConfirmedBooking({
    id: params.id,
    ref: params.ref,
    token,
  });

  if (result.status === "unconfigured") {
    return (
      <section className={styles.hero} aria-labelledby="confirmed-unconfigured">
        <div className={`container ${styles.heroInner}`}>
          <h1 id="confirmed-unconfigured" className={styles.title}>
            Booking is not configured yet
          </h1>
          <p>
            Please contact {SITE_CONFIG.name} directly at{" "}
            {SITE_CONFIG.contact.phoneDisplay} or {SITE_CONFIG.contact.email}.
          </p>
          <div>
            <Link href="/" className="btn btn-cream">
              Back to home
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (result.status === "not_found") {
    notFound();
  }

  const { booking } = result;
  const wasAnyStylist = params.any === "1" || params.matched === "1";
  const dateDisplay = formatMelbourneDateFromIso(booking.startAt, booking.timezone);
  const startTimeDisplay = formatMelbourneTime(booking.startAt, booking.timezone);
  const endTimeDisplay = formatMelbourneTime(booking.endAt, booking.timezone);

  const summaryTitle = `Tea N Beauty — ${booking.items
    .map((i) => (i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName))
    .join(", ")}`;

  const calendarDescription = [
    `Booking reference: ${booking.reference}`,
    `Stylist: With ${booking.staffName}${
      wasAnyStylist ? " (matched based on availability)" : ""
    }`,
    `Treatments: ${booking.items
      .map((i) => (i.optionLabel ? `${i.serviceName} (${i.optionLabel})` : i.serviceName))
      .join(", ")}`,
    `Salon phone: ${SITE_CONFIG.contact.phoneDisplay}`,
  ].join("\n");

  return (
    <>
      <section className={styles.hero} aria-labelledby="confirmed-heading">
        <div className={`container ${styles.heroInner}`}>
          <div className={styles.eyebrowRow}>
            <SteamCurl tone="pink" size="sm" />
            <p className={styles.eyebrow}>Appointment confirmed</p>
          </div>
          <h1 id="confirmed-heading" className={styles.title}>
            We&apos;ll see you soon, {booking.guestName}.
          </h1>

          <div className={styles.refBox}>
            <span className={styles.refLabel}>Booking reference</span>
            <span className={styles.refCode}>{booking.reference}</span>
          </div>

          {/* Remove this notice once confirmation emails are added in the next phase */}
          <p className={styles.emailNotice}>
            An email confirmation is not sent yet (confirmation emails are
            coming in the next update). Please screenshot this page or save your
            booking reference above.
          </p>
        </div>
      </section>

      <section className={styles.bodySection} aria-label="Confirmed booking details">
        <div className={`container ${styles.grid}`}>
          <div className={styles.card}>
            <h2 className={styles.cardHeading}>Appointment summary</h2>

            <div className={styles.detailList}>
              <div className={styles.detailRow}>
                <span>Date</span>
                <strong>{dateDisplay}</strong>
              </div>
              <div className={styles.detailRow}>
                <span>Time</span>
                <strong>
                  {startTimeDisplay} – {endTimeDisplay} (Melbourne time)
                </strong>
              </div>
              <div className={styles.detailRow}>
                <span>Stylist</span>
                <div>
                  <strong>With {booking.staffName}</strong>
                  {wasAnyStylist ? (
                    <div
                      style={{
                        fontSize: "0.85rem",
                        opacity: 0.85,
                        marginTop: "0.2rem",
                      }}
                    >
                      Your stylist was matched based on availability.
                    </div>
                  ) : null}
                </div>
              </div>
              <div className={styles.detailRow}>
                <span>Booked for</span>
                <span>{booking.guestName}</span>
              </div>
            </div>

            <div>
              <h3
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "0.9375rem",
                  fontWeight: 700,
                  marginBottom: "0.65rem",
                }}
              >
                Treatments
              </h3>
              <ul className={styles.detailList}>
                {booking.items.map((item) => (
                  <li key={item.id} className={styles.detailRow}>
                    <span>
                      {item.serviceName}
                      {item.optionLabel ? ` (${item.optionLabel})` : ""} ·{" "}
                      {formatMinutesHuman(item.blockMinutes)}
                    </span>
                    <strong>{formatAudPrice(item.priceCents)}</strong>
                  </li>
                ))}
                <li className={`${styles.detailRow} ${styles.totalRow}`}>
                  <span>Total</span>
                  <span>{formatAudPrice(booking.totalCents)}</span>
                </li>
              </ul>
            </div>

            <div className={styles.actions}>
              <AddToCalendarButton
                reference={booking.reference}
                startAtIso={booking.startAt}
                endAtIso={booking.endAt}
                summary={summaryTitle}
                description={calendarDescription}
                location={`${SITE_CONFIG.name}, ${SITE_CONFIG.contact.fullAddress}`}
                timezone={booking.timezone}
              />
              <Link href="/book" className="btn btn-outline-charcoal">
                Book another visit
              </Link>
            </div>
          </div>

          <aside style={{ display: "grid", gap: "1.5rem" }}>
            <div className={styles.card}>
              <h2 className={styles.cardHeading}>Where to find us</h2>
              <address className={styles.address}>
                <strong>{SITE_CONFIG.name}</strong>
                <span>{SITE_CONFIG.contact.fullAddress} (placeholder)</span>
                <span>{SITE_CONFIG.contact.landmarkNote}</span>
              </address>
              <p>
                Phone (placeholder):{" "}
                <a
                  href={SITE_CONFIG.contact.phoneHref}
                  className={styles.contactLink}
                >
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p>
                Email (placeholder):{" "}
                <a
                  href={`mailto:${SITE_CONFIG.contact.email}`}
                  className={styles.contactLink}
                >
                  {SITE_CONFIG.contact.email}
                </a>
              </p>
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardHeading}>What to expect</h2>
              <ul className={styles.expectList}>
                <li>
                  Arrive five minutes early to settle in with a warm cup of tea
                  before we start.
                </li>
                <li>
                  [Placeholder] For lash lifts, tints or extensions, please
                  arrive with clean, makeup-free eyes where possible.
                </li>
                <li>
                  [Placeholder] Need to move or cancel? Give us a call or email
                  with your reference ({booking.reference}).
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}

