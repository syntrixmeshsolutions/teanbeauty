import { ContactForm } from "@/components/ContactForm";
import { OpeningHoursList } from "@/components/OpeningHoursList";
import { PhotoPlaceholder } from "@/components/PhotoPlaceholder";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";
import styles from "./page.module.css";

export const metadata = buildPageMetadata({
  title: "Contact & Location",
  description:
    "Contact Tea N Beauty in Melbourne. View salon placeholder address, phone, email, opening hours in Melbourne time, and send an enquiry.",
  path: "/contact",
});

export default function ContactPage() {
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
                <span>{SITE_CONFIG.contact.fullAddress} (placeholder)</span>
                <span>{SITE_CONFIG.contact.landmarkNote}</span>
              </address>
              <p>
                Phone (placeholder):{" "}
                <a href={SITE_CONFIG.contact.phoneHref} className={styles.contactLink}>
                  {SITE_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p>
                Email (placeholder):{" "}
                <a href={`mailto:${SITE_CONFIG.contact.email}`} className={styles.contactLink}>
                  {SITE_CONFIG.contact.email}
                </a>
              </p>
            </div>

            <div className={styles.infoCard}>
              <h2 className={styles.cardHeading}>Opening hours</h2>
              <OpeningHoursList surface="cream" />
            </div>

            <PhotoPlaceholder
              tone="cream"
              ratio="landscape"
              tag="Map placeholder"
              label="Location map or street photo here"
              note="Replace with Google Map embed or salon exterior photo once address is confirmed"
            />
          </div>

          <div className={styles.formCol}>
            <h2 className={styles.cardHeading}>Send an enquiry</h2>
            <p>
              Fill in your details below to prepare an enquiry note. Direct
              email/booking submission will connect in Phase 2.
            </p>
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}

