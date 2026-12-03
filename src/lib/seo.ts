import type { Metadata } from "next";
import { SITE_CONFIG, type OpeningHour } from "@/config/site";

interface PageMetaOptions {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
}

export function buildPageMetadata({
  title,
  description,
  path,
  noIndex = false,
}: PageMetaOptions): Metadata {
  const canonicalUrl = new URL(path, SITE_CONFIG.url).toString();
  const fullTitle = path === "/" ? `${SITE_CONFIG.name} — Melbourne Beauty Salon` : `${title} | ${SITE_CONFIG.name}`;

  return {
    title: fullTitle,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      siteName: SITE_CONFIG.name,
      locale: SITE_CONFIG.locale,
      type: "website",
      images: [
        {
          url: new URL("/images/tea-n-beauty-logo.png", SITE_CONFIG.url).toString(),
          width: SITE_CONFIG.logo.width,
          height: SITE_CONFIG.logo.height,
          alt: SITE_CONFIG.logo.alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
    robots: noIndex ? { index: false, follow: true } : undefined,
  };
}

export function buildLocalBusinessJsonLd(hours: OpeningHour[] = SITE_CONFIG.openingHours) {
  const openingHoursSpecification = hours
    .filter((item) => !item.closed && item.opens && item.closes)
    .map((item) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${item.schemaDay}`,
      opens: item.opens,
      closes: item.closes,
    }));

  return {
    "@context": "https://schema.org",
    "@type": "BeautySalon",
    name: SITE_CONFIG.name,
    description: SITE_CONFIG.description,
    url: SITE_CONFIG.url,
    image: new URL("/images/tea-n-beauty-logo.png", SITE_CONFIG.url).toString(),
    telephone: SITE_CONFIG.contact.phoneDisplay,
    email: SITE_CONFIG.contact.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: SITE_CONFIG.contact.streetAddress,
      addressLocality: SITE_CONFIG.contact.suburb,
      addressRegion: SITE_CONFIG.contact.state,
      postalCode: SITE_CONFIG.contact.postcode,
      addressCountry: SITE_CONFIG.contact.country,
    },
    areaServed: {
      "@type": "City",
      name: "Melbourne",
    },
    openingHoursSpecification,
  };
}

