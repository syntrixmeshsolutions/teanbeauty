import Image from "next/image";
import Link from "next/link";
import { MelbourneMapCard } from "@/components/MelbourneMapCard";
import { OpeningHoursList } from "@/components/OpeningHoursList";
import { SalonFaqAccordion } from "@/components/SalonFaqAccordion";
import { ServiceDirectory } from "@/components/ServiceDirectory";
import { SteamCurl } from "@/components/SteamCurl";
import { TreatmentMatcher } from "@/components/TreatmentMatcher";
import { SITE_CONFIG } from "@/config/site";
import { loadBookingCatalog } from "@/lib/booking/catalog";
import { loadPublicOpeningHours } from "@/lib/booking/hours";
import { buildLocalBusinessJsonLd, buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: `${SITE_CONFIG.name} — Melbourne Beauty Salon`,
  description:
    "Brows, lashes, facials and gentle waxing in Melbourne. Browse our treatment menu and durations ahead of online booking.",
  path: "/",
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

export default async function HomePage() {
  const [dynamicPrices, openingHoursData] = await Promise.all([
    loadDynamicPrices(),
    loadPublicOpeningHours(),
  ]);
  const jsonLd = buildLocalBusinessJsonLd(openingHoursData.hours);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 1. Asymmetric editorial hero */}
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={`container ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowRule} aria-hidden="true" />
              Melbourne beauty salon
            </p>
            <h1 id="hero-heading" className={styles.heroTitle}>
              Quiet brow, lash &amp; skin care,{" "}
              <span className={styles.heroTitleEm}>unhurried</span>.
            </h1>
            <p className={styles.heroLead}>
              Tea N Beauty is a small Melbourne salon for brow shaping, lash
              treatments, facials and gentle waxing. Come in a few minutes
              early, have a warm cup of tea, and take your time.
            </p>
            <div className={styles.heroActions}>
              <Link href="/book" className="btn btn-primary">
                Book now
              </Link>
              <Link href="/services" className={styles.heroTextLink}>
                See services &amp; durations
              </Link>
            </div>
            <div className={styles.heroMeta}>
              <span>{SITE_CONFIG.contact.suburb}, {SITE_CONFIG.contact.state}</span>
              <span>{SITE_CONFIG.timezoneLabel}</span>
              <span>Guest booking online</span>
            </div>
          </div>

          <div className={styles.heroMedia}>
            <figure className={styles.heroPhotoFrame}>
              <Image
                src="/images/salon-treatment-room.jpg"
                alt="Calm dark-toned interior of Tea N Beauty Melbourne beauty salon"
                width={1800}
                height={1201}
                priority
                sizes="(min-width: 960px) 42vw, 100vw"
                className={styles.coverImage}
              />
            </figure>
            <aside className={styles.heroSideNote} aria-label="Salon welcome note">
              <p>
                A cup of tea is offered while you settle in before your
                appointment starts.
              </p>
            </aside>
          </div>
        </div>
      </section>

      {/* 2. Short about the salon */}
      <section className={styles.aboutSection} aria-labelledby="about-heading">
        <div className={`container ${styles.aboutGrid}`}>
          <div className={styles.aboutMediaCol}>
            <figure className={styles.creamPhotoFrame}>
              <Image
                src="/images/salon-welcome-tea.jpg"
                alt="A freshly brewed warm cup of tea waiting for guests at Tea N Beauty"
                width={1800}
                height={1200}
                sizes="(min-width: 960px) 40vw, 100vw"
                className={`${styles.coverImage} ${styles.teaPosition}`}
              />
            </figure>
          </div>

          <div className={styles.aboutCopyCol}>
            <p className={styles.sectionEyebrow}>About Tea N Beauty</p>
            <h2 id="about-heading" className={styles.sectionHeading}>
              Thoughtful treatments without the rush.
            </h2>
            <p className={styles.aboutParagraph}>
              Good salon appointments should feel calm from the moment you step
              off the street. Whether you are popping in for a five-minute lip
              thread or settling in for a full set of lashes, every treatment has
              clear timing set aside so nothing is rushed.
            </p>
            <p className={styles.aboutParagraph}>
              For brow and facial hair removal, you can choose between warm wax
              or threading depending on what your skin prefers.
            </p>
            <Link href="/about" className={styles.inlineLink}>
              More about the salon
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Services overview grouped by category */}
      <section className={styles.servicesSection} aria-labelledby="services-heading">
        <div className={`container ${styles.servicesGrid}`}>
          <div className={styles.servicesIntro}>
            <p className={styles.sectionEyebrow}>Treatment menu</p>
            <h2 id="services-heading" className={styles.sectionHeading}>
              Services &amp; durations
            </h2>
            <p>
              Every appointment listed below shows the time we allow for your
              treatment and live salon pricing.
            </p>
            <figure className={styles.servicesPhotoFrame}>
              <Image
                src="/images/salon-precision-brushes.jpg"
                alt="Precision brow, lash and beauty brushes prepared at Tea N Beauty"
                width={1800}
                height={1200}
                sizes="(min-width: 960px) 28vw, 100vw"
                className={styles.coverImage}
              />
            </figure>
            <div className={styles.servicesNoteBox}>
              <p>
                Unsure whether to pick wax or thread, or natural versus classic
                lashes? Let us know when you book or ask on arrival.
              </p>
            </div>
            <div className={styles.servicesFooterActions}>
              <Link href="/services" className="btn btn-outline-charcoal">
                Full service guide
              </Link>
              <Link href="/book" className="btn btn-primary">
                Book now
              </Link>
            </div>
          </div>

          <div>
            <ServiceDirectory variant="overview" prices={dynamicPrices} />
          </div>
        </div>
      </section>

      {/* 3B. Interactive treatment matcher */}
      <TreatmentMatcher prices={dynamicPrices} />

      {/* 4. How booking works */}
      <section className={styles.bookingSection} aria-labelledby="booking-heading">
        <div className={`container ${styles.bookingGrid}`}>
          <div className={styles.bookingIntro}>
            <SteamCurl tone="pink" size="md" />
            <p className={styles.darkEyebrow}>Appointments</p>
            <h2 id="booking-heading" className={styles.sectionHeading}>
              How booking works
            </h2>
            <p style={{ opacity: 0.9 }}>
              Choose your treatments and pick a live opening in{" "}
              {SITE_CONFIG.timezoneLabel} ({SITE_CONFIG.timezone}). No account
              needed.
            </p>
            <div style={{ paddingTop: "0.5rem" }}>
              <Link href="/book" className="btn btn-cream">
                Book an appointment
              </Link>
            </div>
          </div>

          <ol className={styles.bookingSteps}>
            <li className={styles.stepItem}>
              <span className={styles.stepNumber} aria-hidden="true">
                01
              </span>
              <div>
                <h3 className={styles.stepTitle}>Pick your treatment</h3>
                <p className={styles.stepBody}>
                  Select one or more treatments and choose your preferred method
                  (such as wax or thread for brows and face) or lash style.
                </p>
              </div>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepNumber} aria-hidden="true">
                02
              </span>
              <div>
                <h3 className={styles.stepTitle}>Choose a live Melbourne time</h3>
                <p className={styles.stepBody}>
                  Pick an open date and start time in {SITE_CONFIG.timezoneLabel}.
                  We hold your slot while you enter your contact details.
                </p>
              </div>
            </li>
            <li className={styles.stepItem}>
              <span className={styles.stepNumber} aria-hidden="true">
                03
              </span>
              <div>
                <h3 className={styles.stepTitle}>Confirm &amp; add to calendar</h3>
                <p className={styles.stepBody}>
                  Book straight away as a guest or sign in with Google to track
                  visits, reschedule online, and add bookings directly to your
                  iPhone or Google Calendar.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      {/* 4B. Salon FAQ & pre-visit guide */}
      <SalonFaqAccordion />

      {/* 5. Location & opening hours */}
      <section className={styles.visitSection} aria-labelledby="visit-heading">
        <div className={`container ${styles.visitGrid}`}>
          <div className={styles.visitLeft}>
            <p className={styles.sectionEyebrow}>Visit us</p>
            <h2 id="visit-heading" className={styles.sectionHeading}>
              Melbourne location &amp; hours
            </h2>
            <address className={styles.addressBlock}>
              <strong>{SITE_CONFIG.name}</strong>
              <span>Melbourne CBD · VIC 3000</span>
              <span>Central Melbourne · Exact address shared with booking confirmation</span>
            </address>
            <MelbourneMapCard />
          </div>

          <div className={styles.visitRight}>
            <div>
              <h3 className={styles.hoursHeading}>Opening hours</h3>
            </div>
            <OpeningHoursList
              surface="cream"
              hours={openingHoursData.hours}
              timezoneLabel={openingHoursData.timezoneLabel}
              showPlaceholderNote={!openingHoursData.isLiveFromDb}
            />
            <div className={styles.directContact}>
              <p>
                Phone:{" "}
                <a href={SITE_CONFIG.contact.phoneHref}>
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p>
                Email:{" "}
                <a href={`mailto:${SITE_CONFIG.contact.email}`}>
                  {SITE_CONFIG.contact.email}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Contact prompt */}
      <section className={styles.contactBand} aria-labelledby="contact-band-heading">
        <div className={`container ${styles.contactBandGrid}`}>
          <div className={styles.contactBandCopy}>
            <p className={styles.darkEyebrow}>Questions before booking</p>
            <h2 id="contact-band-heading" className={styles.sectionHeading}>
              Need help picking a facial or brow treatment?
            </h2>
            <p style={{ opacity: 0.9 }}>
              Send us a quick note about skin sensitivities, allergies or which
              appointment length suits best.
            </p>
          </div>
          <div className={styles.contactBandActions}>
            <Link href="/contact" className="btn btn-cream">
              Contact the salon
            </Link>
            <Link href="/book" className="btn btn-primary">
              Book now
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
