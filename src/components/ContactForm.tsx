"use client";

import { useState, type FormEvent } from "react";
import { SITE_CONFIG } from "@/config/site";
import { SERVICES } from "@/data/services";
import styles from "./ContactForm.module.css";

interface FormState {
  name: string;
  email: string;
  phone: string;
  service: string;
  message: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

const INITIAL_STATE: FormState = {
  name: "",
  email: "",
  phone: "",
  service: "",
  message: "",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactForm() {
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  const validate = (values: FormState): FormErrors => {
    const nextErrors: FormErrors = {};
    if (!values.name.trim()) {
      nextErrors.name = "Please enter your name.";
    }
    if (!values.email.trim()) {
      nextErrors.email = "Please enter your email address.";
    } else if (!EMAIL_PATTERN.test(values.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (values.message.trim().length < 10) {
      nextErrors.message = "Please write a brief note (at least 10 characters).";
    }
    return nextErrors;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate(form);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmittedName(form.name.trim());
    setForm(INITIAL_STATE);
  };

  if (submittedName) {
    return (
      <div className={styles.successBox} role="status" aria-live="polite">
        <h3 className={styles.successHeading}>Thanks, {submittedName}</h3>
        <p>
          Your enquiry details checked out cleanly. Online message sending is
          not active yet while we finish setting up our booking system, so
          please give us a quick ring or send an email directly in the meantime.
        </p>
        <div className={styles.successLinks}>
          <a href={SITE_CONFIG.contact.phoneHref}>{SITE_CONFIG.contact.phoneDisplay}</a>
          <a href={`mailto:${SITE_CONFIG.contact.email}`}>{SITE_CONFIG.contact.email}</a>
        </div>
        <div>
          <button
            type="button"
            className="btn btn-outline-cream"
            onClick={() => setSubmittedName(null)}
          >
            Write another note
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.rowTwo}>
        <div className={styles.field}>
          <label htmlFor="contact-name" className={styles.label}>
            Your name <span className={styles.requiredMark}>*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            className={styles.input}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "contact-name-error" : undefined}
          />
          {errors.name ? (
            <p id="contact-name-error" className={styles.errorText}>
              {errors.name}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="contact-email" className={styles.label}>
            Email <span className={styles.requiredMark}>*</span>
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className={styles.input}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "contact-email-error" : undefined}
          />
          {errors.email ? (
            <p id="contact-email-error" className={styles.errorText}>
              {errors.email}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.rowTwo}>
        <div className={styles.field}>
          <label htmlFor="contact-phone" className={styles.label}>
            Phone (optional)
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            className={styles.input}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="contact-service" className={styles.label}>
            Treatment interest (optional)
          </label>
          <select
            id="contact-service"
            name="service"
            className={styles.select}
            value={form.service}
            onChange={(e) => setForm({ ...form, service: e.target.value })}
          >
            <option value="">General question</option>
            {SERVICES.map((service) => (
              <option key={service.id} value={service.slug}>
                {service.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="contact-message" className={styles.label}>
          Message <span className={styles.requiredMark}>*</span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          className={styles.textarea}
          placeholder="Let us know your question or preferred days in Melbourne time."
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
        />
        {errors.message ? (
          <p id="contact-message-error" className={styles.errorText}>
            {errors.message}
          </p>
        ) : null}
      </div>

      <p className={styles.helperText}>
        Preview notice: this form checks your details in the browser only and
        does not send messages yet.
      </p>

      <div>
        <button type="submit" className="btn btn-primary">
          Check enquiry
        </button>
      </div>
    </form>
  );
}

