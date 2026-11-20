"use client";

import type { BookingStaff } from "@/lib/booking/types";
import styles from "./BookingFlow.module.css";

interface StepStylistProps {
  staffList: BookingStaff[];
  selectedStaffId: string | null;
  loading: boolean;
  error: string | null;
  onSelectStylist: (staffId: string | null) => void;
  onRetry?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function StepStylist({
  staffList,
  selectedStaffId,
  loading,
  error,
  onSelectStylist,
  onRetry,
}: StepStylistProps) {
  if (loading) {
    return (
      <div className={styles.loadingBox} aria-busy="true">
        <span>Checking stylist availability...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.errorBox} role="alert">
        <p>{error}</p>
        {onRetry ? (
          <button
            type="button"
            className="btn btn-outline-charcoal"
            onClick={onRetry}
            style={{ marginTop: "0.5rem" }}
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  const isAnySelected = selectedStaffId === null;

  return (
    <div
      className={styles.stylistList}
      role="radiogroup"
      aria-label="Choose your stylist"
    >
      {/* Option 1: Any available stylist */}
      <button
        type="button"
        role="radio"
        aria-checked={isAnySelected}
        className={`${styles.stylistCard} ${
          isAnySelected ? styles.stylistCardSelected : ""
        }`}
        onClick={() => onSelectStylist(null)}
      >
        <span
          className={`${styles.stylistAvatar} ${styles.stylistAvatarAny}`}
          aria-hidden="true"
        >
          Any
        </span>
        <div className={styles.stylistInfo}>
          <span className={styles.stylistName}>Any available stylist</span>
          <span className={styles.stylistBio}>
            Quickest option, we&apos;ll match you with whoever is free at your
            time.
          </span>
        </div>
        <span className={styles.stylistRadioCircle} aria-hidden="true">
          {isAnySelected ? <span className={styles.stylistRadioDot} /> : null}
        </span>
      </button>

      {/* Individual stylists */}
      {staffList.map((stylist) => {
        const isSelected = selectedStaffId === stylist.id;
        const initials = getInitials(stylist.name);

        return (
          <button
            key={stylist.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            className={`${styles.stylistCard} ${
              isSelected ? styles.stylistCardSelected : ""
            }`}
            onClick={() => onSelectStylist(stylist.id)}
          >
            <span className={styles.stylistAvatar} aria-hidden="true">
              {initials}
            </span>
            <div className={styles.stylistInfo}>
              <span className={styles.stylistName}>{stylist.name}</span>
              {stylist.bio ? (
                <span className={styles.stylistBio}>{stylist.bio}</span>
              ) : null}
            </div>
            <span className={styles.stylistRadioCircle} aria-hidden="true">
              {isSelected ? <span className={styles.stylistRadioDot} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
