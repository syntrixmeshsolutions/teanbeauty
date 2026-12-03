"use client";

import { useState } from "react";
import { wallClockToUtcMs } from "@/lib/booking/availability";
import { DEFAULT_TIMEZONE, formatPriceAud, getTodayDateStr } from "@/lib/melbourne-time";
import type { AdminBooking, AdminService } from "@/lib/admin/types";
import styles from "./BookingModals.module.css";

interface CreateBookingModalProps {
  open: boolean;
  services: AdminService[];
  onClose: () => void;
  onSuccess: (booking: AdminBooking) => void;
}

export function CreateBookingModal({
  open,
  services,
  onClose,
  onSuccess,
}: CreateBookingModalProps) {
  if (!open) return null;

  return (
    <CreateBookingModalInner
      services={services}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function CreateBookingModalInner({
  services,
  onClose,
  onSuccess,
}: {
  services: AdminService[];
  onClose: () => void;
  onSuccess: (booking: AdminBooking) => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");

  const [dateStr, setDateStr] = useState(() => getTodayDateStr(DEFAULT_TIMEZONE));
  const [timeStr, setTimeStr] = useState("10:00");

  const [selectedServiceId, setSelectedServiceId] = useState(
    services[0]?.id || ""
  );
  const [selectedOptionId, setSelectedOptionId] = useState("");

  const [adminOverride, setAdminOverride] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [allergies, setAllergies] = useState("");
  const [skinConditions, setSkinConditions] = useState("");
  const [pregnancy, setPregnancy] = useState("");
  const [recentTreatments, setRecentTreatments] = useState("");
  const [otherNotes, setOtherNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentService = services.find((s) => s.id === selectedServiceId) || services[0];
  const currentOptions = currentService?.options || [];
  const selectedOption = currentOptions.find((o) => o.id === selectedOptionId);

  const durationMin =
    (currentService?.block_minutes || 30) + (selectedOption?.duration_adjustment_min || 0);
  const priceCents =
    (currentService?.price_cents || 0) + (selectedOption?.price_adjustment_cents || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setErrorMessage("Please enter the customer's name.");
      return;
    }
    if (!currentService) {
      setErrorMessage("Please select a service.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const startMs = wallClockToUtcMs(dateStr, timeStr, DEFAULT_TIMEZONE);
      const startAtIso = new Date(startMs).toISOString();

      const payload = {
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim() || null,
        customerEmail: customerEmail.trim() || null,
        notes: notes.trim() || null,
        startAt: startAtIso,
        items: [
          {
            serviceId: currentService.id,
            optionId: selectedOptionId || null,
          },
        ],
        adminOverride,
        safetyCheck:
          allergies || skinConditions || pregnancy || recentTreatments || otherNotes
            ? {
                allergies,
                skinConditions,
                pregnancy,
                recentTreatments,
                otherNotes,
                confirmedAccurate: true,
              }
            : null,
      };

      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to create booking.");
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
      onSuccess(data.booking);
    } catch (err) {
      console.error(err);
      setErrorMessage("Network error occurred while creating booking.");
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Create Salon Booking</h2>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalBody}>
          {errorMessage && <div className={styles.errorBanner}>{errorMessage}</div>}

          {/* Customer Details */}
          <div className={styles.formGrid}>
            <div className={`${styles.formField} ${styles.fullWidth}`}>
              <label className={styles.label}>Customer Name *</label>
              <input
                type="text"
                className={styles.input}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Sarah Jenkins (Walk-in or Phone)"
                required
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Mobile Number</label>
              <input
                type="tel"
                className={styles.input}
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
                placeholder="0400 000 000"
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Email Address</label>
              <input
                type="email"
                className={styles.input}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
              />
            </div>
          </div>

          {/* Schedule */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Date *</label>
              <input
                type="date"
                className={styles.input}
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Start Time *</label>
              <input
                type="time"
                step="900"
                className={styles.input}
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Service Selection */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Service *</label>
              <select
                className={styles.select}
                value={selectedServiceId}
                onChange={(e) => {
                  setSelectedServiceId(e.target.value);
                  setSelectedOptionId("");
                }}
              >
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} ({svc.block_minutes} min, {formatPriceAud(svc.price_cents)})
                  </option>
                ))}
              </select>
            </div>

            {currentOptions.length > 0 && (
              <div className={styles.formField}>
                <label className={styles.label}>Service Option</label>
                <select
                  className={styles.select}
                  value={selectedOptionId}
                  onChange={(e) => setSelectedOptionId(e.target.value)}
                >
                  <option value="">No Option Selected</option>
                  {currentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} (+{opt.duration_adjustment_min} min, +{formatPriceAud(opt.price_adjustment_cents)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Pricing & Duration Summary */}
          <div className={styles.summaryBadge}>
            <span>Duration: <strong>{durationMin} minutes</strong></span>
            <span>Estimated Total: <strong>{formatPriceAud(priceCents)}</strong></span>
          </div>

          {/* Notes */}
          <div className={styles.formField}>
            <label className={styles.label}>Booking / Customer Notes</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Phone booking, prefers gentle pressure, walk-in cash payment"
            />
          </div>

          {/* Optional Safety Check Form */}
          <div>
            <button
              type="button"
              className={styles.accordionHeader}
              onClick={() => setSafetyOpen(!safetyOpen)}
            >
              <span>Safety Check Answers (Optional for Admin)</span>
              <span>{safetyOpen ? "▲" : "▼"}</span>
            </button>

            {safetyOpen && (
              <div className={styles.formGrid} style={{ marginTop: "0.75rem" }}>
                <div className={styles.formField}>
                  <label className={styles.label}>Allergies</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="None or specific allergies"
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.label}>Skin Conditions / Sensitivities</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={skinConditions}
                    onChange={(e) => setSkinConditions(e.target.value)}
                    placeholder="None or eczema, sensitivity, etc."
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.label}>Pregnancy</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={pregnancy}
                    onChange={(e) => setPregnancy(e.target.value)}
                    placeholder="No or trimester"
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.label}>Recent Treatments</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={recentTreatments}
                    onChange={(e) => setRecentTreatments(e.target.value)}
                    placeholder="e.g. Laser, peeling, Botox, etc."
                  />
                </div>
                <div className={`${styles.formField} ${styles.fullWidth}`}>
                  <label className={styles.label}>Other Medical / Safety Notes</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={otherNotes}
                    onChange={(e) => setOtherNotes(e.target.value)}
                    placeholder="Additional details"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Admin Override Warning Callout */}
          <div className={styles.overrideWarningBox}>
            <label className={styles.overrideCheckboxLabel}>
              <input
                type="checkbox"
                className={styles.overrideCheckbox}
                checked={adminOverride}
                onChange={(e) => setAdminOverride(e.target.checked)}
              />
              <span>Override availability rule (allow overlap / bypass 10-minute buffer)</span>
            </label>
            <div className={styles.overrideWarningText}>
              Warning: Overriding allows scheduling even if the slot overlaps with an existing active booking or ignores the buffer. The database exclusion constraint will allow this specific booking to be saved.
            </div>
          </div>

          <div className={styles.modalFooter}>
            <button type="button" onClick={onClose} className={styles.cancelBtn}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={styles.submitBtn}>
              {submitting ? "Creating..." : "Create Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
