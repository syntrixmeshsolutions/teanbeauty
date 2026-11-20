export interface CookiePreferences {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export const CONSENT_STORAGE_KEY = "tnb_cookie_preferences_v1";
export const CONSENT_COOKIE_NAME = "tnb_cookie_consent";
export const CONSENT_CHANGE_EVENT = "tnb:consent-updated";
export const CONSENT_SSR_SENTINEL = "__ssr__";

export const DEFAULT_PREFERENCES: CookiePreferences = {
  necessary: true,
  analytics: false,
  marketing: false,
  updatedAt: "",
};

export function parseConsentString(raw: string | null): CookiePreferences | null {
  if (!raw || raw === CONSENT_SSR_SENTINEL) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    return {
      necessary: true,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function subscribeConsent(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getConsentSnapshot(): string {
  if (typeof window === "undefined") {
    return CONSENT_SSR_SENTINEL;
  }
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function getConsentServerSnapshot(): string {
  return CONSENT_SSR_SENTINEL;
}

export function saveStoredConsent(
  prefs: Omit<CookiePreferences, "necessary" | "updatedAt">
): CookiePreferences {
  const next: CookiePreferences = {
    necessary: true,
    analytics: prefs.analytics,
    marketing: prefs.marketing,
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }

    const cookiePayload = encodeURIComponent(
      JSON.stringify({ n: 1, a: next.analytics ? 1 : 0, m: next.marketing ? 1 : 0 })
    );
    const maxAge = 60 * 60 * 24 * 180; // 180 days
    document.cookie = `${CONSENT_COOKIE_NAME}=${cookiePayload}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: next }));
  }

  return next;
}
