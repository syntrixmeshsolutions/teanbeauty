import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";

const PUBLIC_ROUTES = [
  "",
  "/services",
  "/about",
  "/contact",
  "/book",
  "/privacy-policy",
  "/terms-and-conditions",
  "/refund-and-cancellation-policy",
  "/cookie-policy",
  "/cookie-settings",
  "/legal-disclaimer",
  "/sitemap-page",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_CONFIG.url}${route}`,
    lastModified: now,
    changeFrequency: route === "" || route === "/services" ? "weekly" : "monthly",
    priority: route === "" ? 1 : route === "/services" ? 0.9 : 0.6,
  }));
}

