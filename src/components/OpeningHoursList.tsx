import { SITE_CONFIG, type OpeningHour } from "@/config/site";
import styles from "./OpeningHoursList.module.css";

interface OpeningHoursListProps {
  surface?: "cream" | "charcoal";
  hours?: OpeningHour[];
  timezoneLabel?: string;
  showPlaceholderNote?: boolean;
}

export function OpeningHoursList({
  surface = "cream",
  hours = SITE_CONFIG.openingHours,
  timezoneLabel = SITE_CONFIG.timezoneLabel,
  showPlaceholderNote = false,
}: OpeningHoursListProps) {
  const rowBorderClass =
    surface === "charcoal" ? styles.rowOnCharcoal : styles.rowOnCream;
  const tzClass =
    surface === "charcoal" ? styles.tzLabelOnCharcoal : styles.tzLabelOnCream;

  return (
    <div className={styles.wrap}>
      <div className={styles.timezoneBar}>
        <span className={tzClass}>All times in {timezoneLabel}</span>
        {showPlaceholderNote ? (
          <span className={styles.placeholderNote}>Default schedule</span>
        ) : null}
      </div>

      <dl className={styles.list}>
        {hours.map((item) => (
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

