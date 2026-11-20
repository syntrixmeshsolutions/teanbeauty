import styles from "./PhotoPlaceholder.module.css";

interface PhotoPlaceholderProps {
  label: string;
  note?: string;
  caption?: string;
  tone?: "charcoal" | "cream";
  ratio?: "portrait" | "landscape" | "square" | "wide";
  tag?: string;
  className?: string;
}

export function PhotoPlaceholder({
  label,
  note,
  caption,
  tone = "cream",
  ratio = "portrait",
  tag = "Photo placeholder",
  className = "",
}: PhotoPlaceholderProps) {
  const toneClass = tone === "charcoal" ? styles.toneCharcoal : styles.toneCream;
  const ratioClass = {
    portrait: styles.ratioPortrait,
    landscape: styles.ratioLandscape,
    square: styles.ratioSquare,
    wide: styles.ratioWide,
  }[ratio];

  return (
    <figure className={className}>
      <div
        className={`${styles.frame} ${toneClass} ${ratioClass}`}
        role="img"
        aria-label={note ? `${label}. ${note}` : label}
      >
        <span className={styles.innerRule} aria-hidden="true" />
        <span className={styles.tag}>{tag}</span>
        <div className={styles.body}>
          <p className={styles.label}>{label}</p>
          {note ? <p className={styles.note}>{note}</p> : null}
        </div>
      </div>
      {caption ? <figcaption className={styles.caption}>{caption}</figcaption> : null}
    </figure>
  );
}

