import Link from "next/link";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { OpeningHoursList } from "@/components/OpeningHoursList";
import { SteamCurl } from "@/components/SteamCurl";
import { SITE_CONFIG } from "@/config/site";
import { loadBookingCatalog } from "@/lib/booking/catalog";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Book Now",
  description:
    "Book your brow, lash, facial or waxing appointment at Tea N Beauty in Melbourne. All appointment times are in Melbourne time.",
  path: "/book",
});

interface BookPageProps {
  searchParams: Promise<{ service?: string }>;
}

export default async function BookPage({ searchParams }: BookPageProps) {
  const [params, catalogResult] = await Promise.all([
    searchParams,
    loadBookingCatalog(),
  ]);

  if (catalogResult.status === "ready") {
    return (
      <BookingFlow
        catalog={catalogResult.data}
        initialServiceSlug={params.service}
      />
    );
  }

  const isUnconfigured = catalogResult.status === "unconfigured";

  return (
    <section className={styles.section} aria-labelledby="book-page-heading">
      <div className={`container ${styles.grid}`}>
        <div className={styles.mainCard}>
          <div className={styles.eyebrowRow}>
            <SteamCurl tone="pink" size="sm" />
            <p className={styles.eyebrow}>Appointments</p>
          </div>
          <h1 id="book-page-heading" className={styles.title}>
            {isUnconfigured
              ? "Booking is not configured yet"
              : "Online booking is temporarily unavailable"}
          </h1>
          <p style={{ opacity: 0.92 }}>
            {isUnconfigured
              ? "Online booking will appear here once the salon's booking database connection is configured. In the meantime, please contact the salon directly to arrange an appointment."
              : catalogResult.message}
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.85rem",
              paddingTop: "0.25rem",
            }}
          >
            {!isUnconfigured && (
              <Link href="/book" className="btn btn-primary">
                Try again
              </Link>
            )}
            <Link href="/services" className="btn btn-cream">
              Browse services
            </Link>
            <Link href="/contact" className="btn btn-outline-cream">
              Go to contact page
            </Link>
          </div>
        </div>

        <aside className={styles.detailsPanel} aria-label="Salon contact details">
          <h2 className={styles.panelHeading}>Salon contact details</h2>
          <div className={styles.contactList}>
            <p>
              Phone (placeholder):{" "}
              <a href={SITE_CONFIG.contact.phoneHref}>
                {SITE_CONFIG.contact.phoneDisplay}
              </a>
            </p>
            <p>
              Email (placeholder):{" "}
              <a href={`mailto:${SITE_CONFIG.contact.email}`}>
                {SITE_CONFIG.contact.email}
              </a>
            </p>
            <p>Address (placeholder): {SITE_CONFIG.contact.fullAddress}</p>
          </div>

          <div>
            <h3
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "1rem",
                fontWeight: 600,
                marginBottom: "0.75rem",
              }}
            >
              Opening hours
            </h3>
            <OpeningHoursList surface="charcoal" />
          </div>
        </aside>
      </div>
    </section>
  );
}
