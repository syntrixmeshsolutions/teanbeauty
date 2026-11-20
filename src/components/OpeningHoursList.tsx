import { SITE_CONFIG } from "@/config/site";
import styles from "./OpeningHoursList.module.css";

interface OpeningHoursListProps {
  surface?: "cream" | "charcoal";
}

export function OpeningHoursList({ surface = "cream" }: OpeningHoursListProps) {
  const rowBorderClass =
    surface === "charcoal" ? styles.rowOnCharcoal : styles.rowOnCream;
  const tzClass =
    surface === "charcoal" ? styles.tzLabelOnCharcoal : styles.tzLabelOnCream;

  return (
    <div className={styles.wrap}>
      <div className={styles.timezoneBar}>
        <span className={tzClass}>All times in {SITE_CONFIG.timezoneLabel}</span>
        {SITE_CONFIG.hoursIsPlaceholder ? (
          <span className={styles.placeholderNote}>Placeholder hours — TBC</span>
        ) : null}
      </div>

      <dl className={styles.list}>
        {SITE_CONFIG.openingHours.map((item) => (
          <div key={item.day} className={`${styles.row} ${rowBorderClass}`}>
            <dt className={styles.day}>{item.day}</dt>
            <dd className={`${styles.hours} ${item.closed ? styles.closed : ""}`}>
              {item.opens && item.closes ? (
                <time dateTime={`${item.opens}/${item.closes}`}>{item.display}</time>
              ) : (
                item.display
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

