"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatDuration,
  formatPrice,
  getGroupedServices,
  type ServiceCategory,
} from "@/data/services";
import styles from "./ServiceDirectory.module.css";

interface ServiceDirectoryProps {
  variant?: "overview" | "full";
  prices?: Record<string, number | null>;
  interactive?: boolean;
}

type DurationBand = "all" | "quick" | "balanced" | "long";

export function ServiceDirectory({
  variant = "full",
  prices,
  interactive = false,
}: ServiceDirectoryProps) {
  const allGroups = getGroupedServices();
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | "All">("All");
  const [durationBand, setDurationBand] = useState<DurationBand>("all");

  const normalizedQuery = search.trim().toLowerCase();

  const visibleGroups = interactive
    ? allGroups
        .filter((g) => selectedCategory === "All" || g.meta.category === selectedCategory)
        .map((group) => ({
          meta: group.meta,
          items: group.items.filter((service) => {
            if (normalizedQuery) {
              const haystack = `${service.name} ${service.description} ${(service.options ?? []).join(" ")} ${service.category}`.toLowerCase();
              if (!haystack.includes(normalizedQuery)) return false;
            }
            if (durationBand === "quick" && service.durationMax > 15) return false;
            if (durationBand === "balanced" && (service.durationMax <= 15 || service.durationMax > 45)) {
              return false;
            }
            if (durationBand === "long" && service.durationMax <= 45) return false;
            return true;
          }),
        }))
        .filter((g) => g.items.length > 0)
    : allGroups;

  return (
    <div className={styles.root}>
      {interactive && (
        <div className={styles.filterBar} aria-label="Filter treatments">
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search treatments (e.g. brow tint, lash lift, facial, wax...)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search treatments"
          />

          <div className={styles.filterPills} role="group" aria-label="Filter by category">
            <button
              type="button"
              className={`${styles.filterPill} ${
                selectedCategory === "All" ? styles.filterPillActive : ""
              }`}
              onClick={() => setSelectedCategory("All")}
            >
              All categories
            </button>
            {allGroups.map(({ meta }) => (
              <button
                key={meta.slug}
                type="button"
                className={`${styles.filterPill} ${
                  selectedCategory === meta.category ? styles.filterPillActive : ""
                }`}
                onClick={() => setSelectedCategory(meta.category)}
              >
                {meta.category}
              </button>
            ))}
          </div>

          <div className={styles.filterPills} role="group" aria-label="Filter by duration">
            <button
              type="button"
              className={`${styles.filterPill} ${
                durationBand === "all" ? styles.filterPillActive : ""
              }`}
              onClick={() => setDurationBand("all")}
            >
              Any time
            </button>
            <button
              type="button"
              className={`${styles.filterPill} ${
                durationBand === "quick" ? styles.filterPillActive : ""
              }`}
              onClick={() => setDurationBand("quick")}
            >
              Quick (&le; 15 min)
            </button>
            <button
              type="button"
              className={`${styles.filterPill} ${
                durationBand === "balanced" ? styles.filterPillActive : ""
              }`}
              onClick={() => setDurationBand("balanced")}
            >
              Standard (20–45 min)
            </button>
            <button
              type="button"
              className={`${styles.filterPill} ${
                durationBand === "long" ? styles.filterPillActive : ""
              }`}
              onClick={() => setDurationBand("long")}
            >
              Unhurried (45+ min)
            </button>
          </div>
        </div>
      )}

      {visibleGroups.length === 0 ? (
        <div className={styles.emptyFilterState}>
          <p>No treatments matched your current filter.</p>
          <button
            type="button"
            className="btn btn-outline-charcoal"
            onClick={() => {
              setSearch("");
              setSelectedCategory("All");
              setDurationBand("all");
            }}
          >
            Reset treatment filters
          </button>
        </div>
      ) : (
        visibleGroups.map(({ meta, items }) => (
          <article
            key={meta.category}
            id={variant === "full" ? meta.slug : undefined}
            className={styles.category}
          >
            <header className={styles.categoryHead}>
              <p className={styles.eyebrow}>{meta.eyebrow}</p>
              <div className={styles.categoryTitleRow}>
                <h3 className={styles.categoryTitle}>{meta.category}</h3>
                {meta.optionNote ? (
                  <span className={styles.optionNote}>{meta.optionNote}</span>
                ) : null}
              </div>
              {variant === "full" ? (
                <p className={styles.categoryIntro}>{meta.intro}</p>
              ) : null}
            </header>

            <ul className={styles.items}>
              {items.map((service) => (
                <li key={service.id} className={styles.item}>
                  <div className={styles.itemMain}>
                    <h4 className={styles.itemName}>{service.name}</h4>
                    {variant === "full" && service.description ? (
                      <p className={styles.itemDescription}>{service.description}</p>
                    ) : null}
                    {variant === "full" && service.options && service.options.length > 0 ? (
                      <div className={styles.optionTags} aria-label="Available options">
                        {service.options.map((opt) => (
                          <span key={opt} className={styles.optionTag}>
                            {opt}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className={styles.itemMeta}>
                    <div className={styles.metaFacts}>
                      <span className={styles.duration}>{formatDuration(service)}</span>
                      <span className={styles.price}>
                        {formatPrice(
                          prices && service.slug in prices
                            ? prices[service.slug]
                            : service.priceCents
                        )}
                      </span>
                    </div>
                    {variant === "full" ? (
                      <Link
                        href={`/book?service=${service.slug}`}
                        className={styles.bookLink}
                      >
                        Book now
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </article>
        ))
      )}
    </div>
  );
}
