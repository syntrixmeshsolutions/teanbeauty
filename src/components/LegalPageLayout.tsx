import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_NAV_LINKS, SITE_CONFIG } from "@/config/site";
import styles from "./LegalPageLayout.module.css";

interface LegalPageLayoutProps {
  title: string;
  eyebrow?: string;
  currentPath: string;
  children: ReactNode;
}

export function LegalPageLayout({
  title,
  eyebrow = "Legal & Salon Policies",
  currentPath,
  children,
}: LegalPageLayoutProps) {
  return (
    <>
      <section className={styles.hero}>
        <div className="container">
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.updated}>Status: {SITE_CONFIG.legal.lastUpdated}</p>
        </div>
      </section>

      <section className={styles.bodySection}>
        <div className={`container ${styles.layout}`}>
          <div className={styles.content}>
            <aside className={styles.notice} aria-label="Client review reminder">
              <p className={styles.noticeTitle}>Draft for client review</p>
              <p>
                Please review and replace all bracketed business placeholders
                (registered legal entity name, ABN, registered address, and
                cutoff notice periods) before launching this website publicly.
              </p>
            </aside>
            {children}
          </div>

          <aside className={styles.sidebar} aria-label="Business details and policy navigation">
            <div className={styles.sideBox}>
              <h2 className={styles.sideHeading}>Business placeholders</h2>
              <p>{SITE_CONFIG.legal.registeredBusinessName}</p>
              <p>{SITE_CONFIG.legal.abn}</p>
              <p>{SITE_CONFIG.legal.registeredAddress}</p>
              <p>
                Email:{" "}
                <a href={`mailto:${SITE_CONFIG.legal.privacyEmail}`}>
                  {SITE_CONFIG.legal.privacyEmail}
                </a>
              </p>
            </div>

            <nav className={styles.sideBox} aria-label="All legal pages">
              <h2 className={styles.sideHeading}>All policies</h2>
              <ul className={styles.sideLinks}>
                {LEGAL_NAV_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={item.href === currentPath ? "page" : undefined}
                      style={
                        item.href === currentPath
                          ? { fontWeight: 700, color: "var(--color-pink-ink)" }
                          : undefined
                      }
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
      </section>
    </>
  );
}

