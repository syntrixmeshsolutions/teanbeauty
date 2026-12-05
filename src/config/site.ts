export interface OpeningHour {
  day: string;
  shortDay: string;
  schemaDay: string;
  opens: string | null;
  closes: string | null;
  display: string;
  closed?: boolean;
}

export const SITE_CONFIG = {
  name: "Tea N Beauty",
  shortName: "Tea N Beauty",
  tagline: "Brows, lashes, facials and gentle waxing in Melbourne.",
  description:
    "Tea N Beauty is a neighbourhood beauty salon in Melbourne offering brow shaping, lash lifts and extensions, facials, and gentle waxing in a calm, unhurried room.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://teanbeauty.com.au",
  locale: "en_AU",
  timezone: "Australia/Melbourne" as const,
  timezoneLabel: "Melbourne time",
  /**
   * Internal scheduling buffer between appointments (Phase 2).
   * Not displayed publicly on the website.
   */
  bufferMinutes: 10,
  booking: {
    onlineEnabled: true,
    statusLabel: "Book online in Melbourne time",
  },
  contact: {
    phoneDisplay: "(03) 9000 0000",
    phoneHref: "tel:+61390000000",
    phoneIsPlaceholder: true,
    email: "hello@teanbeauty.com.au",
    emailIsPlaceholder: true,
    streetAddress: "123 High Street",
    suburb: "Melbourne",
    state: "VIC",
    postcode: "3000",
    country: "AU",
    fullAddress: "123 High Street, Melbourne VIC 3000",
    addressIsPlaceholder: true,
    landmarkNote: "Near tram stop — exact street address to be confirmed",
  },
  hoursIsPlaceholder: false,
  openingHours: [
    {
      day: "Monday",
      shortDay: "Mon",
      schemaDay: "Monday",
      opens: null,
      closes: null,
      display: "Closed",
      closed: true,
    },
    {
      day: "Tuesday",
      shortDay: "Tue",
      schemaDay: "Tuesday",
      opens: "09:30",
      closes: "18:00",
      display: "9:30 am – 6:00 pm",
    },
    {
      day: "Wednesday",
      shortDay: "Wed",
      schemaDay: "Wednesday",
      opens: "09:30",
      closes: "18:00",
      display: "9:30 am – 6:00 pm",
    },
    {
      day: "Thursday",
      shortDay: "Thu",
      schemaDay: "Thursday",
      opens: "09:30",
      closes: "20:00",
      display: "9:30 am – 8:00 pm",
    },
    {
      day: "Friday",
      shortDay: "Fri",
      schemaDay: "Friday",
      opens: "09:30",
      closes: "18:00",
      display: "9:30 am – 6:00 pm",
    },
    {
      day: "Saturday",
      shortDay: "Sat",
      schemaDay: "Saturday",
      opens: "09:00",
      closes: "16:30",
      display: "9:00 am – 4:30 pm",
    },
    {
      day: "Sunday",
      shortDay: "Sun",
      schemaDay: "Sunday",
      opens: null,
      closes: null,
      display: "Closed",
      closed: true,
    },
  ] satisfies OpeningHour[],
  legal: {
    registeredBusinessName: "[Registered Business Name Pty Ltd — to be confirmed]",
    abn: "[ABN XX XXX XXX XXX — to be confirmed]",
    registeredAddress: "[Registered Business Address, Melbourne VIC — to be confirmed]",
    privacyEmail: "hello@teanbeauty.com.au",
    cancellationNoticeHours: 24,
    lateArrivalGraceMinutes: 15,
    lastUpdated: "November 2026 (Draft — pending client review)",
  },
  logo: {
    src: "/images/tea-n-beauty-logo.png",
    width: 1297,
    height: 433,
    alt: "Tea N Beauty salon logo with teacup and steam",
  },
} as const;

export const MAIN_NAV_LINKS = [
  { href: "/services", label: "Services" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

export const LEGAL_NAV_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/refund-and-cancellation-policy", label: "Refund & Cancellation Policy" },
  { href: "/cookie-policy", label: "Cookie Policy" },
  { href: "/cookie-settings", label: "Cookie Settings" },
  { href: "/legal-disclaimer", label: "Legal Disclaimer" },
  { href: "/sitemap-page", label: "Site Map" },
] as const;
