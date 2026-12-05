import Link from "next/link";
import { SalonPhotoCarousel } from "@/components/SalonPhotoCarousel";
import { ServiceDirectory } from "@/components/ServiceDirectory";
import { SteamCurl } from "@/components/SteamCurl";
import { SITE_CONFIG } from "@/config/site";
import { TREATMENT_MENU_SLIDES } from "@/data/salon-photos";
import { SERVICE_CATEGORIES } from "@/data/services";
import { loadBookingCatalog } from "@/lib/booking/catalog";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Services & Durations",
  description:
    "Explore Tea N Beauty's full service menu in Melbourne: brows, lashes, facial hair removal, facials, and body waxing with clear appointment durations.",
  path: "/services",
});

async function loadDynamicPrices(): Promise<Record<string, number | null>> {
  const result = await loadBookingCatalog();
  if (result.status !== "ready") return {};

  const map: Record<string, number | null> = {};
  for (const cat of result.data.categories) {
    for (const svc of cat.services) {
      map[svc.slug] = svc.priceCents;
    }
  }
  return map;
}

export default async function ServicesPage() {
  const dynamicPrices = await loadDynamicPrices();

  return (
    <>
      <section className={styles.hero} aria-labelledby="services-page-heading">
        <div className={`container ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Treatment guide</p>
            <h1 id="services-page-heading" className={styles.title}>
              Services &amp; durations
            </h1>
          </div>
          <p className={styles.lead}>
            Every treatment shows its expected appointment duration. Prices are
            in AUD and include GST, and all appointments are scheduled in{" "}
            {SITE_CONFIG.timezoneLabel}.
          </p>
        </div>
      </section>

      <nav className={styles.categoryNav} aria-label="Service categories">
        <div className="container">
          <ul className={styles.jumpList}>
            {SERVICE_CATEGORIES.map((item) => (
              <li key={item.slug}>
                <a href={`#${item.slug}`} className={styles.jumpLink}>
                  {item.category}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <section className={styles.menuSection} aria-labelledby="menu-list-heading">
        <div className={`container ${styles.menuLayout}`}>
          <aside className={styles.sidebar}>
            <SteamCurl tone="charcoal" size="md" />
            <h2 id="menu-list-heading" style={{ fontSize: "1.8rem" }}>
              Full treatment menu
            </h2>
            <p>
              For eyebrow shaping and facial hair removal, let us know whether
              you prefer warm wax or threading.
            </p>
            <SalonPhotoCarousel
              slides={TREATMENT_MENU_SLIDES}
              label="Tea N Beauty treatment studio gallery"
              ratio="fourThree"
              surface="cream"
              sizes="(min-width: 960px) 28vw, 100vw"
            />
            <div className={styles.noteCard}>
              <h3 className={styles.noteTitle}>Sensitive skin or allergies?</h3>
              <p style={{ fontSize: "0.9375rem" }}>
                Please mention any skin sensitivities, recent active skincare, or
                product allergies before your tint, henna, lamination, lash or
                facial appointment.
              </p>
              <Link href="/book" className="btn btn-primary" style={{ marginTop: "0.35rem" }}>
                Book now
              </Link>
            </div>
          </aside>

          <div>
            <ServiceDirectory variant="full" prices={dynamicPrices} interactive />
          </div>
        </div>
      </section>
    </>
  );
}

