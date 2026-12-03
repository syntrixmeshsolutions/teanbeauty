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
  const dateDisplay = formatMelbourneDateFromIso(booking.startAt, booking.timezone);
  const startTimeDisplay = formatMelbourneTime(booking.startAt, booking.timezone);
  const endTimeDisplay = formatMelbourneTime(booking.endAt, booking.timezone);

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

          <p className={styles.emailNotice}>
            Your booking is locked in. Tap &ldquo;Add to Calendar&rdquo; below to
            save it to your iPhone or Google Calendar, or sign in to{" "}
            <Link href="/account" style={{ color: "var(--color-pink)", fontWeight: 600 }}>
              My Account
            </Link>{" "}
            anytime to manage or reschedule your visit.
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
                <span>Salon</span>
                <strong>{SITE_CONFIG.name}</strong>
              </div>
            </div>

            <h3 className={styles.subHeading}>Treatments</h3>
            <ul className={styles.serviceList}>
              {booking.items.map((item) => (
                <li key={item.id} className={styles.serviceItem}>
                  <div>
                    <span className={styles.serviceName}>{item.serviceName}</span>
                    {item.optionLabel ? (
                      <span className={styles.serviceOption}>
                        {" "}
                        &middot; {item.optionLabel}
                      </span>
                    ) : null}
                    <span className={styles.serviceDuration}>
                      {" "}
                      ({formatMinutesHuman(item.blockMinutes)})
                    </span>
                  </div>
                  <strong className={styles.servicePrice}>
                    {formatAudPrice(item.priceCents)}
                  </strong>
                </li>
              ))}
            </ul>

            <div className={styles.totalRow}>
              <span>Estimated total</span>
              <strong>{formatAudPrice(booking.totalCents)}</strong>
            </div>

            <div className={styles.actions}>
              <AddToCalendarButton
                reference={booking.reference}
                startAtIso={booking.startAt}
                endAtIso={booking.endAt}
                summary={summaryTitle}
                description={calendarDescription}
                location={SITE_CONFIG.contact.fullAddress}
                timezone={booking.timezone}
              />
              <Link href="/account" className="btn btn-outline-charcoal">
                Manage in My Account
              </Link>
              <Link href="/services" className="btn btn-outline-charcoal">
                Browse more treatments
              </Link>
            </div>
          </div>

          <aside className={styles.aside}>
            <div className={styles.card}>
              <h2 className={styles.cardHeading}>Before you arrive</h2>
              <ul className={styles.tipList}>
                <li>
                  <strong>Please arrive on time:</strong> Our schedule runs on
                  precise appointment blocks so every guest receives dedicated
                  attention without waiting.
                </li>
                <li>
                  <strong>Clean face &amp; eyes:</strong> For lash and brow
                  appointments, please arrive without eye makeup or oily creams
                  around the eyes for best results.
                </li>
                <li>
                  <strong>Payment in salon:</strong> Payment is collected in
                  person at the salon at the end of your visit.
                </li>
              </ul>
            </div>

            <div className={styles.card}>
              <h2 className={styles.cardHeading}>Need to change or cancel?</h2>
              <p className={styles.policyCopy}>
                We appreciate at least 24 hours&apos; notice for cancellations or
                rescheduling so another guest may take your spot.
              </p>
              <p className={styles.policyCopy}>
                Please call or message {SITE_CONFIG.name} on{" "}
                <a
                  href={SITE_CONFIG.contact.phoneHref}
                  className={styles.contactLink}
                >
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>{" "}
                quoting reference <strong>{booking.reference}</strong>.
              </p>
              <div style={{ marginTop: "1rem" }}>
                <Link
                  href="/refund-and-cancellation-policy"
                  className={styles.contactLink}
                >
                  Read cancellation policy &rarr;
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
