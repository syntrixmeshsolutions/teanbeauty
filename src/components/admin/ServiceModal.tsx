"use client";

import { useState } from "react";
import { formatPriceAud } from "@/lib/melbourne-time";
import type { AdminService, ServiceCategory, ServiceOption } from "@/lib/admin/types";
import styles from "./BookingModals.module.css";

interface ServiceModalProps {
  open: boolean;
  service: AdminService | null; // null = Add, object = Edit
  categories: ServiceCategory[];
  onClose: () => void;
  onSuccess: (savedService: AdminService) => void;
  onOptionsChange?: (serviceId: string, options: ServiceOption[]) => void;
}

export function ServiceModal({
  open,
  service,
  categories,
  onClose,
  onSuccess,
  onOptionsChange,
}: ServiceModalProps) {
  if (!open) return null;

  return (
    <ServiceModalInner
      service={service}
      categories={categories}
      onClose={onClose}
      onSuccess={onSuccess}
      onOptionsChange={onOptionsChange}
    />
  );
}

function ServiceModalInner({
  service,
  categories,
  onClose,
  onSuccess,
  onOptionsChange,
}: {
  service: AdminService | null;
  categories: ServiceCategory[];
  onClose: () => void;
  onSuccess: (savedService: AdminService) => void;
  onOptionsChange?: (serviceId: string, options: ServiceOption[]) => void;
}) {
  const isEdit = Boolean(service);

  const [name, setName] = useState(service?.name || "");
  const [slug, setSlug] = useState(service?.slug || "");
  const [categoryId, setCategoryId] = useState(
    service?.category_id || categories[0]?.id || ""
  );
  const [description, setDescription] = useState(service?.description || "");
  const [dollars, setDollars] = useState(
    service?.price_cents ? (service.price_cents / 100).toFixed(2) : ""
  );
  const [durationMin, setDurationMin] = useState(
    service?.duration_min ? String(service.duration_min) : "30"
  );
  const [durationMax, setDurationMax] = useState(
    service?.duration_max ? String(service.duration_max) : "30"
  );
  const [blockMinutes, setBlockMinutes] = useState(
    service?.block_minutes ? String(service.block_minutes) : "30"
  );
  const [requiresSafetyCheck, setRequiresSafetyCheck] = useState(
    Boolean(service?.requires_safety_check)
  );
  const [isActive, setIsActive] = useState(
    service ? service.is_active : true
  );

  // Options state
  const [options, setOptions] = useState<ServiceOption[]>(service?.options || []);
  const [newOptionLabel, setNewOptionLabel] = useState("");
  const [newOptionPrice, setNewOptionPrice] = useState("0");
  const [newOptionDuration, setNewOptionDuration] = useState("0");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage("Please enter a service name.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    const priceCents = dollars.trim() ? Math.round(parseFloat(dollars) * 100) : null;
    const durMin = parseInt(durationMin, 10) || 15;
    const durMax = Math.max(durMin, parseInt(durationMax, 10) || durMin);
    const blkMin = Math.max(durMax, parseInt(blockMinutes, 10) || durMax);

    const payload = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      categoryId,
      description: description.trim(),
      priceCents,
      durationMin: durMin,
      durationMax: durMax,
      blockMinutes: blkMin,
      requiresSafetyCheck,
      isActive,
    };

    try {
      const endpoint = isEdit
        ? `/api/admin/services/${service!.id}`
        : "/api/admin/services";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Failed to save service.");
        setSubmitting(false);
        return;
      }

      const categoryName =
        categories.find((c) => c.id === categoryId)?.name ||
        data.service.category_name ||
        "General";

      onSuccess({
        ...data.service,
        category_name: categoryName,
        options,
      });
    } catch (err) {
      console.error(err);
      setErrorMessage("Network error saving service.");
      setSubmitting(false);
    }
  };

  const handleAddOption = async () => {
    if (!newOptionLabel.trim() || !service) return;

    const label = newOptionLabel.trim();
    const priceAdjustmentCents = Math.round(parseFloat(newOptionPrice || "0") * 100);
    const durationAdjustmentMin = parseInt(newOptionDuration || "0", 10);

    try {
      const res = await fetch(`/api/admin/services/${service.id}/options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          priceAdjustmentCents,
          durationAdjustmentMin,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const nextOptions = [...options, data.option];
        setOptions(nextOptions);
        onOptionsChange?.(service.id, nextOptions);
        setNewOptionLabel("");
        setNewOptionPrice("0");
        setNewOptionDuration("0");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteOption = async (optionId: string) => {
    if (!service) return;
    const prevOptions = options;
    const nextOptions = options.filter((o) => o.id !== optionId);
    setOptions(nextOptions);
    onOptionsChange?.(service.id, nextOptions);

    try {
      const res = await fetch(`/api/admin/services/${service.id}/options/${optionId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setOptions(prevOptions);
        onOptionsChange?.(service.id, prevOptions);
      }
    } catch (err) {
      console.error(err);
      setOptions(prevOptions);
      onOptionsChange?.(service.id, prevOptions);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>
            {isEdit && service ? `Edit ${service.name}` : "Add New Salon Service"}
          </h2>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={handleSave} className={styles.modalBody}>
          {errorMessage && <div className={styles.errorBanner}>{errorMessage}</div>}

          <div className={styles.formGrid}>
            <div className={`${styles.formField} ${styles.fullWidth}`}>
              <label className={styles.label}>Service Name *</label>
              <input
                type="text"
                className={styles.input}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!isEdit) {
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
                  }
                }}
                placeholder="e.g. Signature Facial Treatment"
                required
              />
            </div>

            <div className={styles.formField}>
              <label className={styles.label}>Category</label>
              <select
                className={styles.select}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.formField}>
              <label className={styles.label}>URL Slug</label>
              <input
                type="text"
                className={styles.input}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="signature-facial-treatment"
              />
            </div>
          </div>

          <div className={styles.formField}>
            <label className={styles.label}>Description</label>
            <textarea
              className={styles.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed treatment description for customers"
            />
          </div>

          {/* Pricing & Duration */}
          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.label}>Base Price ($ AUD, empty = TBC)</label>
              <input
                type="number"
                step="0.50"
                min="0"
                className={styles.input}
                value={dollars}
                onChange={(e) => setDollars(e.target.value)}
                placeholder="e.g. 85.00"
              />
            </div>

            <div className={styles.formField}>
              <label className={styles.label}>Block Duration (Minutes) *</label>
              <input
                type="number"
                step="5"
                min="10"
                className={styles.input}
                value={blockMinutes}
                onChange={(e) => {
                  setBlockMinutes(e.target.value);
                  setDurationMin(e.target.value);
                  setDurationMax(e.target.value);
                }}
                required
              />
            </div>
          </div>

          {/* Flags */}
          <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", padding: "0.5rem 0" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                style={{ accentColor: "#10B981" }}
              />
              <span>Active (Visible on public booking site)</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={requiresSafetyCheck}
                onChange={(e) => setRequiresSafetyCheck(e.target.checked)}
                style={{ accentColor: "#B7418C" }}
              />
              <span>Requires Safety Check</span>
            </label>
          </div>

          {/* Options Manager (if editing existing service) */}
          {isEdit && (
            <div style={{ borderTop: "1px solid #EAE6DF", paddingTop: "1rem" }}>
              <label className={styles.label} style={{ marginBottom: "0.5rem", display: "block" }}>
                Service Options & Add-ons
              </label>

              {options.length === 0 ? (
                <div style={{ fontSize: "0.8125rem", color: "#888888", marginBottom: "0.75rem" }}>
                  No options or add-ons configured for this service.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.375rem", marginBottom: "0.75rem" }}>
                  {options.map((opt) => (
                    <div
                      key={opt.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "0.35rem 0.65rem",
                        backgroundColor: "#FAF9F6",
                        border: "1px solid #EAE6DF",
                        borderRadius: "4px",
                        fontSize: "0.8125rem",
                      }}
                    >
                      <span>
                        <strong>{opt.label}</strong> (+{opt.duration_adjustment_min}m, +{formatPriceAud(opt.price_adjustment_cents)})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(opt.id)}
                        style={{ color: "#DC2626", background: "none", border: "none", cursor: "pointer", fontSize: "0.75rem" }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add option inline */}
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <input
                  type="text"
                  placeholder="Option label (e.g. Deluxe mask)"
                  className={styles.input}
                  style={{ flex: 2, minWidth: "160px" }}
                  value={newOptionLabel}
                  onChange={(e) => setNewOptionLabel(e.target.value)}
                />
                <input
                  type="number"
                  placeholder="+$ AUD"
                  className={styles.input}
                  style={{ width: "90px" }}
                  value={newOptionPrice}
                  onChange={(e) => setNewOptionPrice(e.target.value)}
                />
                <input
                  type="number"
                  placeholder="+min"
                  className={styles.input}
                  style={{ width: "80px" }}
                  value={newOptionDuration}
                  onChange={(e) => setNewOptionDuration(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleAddOption}
                  style={{
                    backgroundColor: "#373839",
                    color: "#FFFFFF",
                    padding: "0.5rem 0.75rem",
                    borderRadius: "6px",
                    border: "none",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                  }}
                >
                  + Add Option
                </button>
              </div>
            </div>
          )}

          <div className={styles.modalFooter}>
            <button type="button" onClick={onClose} className={styles.cancelBtn}>
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={styles.submitBtn}>
              {submitting ? "Saving..." : isEdit ? "Save Service" : "Create Service"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
