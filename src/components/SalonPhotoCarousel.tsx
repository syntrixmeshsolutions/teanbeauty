"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { SalonPhotoItem } from "@/data/salon-photos";
import styles from "./SalonPhotoCarousel.module.css";

interface SalonPhotoCarouselProps {
  slides: readonly SalonPhotoItem[];
  label: string;
  ratio?: "fourThree" | "landscape" | "portrait";
  surface?: "charcoal" | "cream";
  sizes?: string;
}

export function SalonPhotoCarousel({
  slides,
  label,
  ratio = "fourThree",
  surface = "cream",
  sizes = "(min-width: 960px) 44vw, 100vw",
}: SalonPhotoCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (slides.length === 0) return null;

  const safeIndex = Math.min(activeIndex, slides.length - 1);
  const currentSlide = slides[safeIndex];

  const ratioClass =
    ratio === "portrait"
      ? styles.ratioPortrait
      : ratio === "landscape"
        ? styles.ratioLandscape
        : styles.ratioFourThree;

  const surfaceClass =
    surface === "charcoal" ? styles.frameCharcoal : styles.frameCream;

  const dotBaseClass =
    surface === "charcoal" ? styles.dotOnCharcoal : styles.dotOnCream;

  const scrollToSlide = (targetIndex: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped =
      targetIndex < 0
        ? slides.length - 1
        : targetIndex >= slides.length
          ? 0
          : targetIndex;
    track.scrollTo({
      left: clamped * track.clientWidth,
      behavior: "smooth",
    });
    setActiveIndex(clamped);
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIdx = Math.round(track.scrollLeft / track.clientWidth);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < slides.length) {
      setActiveIndex(nextIdx);
    }
  };

  return (
    <div
      className={styles.root}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div className={`${styles.frameWrap} ${surfaceClass} ${ratioClass}`}>
        <div
          ref={trackRef}
          className={styles.track}
          onScroll={handleTrackScroll}
        >
          {slides.map((slide, idx) => (
            <div key={slide.id} className={styles.slide}>
              <Image
                src={slide.src}
                alt={slide.alt}
                width={slide.width}
                height={slide.height}
                priority={Boolean(slide.priority && idx === 0)}
                sizes={sizes}
                className={styles.image}
              />
            </div>
          ))}
        </div>

        {slides.length > 1 ? (
          <>
            <span className={styles.counterBadge} aria-live="polite">
              {safeIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.navPrev}`}
              aria-label="Previous photo"
              onClick={() => scrollToSlide(safeIndex - 1)}
            >
              &#8249;
            </button>
            <button
              type="button"
              className={`${styles.navBtn} ${styles.navNext}`}
              aria-label="Next photo"
              onClick={() => scrollToSlide(safeIndex + 1)}
            >
              &#8250;
            </button>
          </>
        ) : null}
      </div>

      <div className={styles.controlsBar}>
        <p className={styles.caption}>{currentSlide.caption}</p>
        {slides.length > 1 ? (
          <div className={styles.dots} role="tablist" aria-label="Choose photo">
            {slides.map((slide, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`View photo ${idx + 1}: ${slide.caption}`}
                  className={`${styles.dotBtn} ${dotBaseClass} ${
                    active ? styles.dotActive : ""
                  }`}
                  onClick={() => scrollToSlide(idx)}
                />
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
