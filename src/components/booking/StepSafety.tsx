"use client";

import type { SafetyCheckAnswers } from "@/lib/booking/types";
import styles from "./BookingFlow.module.css";

interface StepSafetyProps {
  values: SafetyCheckAnswers;
  errorMessage: string | null;
  onChange: (patch: Partial<SafetyCheckAnswers>) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function StepSafety({
  values,
  errorMessage,
  onChange,
  onContinue,
  onBack,
}: StepSafetyProps) {
  return (
    <div className={styles.formCard}>
      <div className={styles.noteCallout}>
        <p>
          Your safety and comfort come first. Please let us know about any allergies,
          sensitivities or recent treatments so we can prepare the safest care for you.
        </p>
      </div>

      <div className={styles.field}>
        <label htmlFor="safety-allergies" className={styles.label}>
          Allergies (optional)
        </label>
        <textarea
          id="safety-allergies"
          name="allergies"
          className={styles.textarea}
          rows={2}
          placeholder="e.g. Reactions to tint, henna, lash adhesive, latex, or topical products."
          value={values.allergies}
          onChange={(e) => onChange({ allergies: e.target.value })}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="safety-skin-conditions" className={styles.label}>
          Skin conditions or sensitivities (optional)
        </label>
        <textarea
          id="safety-skin-conditions"
          name="skinConditions"
          className={styles.textarea}
          rows={2}
          placeholder="e.g. Sensitive skin, eczema, psoriasis, dermatitis, active breakouts, or sunburn."
          value={values.skinConditions}
          onChange={(e) => onChange({ skinConditions: e.target.value })}
        />
      </div>

      <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.25rem 0" }}>
        <legend className={styles.label} style={{ marginBottom: "0.55rem" }}>
          Are you currently pregnant or nursing?
        </legend>
        <div className={styles.radioGroup}>
          <label className={styles.radioOption}>
            <input
              type="radio"
              name="pregnancy"
              value="no"
              checked={values.pregnancy === "no"}
              onChange={() => onChange({ pregnancy: "no" })}
            />
            <span>No</span>
          </label>
          <label className={styles.radioOption}>
            <input
              type="radio"
              name="pregnancy"
              value="yes"
              checked={values.pregnancy === "yes"}
              onChange={() => onChange({ pregnancy: "yes" })}
            />
            <span>Yes</span>
          </label>
        </div>
      </fieldset>

      <div className={styles.field}>
        <label htmlFor="safety-recent-treatments" className={styles.label}>
          Recent treatments or procedures (optional)
        </label>
        <textarea
          id="safety-recent-treatments"
          name="recentTreatments"
          className={styles.textarea}
          rows={2}
          placeholder="e.g. Chemical peel, laser, microdermabrasion, cosmetic injectables, or retinol in the past 2 weeks."
          value={values.recentTreatments}
          onChange={(e) => onChange({ recentTreatments: e.target.value })}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="safety-other-notes" className={styles.label}>
          Any other health notes (optional)
        </label>
        <textarea
          id="safety-other-notes"
          name="otherNotes"
          className={styles.textarea}
          rows={2}
          placeholder="Anything else you would like your therapist to know before your appointment."
          value={values.otherNotes}
          onChange={(e) => onChange({ otherNotes: e.target.value })}
        />
      </div>

      <label className={styles.checkboxRow} style={{ marginTop: "1rem" }}>
        <input
          type="checkbox"
          id="safety-confirmed-accurate"
          checked={values.confirmedAccurate}
          onChange={(e) => onChange({ confirmedAccurate: e.target.checked })}
          aria-describedby={errorMessage ? "safety-error-msg" : undefined}
        />
        <span>
          I confirm the above is accurate <span className={styles.req}>*</span>
        </span>
      </label>

      {errorMessage ? (
        <p id="safety-error-msg" className={styles.fieldError} role="alert" style={{ marginTop: "0.5rem" }}>
          {errorMessage}
        </p>
      ) : null}

      <div className={styles.stepActions} style={{ marginTop: "1.75rem" }}>
        <button type="button" className="btn btn-outline-charcoal" onClick={onBack}>
          Back
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onContinue}
          disabled={!values.confirmedAccurate}
        >
          Continue to your details
        </button>
      </div>
    </div>
  );
}
