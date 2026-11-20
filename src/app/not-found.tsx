import Link from "next/link";
import { SteamCurl } from "@/components/SteamCurl";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <section className={styles.section}>
      <div className="container">
        <div className={styles.inner}>
          <div className={styles.eyebrowRow}>
            <SteamCurl tone="pink" size="sm" />
            <p className={styles.eyebrow}>404 — Page not found</p>
          </div>
          <h1 className={styles.title}>We couldn&apos;t find that page.</h1>
          <p className={styles.copy}>
            The link may have moved or been typed incorrectly. You can head back
            to our home page, browse our treatment list, or check booking
            details.
          </p>
          <div className={styles.actions}>
            <Link href="/" className="btn btn-primary">
              Back to home
            </Link>
            <Link href="/services" className="btn btn-outline-cream">
              View services
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

