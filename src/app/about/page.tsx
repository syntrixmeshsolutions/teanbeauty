import Link from "next/link";
import { SalonPhotoCarousel } from "@/components/SalonPhotoCarousel";
import { SteamCurl } from "@/components/SteamCurl";
import { SITE_CONFIG } from "@/config/site";
import {
  ABOUT_INTERIOR_SLIDES,
  STUDIO_PORTRAIT_SLIDES,
} from "@/data/salon-photos";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const metadata = buildPageMetadata({
  title: "About",
  description:
    "Learn about Tea N Beauty, a calm neighbourhood beauty salon in Melbourne offering brow, lash, facial and waxing treatments.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <>
      <section className={styles.hero} aria-labelledby="about-page-heading">
        <div className={`container ${styles.heroInner}`}>
          <div>
            <p className={styles.eyebrow}>About the salon</p>
            <h1 id="about-page-heading" className={styles.title}>
              A quiet Melbourne room built around unhurried care.
            </h1>
            <p className={styles.lead}>
              Tea N Beauty pairs practical, careful beauty treatments with the
              simple pause of sitting down for a cup of tea. No loud screens, no
              rushed turnover.
            </p>
          </div>

          <SalonPhotoCarousel
            slides={ABOUT_INTERIOR_SLIDES}
            label="Tea N Beauty interior gallery"
            ratio="fourThree"
            surface="charcoal"
            sizes="(min-width: 960px) 44vw, 100vw"
          />
        </div>
      </section>

      <section className={styles.storySection} aria-labelledby="story-heading">
        <div className={`container ${styles.storyGrid}`}>
          <SalonPhotoCarousel
            slides={STUDIO_PORTRAIT_SLIDES}
            label="Tea N Beauty portrait studio photos"
            ratio="portrait"
            surface="cream"
            sizes="(min-width: 960px) 38vw, 100vw"
          />

          <div className={styles.storyCopy}>
            <SteamCurl tone="charcoal" size="sm" />
            <h2 id="story-heading" className={styles.storyHeading}>
              How we work with our clients
            </h2>
            <p>
              Whether you come in for eyebrow shaping, a lash lift, a fruit
              hydration facial or quick waxing, our focus is consistent work
              that suits your features and keeps your skin comfortable.
            </p>
            <p>
              We work strictly by appointment in {SITE_CONFIG.timezoneLabel}, so
              your booked window belongs to you without double-booking or
              pressure to add treatments you didn&apos;t ask for.
            </p>

            <aside className={styles.placeholderCard} aria-label="Salon atmosphere">
              <p className={styles.placeholderTitle}>Our studio promise</p>
              <p>
                From warm vanity lighting and reclining chairs to a quiet cup
                of tea when you arrive, every visit is structured around gentle
                precision, transparent timing, and personal care.
              </p>
            </aside>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem", paddingTop: "0.5rem" }}>
              <Link href="/services" className="btn btn-outline-charcoal">
                Browse treatments
              </Link>
              <Link href="/book" className="btn btn-primary">
                Book now
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.valuesSection} aria-labelledby="values-heading">
        <div className="container">
          <h2 id="values-heading" className={styles.storyHeading} style={{ marginBottom: "2rem" }}>
            What to expect on your visit
          </h2>
          <div className={styles.valuesGrid}>
            <article className={styles.valueRow}>
              <h3 className={styles.valueHeading}>A warm cup before we start</h3>
              <p>
                Arrive a few minutes before your appointment time to settle in
                with a cup of tea and go over what you would like done.
              </p>
            </article>
            <article className={styles.valueRow}>
              <h3 className={styles.valueHeading}>Wax or thread, your choice</h3>
              <p>
                Brow shaping and facial hair removal can be done with warm wax or
                threading depending on your skin sensitivity and preference.
              </p>
            </article>
            <article className={styles.valueRow}>
              <h3 className={styles.valueHeading}>Hygiene and skin safety first</h3>
              <p>
                We ask about allergies, skin conditions and recent active
                products before tinting, henna, lamination, lash or facial
                treatments.
              </p>
            </article>
            <article className={styles.valueRow}>
              <h3 className={styles.valueHeading}>Clear Melbourne timing</h3>
              <p>
                All opening hours and upcoming online booking times follow{" "}
                {SITE_CONFIG.timezoneLabel} ({SITE_CONFIG.timezone}).
              </p>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}

