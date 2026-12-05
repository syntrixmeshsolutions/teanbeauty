import { ContactForm } from "@/components/ContactForm";
import { MelbourneMapCard } from "@/components/MelbourneMapCard";
import { OpeningHoursList } from "@/components/OpeningHoursList";
import { SITE_CONFIG } from "@/config/site";
import { loadPublicOpeningHours } from "@/lib/booking/hours";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const revalidate = 60;

export const metadata = buildPageMetadata({
  title: "Contact & Location",
  description:
    "Contact Tea N Beauty in Melbourne. View salon location, phone, email, opening hours in Melbourne time, and send an enquiry.",
  path: "/contact",
});

export default async function ContactPage() {
  const openingHoursData = await loadPublicOpeningHours();
  return (
    <>
      <section className={styles.hero} aria-labelledby="contact-page-heading">
        <div className="container">
          <p className={styles.eyebrow}>Get in touch</p>
          <h1 id="contact-page-heading" className={styles.title}>
            Contact Tea N Beauty
          </h1>
          <p className={styles.lead}>
            Questions about brow options, lash styles, skin sensitivities or
            upcoming appointments? Reach us directly below.
          </p>
        </div>
      </section>

      <section className={styles.mainSection} aria-labelledby="contact-details-heading">
        <div className={`container ${styles.grid}`}>
          <div className={styles.infoCol}>
            <div className={styles.infoCard}>
              <h2 id="contact-details-heading" className={styles.cardHeading}>
                Salon details
              </h2>
              <address className={styles.address}>
                <strong>{SITE_CONFIG.name}</strong>
                <span>Melbourne CBD · VIC 3000</span>
                <span>Central Melbourne · Exact address shared with booking confirmation</span>
              </address>
              <p>
                Phone:{" "}
                <a href={SITE_CONFIG.contact.phoneHref} className={styles.contactLink}>
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p>
                Email:{" "}
                <a href={`mailto:${SITE_CONFIG.contact.email}`} className={styles.contactLink}>
                  {SITE_CONFIG.contact.email}
                </a>
              </p>
            </div>

            <div className={styles.infoCard}>
              <h2 className={styles.cardHeading}>Opening hours</h2>
              <OpeningHoursList
                surface="cream"
                hours={openingHoursData.hours}
                timezoneLabel={openingHoursData.timezoneLabel}
                showPlaceholderNote={!openingHoursData.isLiveFromDb}
              />
            </div>

            <MelbourneMapCard />
          </div>

          <div className={styles.formCol}>
            <h2 className={styles.cardHeading}>Send an enquiry</h2>
            <p>
              Fill in your details below to prepare an email enquiry, or head
              straight to online booking if you already know your treatment.
            </p>
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}

