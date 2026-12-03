import styles from "./MelbourneMapCard.module.css";

interface MelbourneMapCardProps {
  title?: string;
  subtitle?: string;
}

const MELBOURNE_MAP_EMBED_URL =
  "https://maps.google.com/maps?q=Melbourne+VIC+3000,+Australia&t=m&z=13&ie=UTF8&iwloc=&output=embed";

const MELBOURNE_MAP_OPEN_URL =
  "https://www.google.com/maps/search/?api=1&query=Melbourne+VIC+3000,+Australia";

export function MelbourneMapCard({
  title = "Melbourne CBD · VIC 3000",
  subtitle = "Central Melbourne · Exact address shared with booking confirmation",
}: MelbourneMapCardProps) {
  return (
    <div className={styles.card}>
      <div className={styles.mapFrameWrap}>
        <iframe
          title="Tea N Beauty Melbourne location map"
          src={MELBOURNE_MAP_EMBED_URL}
          className={styles.mapFrame}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
      <div className={styles.footerBar}>
        <div className={styles.locationMeta}>
          <span className={styles.locationTitle}>{title}</span>
          <span className={styles.locationSub}>{subtitle}</span>
        </div>
        <a
          href={MELBOURNE_MAP_OPEN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.mapLink}
        >
          Open in Google Maps
        </a>
      </div>
    </div>
  );
}
