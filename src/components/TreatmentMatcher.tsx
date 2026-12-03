"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatDuration,
  formatPrice,
  SERVICE_CATEGORIES,
  SERVICES,
  type ServiceCategory,
} from "@/data/services";
import styles from "./TreatmentMatcher.module.css";

interface TreatmentMatcherProps {
  prices?: Record<string, number | null>;
}

type DurationFilter = "all" | "quick" | "balanced" | "relaxing";

const PREP_NOTES: Record<ServiceCategory, string> = {
  Brows: "Choose warm wax or threading when you book. Shaped to match your natural arch.",
  Lashes: "Arrive eye-makeup free so lifts, tints and extensions bond cleanly and last longer.",
  "Face hair removal": "Available with gentle warm wax or precision threading depending on your skin.",
  Facials: "Pause active retinoids 48 hours beforehand. Includes calm skin analysis on arrival.",
  "Body waxing": "Low-temperature wax for smooth, comfortable hair removal with aftercare soothing lotion.",
};

export function TreatmentMatcher({ prices }: TreatmentMatcherProps) {
  const [focus, setFocus] = useState<ServiceCategory | "All">("Brows");
  const [durationFilter, setDurationFilter] = useState<DurationFilter>("all");

  const filtered = SERVICES.filter((svc) => {
    if (focus !== "All" && svc.category !== focus) return false;
    if (durationFilter === "quick") return svc.durationMax <= 15;
    if (durationFilter === "balanced") return svc.durationMax > 15 && svc.durationMax <= 45;
    if (durationFilter === "relaxing") return svc.durationMax > 45;
    return true;
  });

  const shown = filtered.slice(0, 6);

  return (
    <section className={styles.section} aria-labelledby="matcher-heading">
      <div className={`container ${styles.layout}`}>
        <div className={styles.header}>
          <p className={styles.eyebrow}>Treatment guide</p>
          <h2 id="matcher-heading" className={styles.heading}>
            Find the right treatment for your schedule
          </h2>
          <p className={styles.lead}>
            Not sure what fits into your day? Choose a focus area and how much
            time you have to preview options and jump straight to booking.
          </p>
        </div>

        <div className={styles.controlsBox}>
          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>1. What would you like to focus on?</span>
            <div className={styles.pillRow} role="group" aria-label="Treatment focus">
              <button
                type="button"
                className={`${styles.pill} ${focus === "All" ? styles.pillActive : ""}`}
                onClick={() => setFocus("All")}
              >
                All treatments
              </button>
              {SERVICE_CATEGORIES.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  className={`${styles.pill} ${focus === cat.category ? styles.pillActive : ""}`}
                  onClick={() => setFocus(cat.category)}
                >
                  {cat.category}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.controlGroup}>
            <span className={styles.controlLabel}>2. How much time do you have?</span>
            <div className={styles.pillRow} role="group" aria-label="Time available">
              <button
                type="button"
                className={`${styles.pill} ${durationFilter === "all" ? styles.pillActive : ""}`}
                onClick={() => setDurationFilter("all")}
              >
                Any length
              </button>
              <button
                type="button"
                className={`${styles.pill} ${durationFilter === "quick" ? styles.pillActive : ""}`}
                onClick={() => setDurationFilter("quick")}
              >
                Quick tidy (5–15 min)
              </button>
              <button
                type="button"
                className={`${styles.pill} ${durationFilter === "balanced" ? styles.pillActive : ""}`}
                onClick={() => setDurationFilter("balanced")}
              >
                Standard refresh (20–45 min)
              </button>
              <button
                type="button"
                className={`${styles.pill} ${durationFilter === "relaxing" ? styles.pillActive : ""}`}
                onClick={() => setDurationFilter("relaxing")}
              >
                Unhurried session (45+ min)
              </button>
            </div>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className={styles.emptyCard}>
            <p>
              No treatments match that exact length in {focus}. Reset the time
              filter to view all options.
            </p>
            <button
              type="button"
              className="btn btn-outline-charcoal"
              onClick={() => setDurationFilter("all")}
            >
              Show all {focus} timings
            </button>
          </div>
        ) : (
          <div className={styles.resultsGrid}>
            {shown.map((svc) => {
              const priceCents =
                prices && svc.slug in prices ? prices[svc.slug] : svc.priceCents;
              return (
                <article key={svc.id} className={styles.card}>
                  <div>
                    <div className={styles.cardCategory}>{svc.category}</div>
                    <h3 className={styles.cardTitle}>{svc.name}</h3>
                    <p className={styles.cardNote}>
                      {svc.description || PREP_NOTES[svc.category]}
                    </p>
                  </div>

                  <div className={styles.cardFooter}>
                    <div className={styles.cardMeta}>
                      <span>{formatDuration(svc)}</span>
                      <strong>{formatPrice(priceCents)}</strong>
                    </div>
                    <Link
                      href={`/book?service=${encodeURIComponent(svc.slug)}`}
                      className={styles.bookBtn}
                    >
                      Book now &rarr;
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
