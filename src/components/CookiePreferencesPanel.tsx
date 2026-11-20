"use client";

import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_PREFERENCES,
  getConsentServerSnapshot,
  getConsentSnapshot,
  parseConsentString,
  saveStoredConsent,
  subscribeConsent,
} from "@/lib/consent";
import styles from "./CookiePreferencesPanel.module.css";

export function CookiePreferencesPanel() {
  const rawConsent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getConsentServerSnapshot
  );
  const stored = parseConsentString(rawConsent);

  const [draftAnalytics, setDraftAnalytics] = useState<boolean | null>(null);
  const [draftMarketing, setDraftMarketing] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const analytics = draftAnalytics ?? stored?.analytics ?? DEFAULT_PREFERENCES.analytics;
  const marketing = draftMarketing ?? stored?.marketing ?? DEFAULT_PREFERENCES.marketing;

  const persist = (nextAnalytics: boolean, nextMarketing: boolean, message: string) => {
    saveStoredConsent({
      analytics: nextAnalytics,
      marketing: nextMarketing,
    });
    setDraftAnalytics(null);
    setDraftMarketing(null);
    setStatusMessage(message);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.group}>
        <div className={styles.row}>
          <div>
            <h2 className={styles.title}>Strictly necessary cookies</h2>
            <p className={styles.description}>
              Required for page navigation, security, and remembering the cookie
              preferences you set on this page. These cannot be switched off.
            </p>
          </div>
          <span className={styles.badge}>Always active</span>
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.row}>
          <div>
            <h2 className={styles.title}>Analytics cookies</h2>
            <p className={styles.description}>
              Helps us see which treatment pages are most visited so we can keep
              our service menu clear. No analytics scripts are active in Phase 1.
            </p>
          </div>
          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={analytics}
              onChange={(event) => setDraftAnalytics(event.target.checked)}
            />
            <span>{analytics ? "Enabled" : "Off"}</span>
          </label>
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.row}>
          <div>
            <h2 className={styles.title}>Marketing cookies</h2>
            <p className={styles.description}>
              Used only if promotional campaigns or embedded third-party tools are
              added in future. Off by default.
            </p>
          </div>
          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={marketing}
              onChange={(event) => setDraftMarketing(event.target.checked)}
            />
            <span>{marketing ? "Enabled" : "Off"}</span>
          </label>
        </div>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            persist(
              analytics,
              marketing,
              "Your cookie preferences have been saved on this browser."
            )
          }
        >
          Save preferences
        </button>
        <button
          type="button"
          className="btn btn-outline-charcoal"
          onClick={() =>
            persist(
              true,
              true,
              "All cookie categories have been enabled and saved."
            )
          }
        >
          Accept all
        </button>
        <button
          type="button"
          className="btn btn-outline-charcoal"
          onClick={() =>
            persist(
              false,
              false,
              "Only strictly necessary cookies are enabled."
            )
          }
        >
          Necessary only
        </button>
      </div>

      {statusMessage || stored?.updatedAt ? (
        <p className={styles.status} role="status" aria-live="polite">
          {statusMessage || "Saved preference is active on this device."}
        </p>
      ) : null}
    </div>
  );
}
