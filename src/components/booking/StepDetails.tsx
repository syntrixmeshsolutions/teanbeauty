"use client";

import Link from "next/link";
import { useEffect, useRef, type FormEvent } from "react";
import { formatAudPrice, formatMelbourneDateTime } from "@/lib/melbourne-time";
import styles from "./BookingFlow.module.css";

export interface GuestDetailsFormState {
  name: string;
  mobile: string;
  email: string;
  notes: string;
  acceptedPolicies: boolean;
  tnb_hp_note: string; // neutral honeypot
}

export interface GuestDetailsErrors {
  name?: string;
  mobile?: string;
  email?: string;
  notes?: string;
  acceptedPolicies?: string;
}

interface ReviewItem {
  key: string;
  name: string;
  optionLabel?: string;
  priceCents: number | null;
}

interface StepDetailsProps {
  values: GuestDetailsFormState;
  errors: GuestDetailsErrors;
  errorFocusTick: number;
  submitError: string | null;
  submitting: boolean;
  reviewItems: ReviewItem[];
  startAtIso: string;
  timezone: string;
  durationLabel: string;
  totalCents: number | null;
  staffName: string;
  matchedStylist?: boolean;
  onChange: (patch: Partial<GuestDetailsFormState>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
}

export function StepDetails({
  values,
  errors,
  errorFocusTick,
  submitError,
  submitting,
  reviewItems,
  startAtIso,
  timezone,
  durationLabel,
  totalCents,
  staffName,
  matchedStylist = false,
  onChange,
  onSubmit,
  onBack,
}: StepDetailsProps) {
  const nameRef = useRef<HTMLInputElement | null>(null);
  const mobileRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const policiesRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (errorFocusTick === 0) return;
    if (errors.name) {
      nameRef.current?.focus();
    } else if (errors.mobile) {
      mobileRef.current?.focus();
    } else if (errors.email) {
      emailRef.current?.focus();
    } else if (errors.notes) {
      notesRef.current?.focus();
    } else if (errors.acceptedPolicies) {
      policiesRef.current?.focus();
    }
  }, [errorFocusTick, errors]);

  return (
    <form className={styles.mainCol} onSubmit={onSubmit} noValidate>
      <div className={styles.formCard}>
        <p className={styles.stepSubcopy}>
          No account is needed to book today. A customer login option for
          managing visits online is coming soon.
        </p>

        {/* Off-screen neutral honeypot (never display:none, neutral name so autofill ignores it) */}
        <div className={styles.honeypot} aria-hidden="true">
          <label htmlFor="tnb-hp-field">Leave blank</label>
          <input
            id="tnb-hp-field"
            name="tnb_hp_note"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={values.tnb_hp_note}
            onChange={(e) => onChange({ tnb_hp_note: e.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="booking-name" className={styles.label}>
            Full name <span className={styles.req}>*</span>
          </label>
          <input
            ref={nameRef}
            id="booking-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            className={styles.input}
            value={values.name}
            onChange={(e) => onChange({ name: e.target.value })}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "booking-name-error" : undefined}
          />
          {errors.name ? (
            <p id="booking-name-error" className={styles.fieldError} role="alert">
              {errors.name}
            </p>
          ) : null}
        </div>

        <div className={styles.fieldRowTwo}>
          <div className={styles.field}>
            <label htmlFor="booking-mobile" className={styles.label}>
              Australian mobile <span className={styles.req}>*</span>
            </label>
            <input
              ref={mobileRef}
              id="booking-mobile"
              name="mobile"
              type="tel"
              autoComplete="tel"
              placeholder="0412 345 678"
              required
              className={styles.input}
              value={values.mobile}
              onChange={(e) => onChange({ mobile: e.target.value })}
              aria-invalid={Boolean(errors.mobile)}
              aria-describedby={errors.mobile ? "booking-mobile-error" : undefined}
            />
            {errors.mobile ? (
              <p id="booking-mobile-error" className={styles.fieldError} role="alert">
                {errors.mobile}
              </p>
            ) : null}
          </div>

          <div className={styles.field}>
            <label htmlFor="booking-email" className={styles.label}>
              Email <span className={styles.req}>*</span>
            </label>
            <input
              ref={emailRef}
              id="booking-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className={styles.input}
              value={values.email}
              onChange={(e) => onChange({ email: e.target.value })}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "booking-email-error" : undefined}
            />
            {errors.email ? (
              <p id="booking-email-error" className={styles.fieldError} role="alert">
                {errors.email}
              </p>
            ) : null}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="booking-notes" className={styles.label}>
            Notes for your appointment (optional)
          </label>
          <textarea
            ref={notesRef}
            id="booking-notes"
            name="notes"
            className={styles.textarea}
            placeholder="Anything helpful for your therapist to know before you arrive."
            value={values.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            aria-invalid={Boolean(errors.notes)}
            aria-describedby={errors.notes ? "booking-notes-error" : undefined}
          />
          {errors.notes ? (
            <p id="booking-notes-error" className={styles.fieldError} role="alert">
              {errors.notes}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.reviewBox} aria-label="Booking review">
        <h3 style={{ fontSize: "1.35rem" }}>Review your appointment</h3>
        <ul className={styles.reviewList}>
          {reviewItems.map((item) => (
            <li key={item.key} className={styles.reviewRow}>
              <span>
                {item.name}
                {item.optionLabel ? ` (${item.optionLabel})` : ""}
              </span>
              <strong>{formatAudPrice(item.priceCents)}</strong>
            </li>
          ))}
        </ul>
        <div className={styles.summaryMeta}>
          <div className={styles.summaryRow}>
            <span>Stylist</span>
            <strong>
              With {staffName}
              {matchedStylist ? (
                <span
                  style={{
                    display: "block",
                    fontSize: "0.82rem",
                    fontWeight: 400,
                    opacity: 0.85,
                  }}
                >
                  (Matched based on availability)
                </span>
              ) : null}
            </strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Date &amp; time</span>
            <strong>
              {formatMelbourneDateTime(startAtIso, timezone)} (Melbourne time)
            </strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Duration</span>
            <span>{durationLabel}</span>
          </div>
          <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
            <span>Total</span>
            <span>{formatAudPrice(totalCents)}</span>
          </div>
        </div>

        <label className={styles.checkboxRow}>
          <input
            ref={policiesRef}
            id="booking-accept-policies"
            type="checkbox"
            checked={values.acceptedPolicies}
            onChange={(e) => onChange({ acceptedPolicies: e.target.checked })}
            aria-invalid={Boolean(errors.acceptedPolicies)}
            aria-describedby={
              errors.acceptedPolicies ? "booking-policies-error" : undefined
            }
          />
          <span>
            I accept the{" "}
            <Link href="/refund-and-cancellation-policy" target="_blank">
              Refund &amp; Cancellation Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms-and-conditions" target="_blank">
              Terms &amp; Conditions
            </Link>{" "}
            <span className={styles.req}>*</span>
          </span>
        </label>
        {errors.acceptedPolicies ? (
          <p id="booking-policies-error" className={styles.fieldError} role="alert">
            {errors.acceptedPolicies}
          </p>
        ) : null}
      </div>

      {submitError ? (
        <div className={`${styles.alertBanner} ${styles.alertError}`} role="alert">
          <span>{submitError}</span>
        </div>
      ) : null}

      <div className={styles.stepActions}>
        <button
          type="button"
          className="btn btn-outline-charcoal"
          onClick={onBack}
          disabled={submitting}
        >
          Back
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Confirming..." : "Confirm booking"}
        </button>
      </div>
    </form>
  );
}
