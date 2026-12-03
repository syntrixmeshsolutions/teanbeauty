"use client";

import { useState } from "react";
import { wallClockToUtcMs } from "@/lib/booking/availability";
import { DEFAULT_TIMEZONE, formatPriceAud } from "@/lib/melbourne-time";
import type { AdminBooking, AdminService, BookingStatus } from "@/lib/admin/types";
import styles from "./BookingModals.module.css";

interface EditBookingModalProps {
  open: boolean;
  booking: AdminBooking | null;
  services: AdminService[];
  onClose: () => void;
  onSuccess: (updatedBooking: AdminBooking) => void;
}

export function EditBookingModal({
  open,
  booking,
  services,
  onClose,
  onSuccess,
}: EditBookingModalProps) {
  if (!open || !booking) return null;

  return (
    <EditBookingModalInner
      booking={booking}
      services={services}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function EditBookingModalInner({
  booking,
  services,
  onClose,
  onSuccess,
}: {
  booking: AdminBooking;
  services: AdminService[];
  onClose: () => void;
  onSuccess: (updatedBooking: AdminBooking) => void;
}) {
  const [customerName, setCustomerName] = useState(booking.guest_name || "");
  const [customerMobile, setCustomerMobile] = useState(booking.guest_mobile || "");
  const [customerEmail, setCustomerEmail] = useState(booking.guest_email || "");
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [notes, setNotes] = useState(booking.notes || "");
  const [totalDollars, setTotalDollars] = useState(
    (booking.total_cents / 100).toFixed(2)
  );

  // Extract Melbourne Date & Time from start_at ISO
  const [dateStr, setDateStr] = useState(() => {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Australia/Melbourne",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(booking.start_at));
  });

  const [timeStr, setTimeStr] = useState(() => {
    const parts = new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Melbourne",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(booking.start_at));
    const h = parts.find((p) => p.type === "hour")?.value ?? "10";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
  });

  const [selectedServiceId, setSelectedServiceId] = useState(
    booking.items[0]?.service_id || services[0]?.id || ""
  );
  const [selectedOptionId, setSelectedOptionId] = useState(
    booking.items[0]?.option_id || ""
  );

  const [adminOverride, setAdminOverride] = useState(Boolean(booking.admin_override));

  // Safety checks
  const sc = booking.safety_check;
  const [allergies, setAllergies] = useState(sc?.allergies || "");
  const [skinConditions, setSkinConditions] = useState(sc?.skin_conditions || "");
  const [pregnancy, setPregnancy] = useState(sc?.pregnancy || "");
  const [recentTreatments, setRecentTreatments] = useState(sc?.recent_treatments || "");
  const [otherNotes, setOtherNotes] = useState(sc?.other_notes || "");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentService = services.find((s) => s.id === selectedServiceId) || services[0];
  const currentOptions = currentService?.options || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setErrorMessage("Please enter the customer name.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const startMs = wallClockToUtcMs(dateStr, timeStr, DEFAULT_TIMEZONE);
      const startAt = new Date(startMs).toISOString();
      const parsedDollars = parseFloat(totalDollars);
      const totalCents = isNaN(parsedDollars)
        ? booking.total_cents
        : Math.round(parsedDollars * 100);

      const payload = {
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim() || null,
        customerEmail: customerEmail.trim() || null,
        status,
        notes: notes.trim() || null,
        startAt,
        totalCents,
        adminOverride,
        items: [
          {
            serviceId: currentService.id,
            optionId: selectedOptionId || null,
          },
        ],
        safetyCheck: {
          allergies: allergies.trim() || null,
          skinConditions: skinConditions.trim() || null,
          pregnancy: pregnancy.trim() || null,
          recentTreatments: recentTreatments.trim() || null,
          otherNotes: otherNotes.trim() || null,
          confirmedAccurate: true,
        },
      };

      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to update booking.");
        setSubmitting(false);
        return;
      }

      onSuccess(data.booking);
    } catch (err) {
      console.error(err);
      setErrorMessage("Network error updating booking.");
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Edit Booking {booking.reference}</h2>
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
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Email Address</label>
              <input
                type="email"
                className={styles.input}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
              />
            </div>
          </div>

          {/* Status & Price Override */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Booking Status</label>
              <select
                className={styles.select}
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
              >
                <option value="confirmed">Confirmed</option>
                <option value="held">Held</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
                <option value="no_show">No-Show</option>
              </select>
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Total Price ($ AUD)</label>
              <input
                type="number"
                step="0.50"
                min="0"
                className={styles.input}
                value={totalDollars}
                onChange={(e) => setTotalDollars(e.target.value)}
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

          {/* Service & Option */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Service</label>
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
                <label className={styles.label}>Option</label>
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

          {/* Notes */}
          <div className={styles.formField}>
            <label className={styles.label}>Notes</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {/* Safety Check Fields */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Allergies</label>
              <input
                type="text"
                className={styles.input}
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Skin Conditions / Sensitivities</label>
              <input
                type="text"
                className={styles.input}
                value={skinConditions}
                onChange={(e) => setSkinConditions(e.target.value)}
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Pregnancy</label>
              <input
                type="text"
                className={styles.input}
                value={pregnancy}
                onChange={(e) => setPregnancy(e.target.value)}
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.label}>Recent Treatments</label>
              <input
                type="text"
                className={styles.input}
                value={recentTreatments}
                onChange={(e) => setRecentTreatments(e.target.value)}
              />
            </div>
            <div className={`${styles.formField} ${styles.fullWidth}`}>
              <label className={styles.label}>Other Medical / Safety Notes</label>
              <input
                type="text"
                className={styles.input}
                value={otherNotes}
                onChange={(e) => setOtherNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Availability Override */}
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
              Warning: Overriding allows this booking to overlap with an existing booking or bypass the buffer time.
            </div>
          </div>

          <div className={styles.modalFooter}>
            <button type="button" onClick={onClose} className={styles.cancelBtn}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={styles.submitBtn}>
              {submitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
