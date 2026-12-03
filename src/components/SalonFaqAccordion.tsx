"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "./SalonFaqAccordion.module.css";

const FAQS = [
  {
    q: "Should I pick warm wax or threading for brows and facial hair?",
    a: "Threading removes hair gently using cotton thread and is ideal if your skin is sensitive, prone to redness, or if you use active skincare like retinol or AHAs. Warm wax is ultra-fast and creates crisp edges. Both options cost the same and you can pick your preference right inside booking.",
  },
  {
    q: "What should I do before a lash lift, lash tint or lash extensions?",
    a: "Please arrive with completely clean eyes and lashes — free of waterproof mascara, eyeliner, and oily eye creams. Avoid curling your lashes on the day so your natural lash curl lifts evenly and adhesives bond cleanly.",
  },
  {
    q: "How does the complimentary tea ritual work?",
    a: "Every appointment is scheduled with quiet dedicated room time plus buffer gaps between guests. Feel free to step in 5 minutes before your slot for a warm cup of herbal tea so you never feel rushed straight from the street.",
  },
  {
    q: "Can I add my booking directly to my iPhone or Google Calendar?",
    a: "Yes. Right after confirming your booking — or anytime inside My Account — tap Add to Calendar. On iPhone and iPad it opens Apple Calendar directly with Melbourne time and a 1-hour reminder; on Android it opens Google Calendar prefilled.",
  },
  {
    q: "Can I change my appointment time or cancel online?",
    a: "Yes. Sign in with Google at Login using the same email you booked with, visit My Account, and you can reschedule or cancel free of charge up to 24 hours before your visit.",
  },
];

export function SalonFaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className={styles.section} aria-labelledby="faq-heading">
      <div className={`container ${styles.grid}`}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>Before you visit</p>
          <h2 id="faq-heading" className={styles.heading}>
            Good to know before your session
          </h2>
          <p style={{ opacity: 0.86 }}>
            Everything from skin sensitivity preparation to how iPhone calendar
            reminders and rescheduling work.
          </p>
          <div style={{ paddingTop: "0.35rem" }}>
            <Link href="/book" className="btn btn-primary">
              Ready to book
            </Link>
          </div>
        </div>

        <div className={styles.list}>
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q} className={styles.item}>
                <button
                  type="button"
                  className={styles.trigger}
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                >
                  <span>{item.q}</span>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`${styles.triggerIcon} ${isOpen ? styles.triggerIconOpen : ""}`}
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {isOpen && <div className={styles.answer}>{item.a}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
