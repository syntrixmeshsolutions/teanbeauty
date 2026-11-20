import Image from "next/image";
import Link from "next/link";
import { LEGAL_NAV_LINKS, MAIN_NAV_LINKS, SITE_CONFIG } from "@/config/site";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.grid}>
          <div className={styles.brandCol}>
            <Link href="/" aria-label="Tea N Beauty — Home" style={{ width: "fit-content" }}>
              <Image
                src={SITE_CONFIG.logo.src}
                alt={SITE_CONFIG.logo.alt}
                width={SITE_CONFIG.logo.width}
                height={SITE_CONFIG.logo.height}
                className={styles.logo}
              />
            </Link>
            <p className={styles.tagline}>{SITE_CONFIG.tagline}</p>

            <address className={styles.address}>
              <span>{SITE_CONFIG.contact.fullAddress} (placeholder)</span>
              <a href={SITE_CONFIG.contact.phoneHref}>{SITE_CONFIG.contact.phoneDisplay}</a>
              <a href={`mailto:${SITE_CONFIG.contact.email}`}>{SITE_CONFIG.contact.email}</a>
            </address>

            <p className={styles.timezoneNote}>
              Tue–Fri 9:30 am – 6:00 pm (Thu until 8:00 pm) · Sat 9:00 am – 4:30 pm ·{" "}
              {SITE_CONFIG.timezoneLabel} (placeholder hours)
            </p>
          </div>

          <nav aria-label="Footer site links">
            <h2 className={styles.colHeading}>Salon</h2>
            <ul className={styles.linkList}>
              <li>
                <Link href="/">Home</Link>
              </li>
              {MAIN_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
              <li>
                <Link href="/book">Book now</Link>
              </li>
            </ul>
          </nav>

          <nav aria-label="Legal and policy links">
            <h2 className={styles.colHeading}>Policies &amp; Info</h2>
            <ul className={styles.linkList}>
              {LEGAL_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className={styles.bottomBar}>
          <p>
            © {year} {SITE_CONFIG.name}. Melbourne, Australia.
          </p>
          <p>
            {SITE_CONFIG.legal.registeredBusinessName} · {SITE_CONFIG.legal.abn}
          </p>
        </div>
      </div>
    </footer>
  );
}

