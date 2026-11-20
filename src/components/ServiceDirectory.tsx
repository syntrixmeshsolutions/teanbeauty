import Link from "next/link";
import {
  formatDuration,
  formatPrice,
  getGroupedServices,
} from "@/data/services";
import styles from "./ServiceDirectory.module.css";

interface ServiceDirectoryProps {
  variant?: "overview" | "full";
  prices?: Record<string, number | null>;
}

export function ServiceDirectory({
  variant = "full",
  prices,
}: ServiceDirectoryProps) {
  const groups = getGroupedServices();

  return (
    <div className={styles.root}>
      {groups.map(({ meta, items }) => (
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
                  {service.options && service.options.length > 0 ? (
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
      ))}
    </div>
  );
}

