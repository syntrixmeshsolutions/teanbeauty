"use client";

import { useState } from "react";
import { formatMelbourneDateFromIso } from "@/lib/melbourne-time";
import type { AdminSiteSettings, BusinessHourRow, TimeOffRow } from "@/lib/admin/types";
import styles from "./AdminSettingsView.module.css";

interface AdminSettingsViewProps {
  initialSettings: AdminSiteSettings;
  initialHours: BusinessHourRow[];
  initialTimeOff: TimeOffRow[];
}

const WEEKDAY_NAMES: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

export function AdminSettingsView({
  initialSettings,
  initialHours,
  initialTimeOff,
}: AdminSettingsViewProps) {
  const [activeTab, setActiveTab] = useState<"hours" | "rules" | "timeoff">("hours");

  // Business Hours State
  const [hours, setHours] = useState<BusinessHourRow[]>(initialHours);
  const [savingHours, setSavingHours] = useState(false);

  // Salon Rules State
  const [bufferMinutes, setBufferMinutes] = useState(String(initialSettings.buffer_minutes));
  const [slotInterval, setSlotInterval] = useState(String(initialSettings.slot_interval_minutes));
  const [minNotice, setMinNotice] = useState(String(initialSettings.min_notice_minutes));
  const [maxAdvance, setMaxAdvance] = useState(String(initialSettings.max_advance_days));
  const [cancellationCutoff, setCancellationCutoff] = useState(
    String(initialSettings.cancellation_cutoff_hours)
  );
  const [savingRules, setSavingRules] = useState(false);

  // Time Off State
  const [timeOffList, setTimeOffList] = useState<TimeOffRow[]>(initialTimeOff);
  const [newClosureReason, setNewClosureReason] = useState("");
  const [newClosureStart, setNewClosureStart] = useState("");
  const [newClosureEnd, setNewClosureEnd] = useState("");
  const [addingClosure, setAddingClosure] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // Save Hours
  const handleSaveHours = async () => {
    setSavingHours(true);
    try {
      const payload = hours.map((h) => ({
        weekday: h.weekday,
        isOpen: Boolean(h.is_open),
        openTime: h.open_time.slice(0, 5),
        closeTime: h.close_time.slice(0, 5),
      }));

      const res = await fetch("/api/admin/settings/hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: payload }),
      });

      if (res.ok) {
        showNotice("Salon business hours updated successfully.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingHours(false);
    }
  };

  // Save Rules
  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bufferMinutes: parseInt(bufferMinutes, 10),
          slotIntervalMinutes: parseInt(slotInterval, 10),
          minNoticeMinutes: parseInt(minNotice, 10),
          maxAdvanceDays: parseInt(maxAdvance, 10),
          cancellationCutoffHours: parseInt(cancellationCutoff, 10),
        }),
      });

      if (res.ok) {
        showNotice("Booking rules and buffer settings updated successfully.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingRules(false);
    }
  };

  // Add Closure
  const handleAddClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClosureStart || !newClosureEnd) return;

    setAddingClosure(true);
    try {
      const res = await fetch("/api/admin/settings/time-off", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: newClosureReason || "Salon Closure",
          startAt: new Date(newClosureStart).toISOString(),
          endAt: new Date(newClosureEnd).toISOString(),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setTimeOffList((prev) => [...prev, data.timeOff]);
        setNewClosureReason("");
        setNewClosureStart("");
        setNewClosureEnd("");
        showNotice("Salon closure added to calendar.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAddingClosure(false);
    }
  };

  // Delete Closure
  const handleDeleteClosure = async (id: string) => {
    const previousList = timeOffList;
    setTimeOffList((prev) => prev.filter((t) => t.id !== id));
    showNotice("Scheduled closure removed.");

    try {
      const res = await fetch(`/api/admin/settings/time-off/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setTimeOffList(previousList);
      }
    } catch (err) {
      console.error(err);
      setTimeOffList(previousList);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <h1 className={styles.pageTitle}>Salon Settings & Operating Rules</h1>
        <p className={styles.subtitle}>
          Configure single-resource business hours, buffer intervals, cancellation policies & holidays
        </p>
      </div>

      {notice && <div className={styles.successNotice}>{notice}</div>}

      <div className={styles.tabsNav}>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "hours" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("hours")}
        >
          Business Hours
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "rules" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("rules")}
        >
          Booking Rules & Buffer
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "timeoff" ? styles.tabBtnActive : ""}`}
          onClick={() => setActiveTab("timeoff")}
        >
          Time Off & Holidays
        </button>
      </div>

      {/* Tab 1: Business Hours */}
      {activeTab === "hours" && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Salon Weekly Opening Hours</h2>
          <p className={styles.cardDesc}>
            Only slots within these operating hours will be offered to customers on the public booking page.
          </p>

          <div className={styles.hoursGrid}>
            {hours.map((h, idx) => {
              const dayName = WEEKDAY_NAMES[h.weekday] || `Day ${h.weekday}`;
              return (
                <div key={h.weekday} className={styles.hourRow}>
                  <div className={styles.dayLabel}>{dayName}</div>

                  <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8125rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(h.is_open)}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...next[idx], is_open: e.target.checked };
                        setHours(next);
                      }}
                      style={{ accentColor: "#B7418C" }}
                    />
                    <span>{h.is_open ? "Open" : "Closed"}</span>
                  </label>

                  {h.is_open ? (
                    <div className={styles.timeInputs}>
                      <input
                        type="time"
                        className={styles.timeInput}
                        value={h.open_time.slice(0, 5)}
                        onChange={(e) => {
                          const next = [...hours];
                          next[idx] = { ...next[idx], open_time: e.target.value };
                          setHours(next);
                        }}
                      />
                      <span>to</span>
                      <input
                        type="time"
                        className={styles.timeInput}
                        value={h.close_time.slice(0, 5)}
                        onChange={(e) => {
                          const next = [...hours];
                          next[idx] = { ...next[idx], close_time: e.target.value };
                          setHours(next);
                        }}
                      />
                    </div>
                  ) : (
                    <div className={styles.closedText}>Closed all day</div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={savingHours}
            onClick={handleSaveHours}
            className={styles.saveBtn}
          >
            {savingHours ? "Saving..." : "Save Business Hours"}
          </button>
        </div>
      )}

      {/* Tab 2: Booking Rules */}
      {activeTab === "rules" && (
        <form onSubmit={handleSaveRules} className={styles.card}>
          <h2 className={styles.cardTitle}>Salon Timing & Availability Rules</h2>
          <p className={styles.cardDesc}>
            Enforces buffer gaps, advance booking limits, and free cancellation policies across the entire salon.
          </p>

          <div className={styles.formGrid}>
            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Post-Appointment Buffer Gap (Minutes)</label>
              <input
                type="number"
                min="0"
                step="5"
                className={styles.input}
                value={bufferMinutes}
                onChange={(e) => setBufferMinutes(e.target.value)}
                required
              />
              <span className={styles.fieldHint}>
                Gap automatically reserved after every booking for cleanup and prep (default 10 min).
              </span>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Slot Interval (Minutes)</label>
              <input
                type="number"
                min="5"
                step="5"
                className={styles.input}
                value={slotInterval}
                onChange={(e) => setSlotInterval(e.target.value)}
                required
              />
              <span className={styles.fieldHint}>
                Frequency of offered appointment start times on the calendar (e.g. every 15 min).
              </span>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Minimum Advance Notice (Minutes)</label>
              <input
                type="number"
                min="0"
                step="15"
                className={styles.input}
                value={minNotice}
                onChange={(e) => setMinNotice(e.target.value)}
                required
              />
              <span className={styles.fieldHint}>
                Prevents last-minute bookings. 120 minutes = 2 hours notice required.
              </span>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Maximum Advance Booking Window (Days)</label>
              <input
                type="number"
                min="7"
                max="365"
                className={styles.input}
                value={maxAdvance}
                onChange={(e) => setMaxAdvance(e.target.value)}
                required
              />
              <span className={styles.fieldHint}>
                How far ahead into the future customers can book (default 60 days).
              </span>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Free Cancellation & Rescheduling Cutoff (Hours)</label>
              <input
                type="number"
                min="1"
                max="168"
                className={styles.input}
                value={cancellationCutoff}
                onChange={(e) => setCancellationCutoff(e.target.value)}
                required
              />
              <span className={styles.fieldHint}>
                Hours before appointment when free online cancel/reschedule closes (default 24 hours).
              </span>
            </div>
          </div>

          <button type="submit" disabled={savingRules} className={styles.saveBtn}>
            {savingRules ? "Saving..." : "Save Timing Rules"}
          </button>
        </form>
      )}

      {/* Tab 3: Time Off & Closures */}
      {activeTab === "timeoff" && (
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Scheduled Salon Closures & Holidays</h2>
          <p className={styles.cardDesc}>
            All appointment slots during these dates will be automatically blocked salon-wide.
          </p>

          <form onSubmit={handleAddClosure} className={styles.addClosureBox}>
            <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>Schedule New Closure</div>
            <div className={styles.addClosureRow}>
              <div className={styles.formField}>
                <label className={styles.fieldLabel}>Reason / Holiday Name</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="e.g. Christmas Closure, Renovation, Public Holiday"
                  value={newClosureReason}
                  onChange={(e) => setNewClosureReason(e.target.value)}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.fieldLabel}>Start Date & Time</label>
                <input
                  type="datetime-local"
                  className={styles.input}
                  value={newClosureStart}
                  onChange={(e) => setNewClosureStart(e.target.value)}
                  required
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.fieldLabel}>End Date & Time</label>
                <input
                  type="datetime-local"
                  className={styles.input}
                  value={newClosureEnd}
                  onChange={(e) => setNewClosureEnd(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={addingClosure}
                className={styles.saveBtn}
                style={{ padding: "0.5rem 1rem" }}
              >
                {addingClosure ? "Adding..." : "+ Add Closure"}
              </button>
            </div>
          </form>

          {timeOffList.length === 0 ? (
            <div style={{ fontSize: "0.875rem", color: "#888888", fontStyle: "italic", padding: "1rem 0" }}>
              No upcoming closures scheduled. The salon operates according to normal business hours.
            </div>
          ) : (
            <table className={styles.closureTable}>
              <thead>
                <tr>
                  <th className={styles.closureTh}>Reason</th>
                  <th className={styles.closureTh}>From</th>
                  <th className={styles.closureTh}>To</th>
                  <th className={styles.closureTh} style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {timeOffList.map((t) => (
                  <tr key={t.id}>
                    <td className={styles.closureTd} style={{ fontWeight: 600 }}>
                      {t.reason || "Salon Closure"}
                    </td>
                    <td className={styles.closureTd}>
                      {formatMelbourneDateFromIso(t.start_at)}
                    </td>
                    <td className={styles.closureTd}>
                      {formatMelbourneDateFromIso(t.end_at)}
                    </td>
                    <td className={styles.closureTd} style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteClosure(t.id)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#DC2626",
                          cursor: "pointer",
                          textDecoration: "underline",
                          fontSize: "0.75rem",
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
