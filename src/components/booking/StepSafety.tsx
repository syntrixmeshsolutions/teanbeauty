"use client";

import styles from "./BookingFlow.module.css";

export type PatchTestAnswer = "yes" | "no" | "not_sure";

interface StepSafetyProps {
  allergyText: string;
  patchTest: PatchTestAnswer;
  safetyConsent: boolean;
  errorMessage: string | null;
  onChangeAllergyText: (value: string) => void;
  onChangePatchTest: (value: PatchTestAnswer) => void;
  onChangeSafetyConsent: (checked: boolean) => void;
}

export function StepSafety({
  allergyText,
  patchTest,
  safetyConsent,
  errorMessage,
  onChangeAllergyText,
  onChangePatchTest,
  onChangeSafetyConsent,
}: StepSafetyProps) {
  return (
    <div className={styles.formCard}>
      <div className={styles.noteCallout}>
        <p>
          One or more of your chosen treatments uses tint, henna, lamination
          solutions or lash adhesive. The salon may ask to complete a quick
          patch test first if you have sensitive skin or past reactions.
        </p>
      </div>

      <div className={styles.field}>
        <label htmlFor="booking-allergies" className={styles.label}>
          Any allergies or skin sensitivities? (optional)
        </label>
        <textarea
          id="booking-allergies"
          className={styles.textarea}
          placeholder="Let us know about any past reactions to tint, henna, adhesives, waxing or active skincare."
          value={allergyText}
          onChange={(e) => onChangeAllergyText(e.target.value)}
        />
      </div>

      <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
        <legend className={styles.label} style={{ marginBottom: "0.55rem" }}>
          Have you had a patch test before?
        </legend>
        <div className={styles.radioGroup}>
          {(
            [
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
              { value: "not_sure", label: "Not sure" },
            ] as const
          ).map((option) => (
            <label key={option.value} className={styles.radioOption}>
              <input
                type="radio"
                name="patchTest"
                value={option.value}
                checked={patchTest === option.value}
                onChange={() => onChangePatchTest(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className={styles.checkboxRow}>
        <input
          type="checkbox"
          checked={safetyConsent}
          onChange={(e) => onChangeSafetyConsent(e.target.checked)}
        />
        <span>
          I have read the information above and I&apos;m happy to proceed{" "}
          <span className={styles.req}>*</span>
        </span>
      </label>

      {errorMessage ? (
        <p className={styles.fieldError} role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

