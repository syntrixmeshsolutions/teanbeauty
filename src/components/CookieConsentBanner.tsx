"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  CONSENT_SSR_SENTINEL,
  getConsentServerSnapshot,
  getConsentSnapshot,
  parseConsentString,
  saveStoredConsent,
  subscribeConsent,
} from "@/lib/consent";
import styles from "./CookieConsentBanner.module.css";

export function CookieConsentBanner() {
  const rawConsent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getConsentServerSnapshot
  );

  // Hide during SSR/hydration and whenever a saved preference already exists
  if (rawConsent === CONSENT_SSR_SENTINEL || parseConsentString(rawConsent) !== null) {
    return null;
  }

  const handleChoice = (analytics: boolean, marketing: boolean) => {
    saveStoredConsent({ analytics, marketing });
  };

  return (
    <aside
      className={styles.banner}
      role="region"
      aria-label="Cookie preferences"
    >
      <p className={styles.title}>Cookie choices</p>
      <p className={styles.copy}>
        We use strictly necessary cookies for site operation. Optional analytics
        and marketing cookies stay off unless you choose to enable them.
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={`btn btn-primary ${styles.btnCompact}`}
          onClick={() => handleChoice(true, true)}
        >
          Accept all
        </button>
        <button
          type="button"
          className={`btn btn-outline-cream ${styles.btnCompact}`}
          onClick={() => handleChoice(false, false)}
        >
          Necessary only
        </button>
        <Link href="/cookie-settings" className={styles.settingsLink}>
          Cookie settings
        </Link>
      </div>
    </aside>
  );
}
