import Link from "next/link";
import { PhotoPlaceholder } from "@/components/PhotoPlaceholder";
import { SteamCurl } from "@/components/SteamCurl";
import { SITE_CONFIG } from "@/config/site";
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

          <PhotoPlaceholder
            tone="charcoal"
            ratio="landscape"
            label="Salon interior photo here"
            note="Landscape · recommended 1200 × 750 px"
          />
        </div>
      </section>

      <section className={styles.storySection} aria-labelledby="story-heading">
        <div className={`container ${styles.storyGrid}`}>
          <PhotoPlaceholder
            tone="cream"
            ratio="portrait"
            label="Founder / treatment room photo here"
            note="Portrait · recommended 960 × 1200 px"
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

            <aside className={styles.placeholderCard} aria-label="Salon bio placeholder">
              <p className={styles.placeholderTitle}>Client bio placeholder</p>
              <p>
                [Insert founder / therapist name, qualifications, and short
                personal note about starting Tea N Beauty in Melbourne here.]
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

