"use client";

import Image from "next/image";
import { useRef } from "react";
import type { SalonPhotoItem } from "@/data/salon-photos";
import styles from "./SalonGalleryStrip.module.css";

interface SalonGalleryStripProps {
  photos: readonly SalonPhotoItem[];
}

export function SalonGalleryStrip({ photos }: SalonGalleryStripProps) {
  const stripRef = useRef<HTMLDivElement | null>(null);

  if (photos.length === 0) return null;

  const nudge = (direction: -1 | 1) => {
    const el = stripRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <section className={styles.section} aria-labelledby="studio-gallery-heading">
      <div className="container">
        <div className={styles.headerRow}>
          <div>
            <p className={styles.eyebrow}>Inside Tea N Beauty</p>
            <h2 id="studio-gallery-heading" className={styles.heading}>
              Take a look around our salon
            </h2>
            <p className={styles.lead}>
              Swipe through photos of our reception counter, reclining brow and lash
              chairs, vanity mirrors and studio entrance.
            </p>
          </div>

          <div className={styles.arrowGroup}>
            <button
              type="button"
              className={styles.scrollBtn}
              aria-label="Scroll gallery left"
              onClick={() => nudge(-1)}
            >
              &#8249;
            </button>
            <button
              type="button"
              className={styles.scrollBtn}
              aria-label="Scroll gallery right"
              onClick={() => nudge(1)}
            >
              &#8250;
            </button>
          </div>
        </div>

        <div
          ref={stripRef}
          className={styles.strip}
          role="region"
          aria-label="Tea N Beauty photo gallery"
        >
          {photos.map((photo) => (
            <figure key={photo.id} className={styles.card}>
              <div
                className={styles.mediaBox}
                style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  sizes="(min-width: 768px) 380px, 280px"
                  className={styles.photo}
                />
              </div>
              <figcaption className={styles.caption}>{photo.caption}</figcaption>
            </figure>
          ))}
        </div>

        <p className={styles.swipeHint}>
          Swipe sideways or use the arrows above to view all {photos.length} salon photos.
        </p>
      </div>
    </section>
  );
}
