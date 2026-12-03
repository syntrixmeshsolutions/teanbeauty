"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CalendarView } from "./CalendarView";
import { ListView } from "./ListView";
import { BookingDetailDrawer } from "./BookingDetailDrawer";
import { CreateBookingModal } from "./CreateBookingModal";
import { EditBookingModal } from "./EditBookingModal";
import { DeleteBookingDialog } from "./DeleteBookingDialog";
import { formatDateStr } from "@/lib/melbourne-time";
import type { AdminBooking, AdminService } from "@/lib/admin/types";
import styles from "./AdminBookingsView.module.css";

interface AdminBookingsViewProps {
  initialBookings: AdminBooking[];
  services: AdminService[];
}

export function AdminBookingsView({
  initialBookings,
  services,
}: AdminBookingsViewProps) {
  const [, startTransition] = useTransition();
  const [bookings, setBookings] = useState<AdminBooking[]>(initialBookings);
  const [loading, setLoading] = useState(false);

  // Filters
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activeDateQuick, setActiveDateQuick] = useState<"today" | "week" | "month" | "all">("all");

  // Modals & Drawer State
  const [selectedDrawerBooking, setSelectedDrawerBooking] = useState<AdminBooking | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<AdminBooking | null>(null);
  const [deletingBooking, setDeletingBooking] = useState<AdminBooking | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showBanner = (type: "success" | "error", text: string) => {
    setActionBanner({ type, text });
    window.setTimeout(() => {
      setActionBanner((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  // Quick date pill setters
  const applyQuickDate = (type: "today" | "week" | "month" | "all") => {
    setActiveDateQuick(type);
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();

    if (type === "all") {
      setStartDate("");
      setEndDate("");
    } else if (type === "today") {
      const todayStr = formatDateStr(y, m, d);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (type === "week") {
      const day = now.getDay();
      const monDiff = day === 0 ? -6 : 1 - day;
      const mon = new Date(now.getTime() + monDiff * 86400000);
      const sun = new Date(mon.getTime() + 6 * 86400000);
      setStartDate(formatDateStr(mon.getFullYear(), mon.getMonth() + 1, mon.getDate()));
      setEndDate(formatDateStr(sun.getFullYear(), sun.getMonth() + 1, sun.getDate()));
    } else if (type === "month") {
      const first = new Date(y, m - 1, 1);
      const last = new Date(y, m, 0);
      setStartDate(formatDateStr(first.getFullYear(), first.getMonth() + 1, first.getDate()));
      setEndDate(formatDateStr(last.getFullYear(), last.getMonth() + 1, last.getDate()));
    }
  };

  // Fetch bookings when filters change
  const refreshBookings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (serviceFilter !== "all") params.set("serviceId", serviceFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await fetch(`/api/admin/bookings?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings || []);
      }
    } catch (err) {
      console.error("Error refreshing bookings:", err);
    } finally {
      setLoading(false);
    }
  };

  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      startTransition(() => {
        refreshBookings();
      });
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, statusFilter, serviceFilter, searchQuery]);

  const handleCreateSuccess = (newBooking: AdminBooking) => {
    setCreateModalOpen(false);
    setBookings((prev) => [newBooking, ...prev]);
    setSelectedDrawerBooking(newBooking);
    showBanner("success", `Booking ${newBooking.reference} created.`);
  };

  const handleEditSuccess = (updatedBooking: AdminBooking) => {
    setEditingBooking(null);
    setBookings((prev) =>
      prev.map((b) => (b.id === updatedBooking.id ? updatedBooking : b))
    );
    if (selectedDrawerBooking?.id === updatedBooking.id) {
      setSelectedDrawerBooking(updatedBooking);
    }
    showBanner("success", `Booking ${updatedBooking.reference} updated.`);
  };

  const handleConfirmDelete = async (target: AdminBooking) => {
    const previousBookings = bookings;
    setDeletingBooking(null);
    if (selectedDrawerBooking?.id === target.id) {
      setSelectedDrawerBooking(null);
    }

    // Optimistic removal for instant UI response
    setBookings((prev) => prev.filter((b) => b.id !== target.id));
    showBanner("success", `Booking ${target.reference} permanently deleted.`);

    try {
      const res = await fetch(`/api/admin/bookings/${target.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBookings(previousBookings);
        showBanner("error", data.error || `Failed to delete booking ${target.reference}.`);
      }
    } catch {
      setBookings(previousBookings);
      showBanner("error", `Network error while deleting booking ${target.reference}.`);
    }
  };

  const handleCancelBooking = async (booking: AdminBooking) => {
    if (!confirm(`Cancel booking ${booking.reference} for ${booking.guest_name || "customer"}?`)) {
      return;
    }

    const previousBookings = bookings;
    const optimisticUpdated: AdminBooking = {
      ...booking,
      status: "cancelled",
      cancel_reason: "cancelled_by_admin",
    };

    // Optimistic status change for instant UI response
    setBookings((prev) =>
      prev.map((b) => (b.id === booking.id ? optimisticUpdated : b))
    );
    if (selectedDrawerBooking?.id === booking.id) {
      setSelectedDrawerBooking(optimisticUpdated);
    }
    showBanner("success", `Booking ${booking.reference} cancelled.`);

    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled", cancelReason: "cancelled_by_admin" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBookings(previousBookings);
        if (selectedDrawerBooking?.id === booking.id) {
          setSelectedDrawerBooking(booking);
        }
        showBanner("error", data.error || `Failed to cancel booking ${booking.reference}.`);
        return;
      }
      const data = await res.json();
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? data.booking : b))
      );
      if (selectedDrawerBooking?.id === booking.id) {
        setSelectedDrawerBooking(data.booking);
      }
    } catch {
      setBookings(previousBookings);
      if (selectedDrawerBooking?.id === booking.id) {
        setSelectedDrawerBooking(booking);
      }
      showBanner("error", `Network error cancelling booking ${booking.reference}.`);
    }
  };

  return (
    <div className={styles.container}>
      {/* Header Row */}
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.pageTitle}>Bookings & Appointments</h1>
          <p className={styles.subtitle}>
            Single-resource salon schedule, customer details & safety checks
          </p>
        </div>
        <button
          type="button"
          className={styles.newBookingBtn}
          onClick={() => setCreateModalOpen(true)}
        >
          <span style={{ fontSize: "1.1rem" }}>+</span>
          <span>New Booking</span>
        </button>
      </div>

      {actionBanner && (
        <div
          className={actionBanner.type === "error" ? styles.noticeError : styles.noticeSuccess}
          role="status"
        >
          {actionBanner.text}
        </div>
      )}

      {/* Filter Card */}
      <div className={styles.filterCard}>
        <div className={styles.filterGrid}>
          {/* Search */}
          <div className={styles.filterGroup}>
            <label className={styles.filterLabel}>Search</label>
            <div className={styles.searchInputWrapper}>
              <svg className={styles.searchIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, email, ref..."
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className={styles.filterGroup}>
            <label className={styles.filterLabel}>Status</label>
            <select
              className={styles.selectInput}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="held">Held</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no_show">No-Show</option>
            </select>
          </div>

          {/* Service Filter */}
          <div className={styles.filterGroup}>
            <label className={styles.filterLabel}>Service</label>
            <select
              className={styles.selectInput}
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
            >
              <option value="all">All Services</option>
              {services.map((svc) => (
                <option key={svc.id} value={svc.id}>
                  {svc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Inputs */}
          <div className={styles.filterGroup}>
            <label className={styles.filterLabel}>Date Filter</label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="date"
                className={styles.dateInput}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setActiveDateQuick("all");
                }}
                title="Start Date"
              />
              <input
                type="date"
                className={styles.dateInput}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setActiveDateQuick("all");
                }}
                title="End Date"
              />
            </div>
          </div>
        </div>

        {/* Quick Date Pills */}
        <div className={styles.quickDatesRow}>
          <span style={{ fontSize: "0.75rem", color: "#888888", fontWeight: 600 }}>Quick Range:</span>
          <button
            type="button"
            className={`${styles.quickDateBtn} ${activeDateQuick === "today" ? styles.quickDateActive : ""}`}
            onClick={() => applyQuickDate("today")}
          >
            Today
          </button>
          <button
            type="button"
            className={`${styles.quickDateBtn} ${activeDateQuick === "week" ? styles.quickDateActive : ""}`}
            onClick={() => applyQuickDate("week")}
          >
            This Week
          </button>
          <button
            type="button"
            className={`${styles.quickDateBtn} ${activeDateQuick === "month" ? styles.quickDateActive : ""}`}
            onClick={() => applyQuickDate("month")}
          >
            This Month
          </button>
          <button
            type="button"
            className={`${styles.quickDateBtn} ${activeDateQuick === "all" ? styles.quickDateActive : ""}`}
            onClick={() => applyQuickDate("all")}
          >
            All Dates
          </button>
        </div>
      </div>

      {/* View Switch Bar */}
      <div className={styles.viewModeBar}>
        <div className={styles.viewToggleGroup}>
          <button
            type="button"
            className={`${styles.viewToggleBtn} ${viewMode === "calendar" ? styles.viewToggleBtnActive : ""}`}
            onClick={() => setViewMode("calendar")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
            <span>Calendar View</span>
          </button>

          <button
            type="button"
            className={`${styles.viewToggleBtn} ${viewMode === "list" ? styles.viewToggleBtnActive : ""}`}
            onClick={() => setViewMode("list")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="8" y1="6" x2="21" y2="6"></line>
              <line x1="8" y1="12" x2="21" y2="12"></line>
              <line x1="8" y1="18" x2="21" y2="18"></line>
              <line x1="3" y1="6" x2="3.01" y2="6"></line>
              <line x1="3" y1="12" x2="3.01" y2="12"></line>
              <line x1="3" y1="18" x2="3.01" y2="18"></line>
            </svg>
            <span>List View</span>
          </button>
        </div>

        <div className={styles.resultCount}>
          {loading ? "Updating..." : `${bookings.length} booking${bookings.length === 1 ? "" : "s"} found`}
        </div>
      </div>

      {/* Main View Area */}
      {viewMode === "calendar" ? (
        <CalendarView
          bookings={bookings}
          onSelectBooking={(b) => setSelectedDrawerBooking(b)}
        />
      ) : (
        <>
          {bookings.length === 0 ? (
            <div className={styles.emptyPlaceholder}>
              No bookings match the selected filters. Click &ldquo;+ New Booking&rdquo; to add one.
            </div>
          ) : (
            <ListView
              bookings={bookings}
              onSelectBooking={(b) => setSelectedDrawerBooking(b)}
              onEditBooking={(b) => setEditingBooking(b)}
              onDeleteBooking={(b) => setDeletingBooking(b)}
            />
          )}
        </>
      )}

      {/* Booking Detail Drawer */}
      <BookingDetailDrawer
        booking={selectedDrawerBooking}
        onClose={() => setSelectedDrawerBooking(null)}
        onEdit={(b) => {
          setSelectedDrawerBooking(null);
          setEditingBooking(b);
        }}
        onCancel={(b) => handleCancelBooking(b)}
        onDelete={(b) => setDeletingBooking(b)}
      />

      {/* Create Booking Modal */}
      <CreateBookingModal
        open={createModalOpen}
        services={services}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleCreateSuccess}
      />

      {/* Edit Booking Modal */}
      <EditBookingModal
        open={Boolean(editingBooking)}
        booking={editingBooking}
        services={services}
        onClose={() => setEditingBooking(null)}
        onSuccess={handleEditSuccess}
      />

      {/* Delete Booking Dialog */}
      <DeleteBookingDialog
        open={Boolean(deletingBooking)}
        booking={deletingBooking}
        onClose={() => setDeletingBooking(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
