"use client";

import { useState } from "react";
import { ServiceModal } from "./ServiceModal";
import { formatPriceAud } from "@/lib/melbourne-time";
import type { AdminService, ServiceCategory } from "@/lib/admin/types";
import styles from "./AdminServicesView.module.css";

interface AdminServicesViewProps {
  initialServices: AdminService[];
  categories: ServiceCategory[];
}

export function AdminServicesView({
  initialServices,
  categories,
}: AdminServicesViewProps) {
  const [services, setServices] = useState<AdminService[]>(initialServices);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<AdminService | null>(null);

  const fetchServices = async () => {
    try {
      const res = await fetch("/api/admin/services");
      if (res.ok) {
        const data = await res.json();
        setServices(data.services || []);
      }
    } catch (err) {
      console.error("Error fetching services:", err);
    }
  };

  const handleToggleActive = async (service: AdminService) => {
    const nextActive = !service.is_active;
    // Optimistic update
    setServices((prev) =>
      prev.map((s) => (s.id === service.id ? { ...s, is_active: nextActive } : s))
    );

    try {
      await fetch(`/api/admin/services/${service.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
    } catch (err) {
      console.error("Error toggling active state:", err);
      fetchServices();
    }
  };

  const handleDeleteService = async (service: AdminService) => {
    if (!confirm(`Are you sure you want to delete or deactivate "${service.name}"?`)) {
      return;
    }

    const previousServices = services;
    // Optimistically remove until server clarifies whether soft-deactivated or hard-deleted
    setServices((prev) => prev.filter((s) => s.id !== service.id));

    try {
      const res = await fetch(`/api/admin/services/${service.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setServices(previousServices);
        return;
      }
      const data = await res.json();
      if (data.deactivated) {
        // Restore service in deactivated state
        setServices(
          previousServices.map((s) =>
            s.id === service.id ? { ...s, is_active: false } : s
          )
        );
        alert(data.message);
      }
    } catch (err) {
      console.error("Error deleting service:", err);
      setServices(previousServices);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.pageTitle}>Salon Services & Treatments</h1>
          <p className={styles.subtitle}>
            Manage service catalog, treatment prices, durations, and add-on options
          </p>
        </div>
        <button
          type="button"
          className={styles.addBtn}
          onClick={() => {
            setSelectedService(null);
            setModalOpen(true);
          }}
        >
          <span style={{ fontSize: "1.1rem" }}>+</span>
          <span>Add Service</span>
        </button>
      </div>

      <div className={styles.cardGrid}>
        {services.map((svc) => (
          <div
            key={svc.id}
            className={`${styles.serviceCard} ${!svc.is_active ? styles.serviceCardInactive : ""}`}
          >
            <div className={styles.cardHeader}>
              <h3 className={styles.serviceName}>{svc.name}</h3>
              <span className={styles.categoryBadge}>{svc.category_name}</span>
            </div>

            {svc.description && <p className={styles.description}>{svc.description}</p>}

            <div className={styles.metaRow}>
              <div>
                <span className={styles.priceTag}>{formatPriceAud(svc.price_cents)}</span>
              </div>
              <div className={styles.durationTag}>{svc.block_minutes} min duration</div>
            </div>

            {svc.options.length > 0 && (
              <div className={styles.optionsSection}>
                <strong>{svc.options.length} Option{svc.options.length === 1 ? "" : "s"}:</strong>
                {svc.options.map((o) => (
                  <div key={o.id}>
                    &bull; {o.label} (+{formatPriceAud(o.price_adjustment_cents)})
                  </div>
                ))}
              </div>
            )}

            <div className={styles.cardFooter}>
              <label className={styles.toggleLabel}>
                <input
                  type="checkbox"
                  className={styles.toggleCheckbox}
                  checked={svc.is_active}
                  onChange={() => handleToggleActive(svc)}
                />
                <span>{svc.is_active ? "Active" : "Hidden"}</span>
              </label>

              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={() => {
                    setSelectedService(svc);
                    setModalOpen(true);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                  onClick={() => handleDeleteService(svc)}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ServiceModal
        open={modalOpen}
        service={selectedService}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onOptionsChange={(serviceId, updatedOptions) => {
          setServices((prev) =>
            prev.map((s) => (s.id === serviceId ? { ...s, options: updatedOptions } : s))
          );
        }}
        onSuccess={(savedService) => {
          setModalOpen(false);
          setServices((prev) => {
            const exists = prev.some((s) => s.id === savedService.id);
            if (exists) {
              return prev.map((s) => (s.id === savedService.id ? savedService : s));
            }
            return [...prev, savedService];
          });
        }}
      />
    </div>
  );
}
