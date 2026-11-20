"use client";

import type { BookingCategoryGroup, BookingService } from "@/lib/booking/types";
import { formatAudPrice, formatDurationRange } from "@/lib/melbourne-time";
import styles from "./BookingFlow.module.css";

export interface SelectedServiceEntry {
  serviceId: string;
  optionId?: string;
}

interface StepServicesProps {
  categories: BookingCategoryGroup[];
  selected: SelectedServiceEntry[];
  pendingOptionServiceId: string | null;
  maxServices: number;
  onToggleSimpleService: (service: BookingService) => void;
  onOpenOptionService: (service: BookingService) => void;
  onSelectOption: (service: BookingService, optionId: string) => void;
  onRemoveService: (serviceId: string) => void;
}

export function StepServices({
  categories,
  selected,
  pendingOptionServiceId,
  maxServices,
  onToggleSimpleService,
  onOpenOptionService,
  onSelectOption,
  onRemoveService,
}: StepServicesProps) {
  const selectedMap = new Map(selected.map((entry) => [entry.serviceId, entry]));
  const atLimit = selected.length >= maxServices;

  return (
    <div className={styles.mainCol}>
      {atLimit ? (
        <p className={styles.noteCallout} role="status">
          You have reached the maximum of {maxServices} treatments per booking.
          Remove one to choose another.
        </p>
      ) : null}

      {categories.map((category) => (
        <section
          key={category.id}
          className={styles.categoryBlock}
          aria-labelledby={`cat-${category.id}`}
        >
          <h3 id={`cat-${category.id}`} className={styles.categoryHeading}>
            {category.name}
          </h3>

          <ul className={styles.serviceList}>
            {category.services.map((service) => {
              const current = selectedMap.get(service.id);
              const isSelected = Boolean(current);
              const hasOptions = service.options.length > 0;
              const isExpanded =
                hasOptions && (isSelected || pendingOptionServiceId === service.id);
              const disableAdd = !isSelected && atLimit;

              return (
                <li
                  key={service.id}
                  id={`booking-service-${service.slug}`}
                  className={`${styles.serviceCard} ${
                    isSelected ? styles.serviceCardSelected : ""
                  }`}
                >
                  <div className={styles.serviceTop}>
                    <div className={styles.serviceInfo}>
                      <h4 className={styles.serviceName}>{service.name}</h4>
                      {service.description ? (
                        <p className={styles.serviceDesc}>{service.description}</p>
                      ) : null}
                      <div className={styles.serviceMeta}>
                        <span>
                          {formatDurationRange(service.durationMin, service.durationMax)}
                        </span>
                        <span className={styles.servicePrice}>
                          {formatAudPrice(service.priceCents)}
                        </span>
                      </div>
                    </div>

                    {hasOptions ? (
                      isSelected ? (
                        <button
                          type="button"
                          className={`${styles.serviceActionBtn} ${styles.serviceActionBtnActive}`}
                          onClick={() => onRemoveService(service.id)}
                          aria-label={`Remove ${service.name}`}
                        >
                          Selected
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.serviceActionBtn}
                          disabled={disableAdd}
                          aria-expanded={isExpanded}
                          onClick={() => onOpenOptionService(service)}
                        >
                          {isExpanded ? "Choose option" : "Select"}
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        className={`${styles.serviceActionBtn} ${
                          isSelected ? styles.serviceActionBtnActive : ""
                        }`}
                        disabled={disableAdd}
                        aria-pressed={isSelected}
                        onClick={() => onToggleSimpleService(service)}
                      >
                        {isSelected ? "Selected" : "Add"}
                      </button>
                    )}
                  </div>

                  {isExpanded ? (
                    <div
                      className={styles.optionsWrap}
                      role="group"
                      aria-label={`Options for ${service.name}`}
                    >
                      <p className={styles.optionsPrompt}>
                        {isSelected
                          ? "Selected option:"
                          : "Choose an option to add this treatment:"}
                      </p>
                      <div className={styles.optionButtons}>
                        {service.options.map((opt) => {
                          const optSelected = current?.optionId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              className={`${styles.optionBtn} ${
                                optSelected ? styles.optionBtnActive : ""
                              }`}
                              disabled={!isSelected && atLimit}
                              aria-pressed={optSelected}
                              onClick={() => onSelectOption(service, opt.id)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

