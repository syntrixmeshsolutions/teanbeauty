"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { buildGoogleCalendarUrl } from "@/lib/melbourne-time";
import styles from "./AddToCalendarButton.module.css";

interface AddToCalendarButtonProps {
  reference: string;
  startAtIso: string;
  endAtIso: string;
  summary: string;
  description: string;
  location: string;
  timezone: string;
}

const subscribeNoop = () => () => {};

function detectMobilePlatform(): "ios" | "android" | "desktop" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function AddToCalendarButton({
  reference,
  startAtIso,
  endAtIso,
  summary,
  description,
  location,
  timezone,
}: AddToCalendarButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const platform = useSyncExternalStore(
    subscribeNoop,
    detectMobilePlatform,
    () => "desktop" as const
  );
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const calendarParams = new URLSearchParams({
    ref: reference,
    start: startAtIso,
    end: endAtIso,
    summary,
    desc: description,
    loc: location,
    tz: timezone,
  });

  // Inline text/calendar URL so iOS Safari opens Apple Calendar sheet directly
  const appleCalendarUrl = `/api/booking/calendar?${calendarParams.toString()}`;
  const downloadIcsUrl = `/api/booking/calendar?${calendarParams.toString()}&dl=1`;
  const googleCalendarUrl = buildGoogleCalendarUrl({
    startAtIso,
    endAtIso,
    summary,
    description,
    location,
    timezone,
  });

  const primaryLabel =
    platform === "ios"
      ? "Add to iPhone Calendar"
      : platform === "android"
        ? "Add to Google Calendar"
        : "Add to calendar";

  const calendarIcon = (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );

  return (
    <div ref={wrapperRef} className={styles.wrapper}>
      {platform === "ios" ? (
        <a
          href={appleCalendarUrl}
          className={`btn btn-primary ${styles.primaryBtn}`}
        >
          {calendarIcon}
          <span>{primaryLabel}</span>
        </a>
      ) : platform === "android" ? (
        <a
          href={googleCalendarUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`btn btn-primary ${styles.primaryBtn}`}
        >
          {calendarIcon}
          <span>{primaryLabel}</span>
        </a>
      ) : (
        <button
          type="button"
          className={`btn btn-primary ${styles.primaryBtn}`}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {calendarIcon}
          <span>{primaryLabel}</span>
        </button>
      )}

      <button
        type="button"
        className={styles.splitToggleBtn}
        aria-label="Choose calendar app"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((prev) => !prev)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {menuOpen && (
        <div className={styles.menu} role="menu" aria-label="Calendar options">
          <div className={styles.menuHeader}>Open directly in</div>
          <a
            href={appleCalendarUrl}
            className={styles.menuItem}
            role="menuitem"
            onClick={() => setMenuOpen(false)}
          >
            <span>Apple Calendar</span>
            <span className={styles.menuTag}>iPhone / Mac</span>
          </a>
          <a
            href={googleCalendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.menuItem}
            role="menuitem"
            onClick={() => setMenuOpen(false)}
          >
            <span>Google Calendar</span>
            <span className={styles.menuTag}>Android / Web</span>
          </a>
          <a
            href={downloadIcsUrl}
            className={styles.menuItem}
            role="menuitem"
            onClick={() => setMenuOpen(false)}
          >
            <span>Download .ics file</span>
            <span className={styles.menuTag}>Outlook / Other</span>
          </a>
        </div>
      )}
    </div>
  );
}
