import { z } from "zod";
import { parseDateStr, parseMonthStr } from "@/lib/melbourne-time";
import type { BookingRpcItem } from "./types";

export const MOBILE_ERROR_MESSAGE =
  "Please enter an Australian mobile number, for example 0412 345 678";

const uuidField = z.string().uuid("Invalid identifier.");

const rawItemSchema = z
  .object({
    service_id: uuidField.optional(),
    serviceId: uuidField.optional(),
    option_id: uuidField.nullable().optional(),
    optionId: uuidField.nullable().optional(),
  })
  .refine((val) => Boolean(val.service_id ?? val.serviceId), {
    message: "A service must be selected.",
  })
  .transform((val): BookingRpcItem => {
    const serviceId = (val.service_id ?? val.serviceId)!;
    const optionId = val.option_id ?? val.optionId ?? undefined;
    return optionId
      ? { service_id: serviceId, option_id: optionId }
      : { service_id: serviceId };
  });

export const bookingItemsSchema = z
  .array(rawItemSchema)
  .min(1, "Please select at least one service.")
  .max(20, "Too many services selected.");

export const quoteRequestSchema = z.object({
  items: bookingItemsSchema,
});

export const datesRequestSchema = z.object({
  items: bookingItemsSchema,
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Month must be in YYYY-MM format.")
    .refine((val) => parseMonthStr(val) !== null, "Invalid month."),
});

export const slotsRequestSchema = z.object({
  items: bookingItemsSchema,
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
    .refine((val) => parseDateStr(val) !== null, "Invalid calendar date."),
});

export const holdRequestSchema = z.object({
  items: bookingItemsSchema,
  startAt: z
    .string()
    .datetime({ offset: true, message: "Invalid appointment start time." }),
});

/**
 * Normalises Australian mobile input (with spaces, dashes, brackets, +61, 61,
 * or without a leading 0) into 04XXXXXXXX. Non-Australian numbers are returned
 * stripped so they fail /^04\d{8}$/.
 */
export function normalizeAustralianMobile(raw: string): string {
  const stripped = raw.trim().replace(/[\s().-]+/g, "");
  if (/^\+6104\d{8}$/.test(stripped)) {
    return `0${stripped.slice(4)}`;
  }
  if (/^\+614\d{8}$/.test(stripped)) {
    return `0${stripped.slice(3)}`;
  }
  if (/^614\d{8}$/.test(stripped)) {
    return `0${stripped.slice(2)}`;
  }
  if (/^4\d{8}$/.test(stripped)) {
    return `0${stripped}`;
  }
  return stripped;
}

export function isValidAustralianMobile(raw: string): boolean {
  return /^04\d{8}$/.test(normalizeAustralianMobile(raw));
}

function preprocessTrimmed(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function preprocessOptionalTrimmed(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export const confirmRequestSchema = z.object({
  bookingId: uuidField,
  manageToken: uuidField,
  name: z.preprocess(
    preprocessTrimmed,
    z
      .string({ error: "Please enter your full name." })
      .min(2, "Please enter your full name.")
      .max(120, "Name is too long.")
  ),
  email: z.preprocess(
    preprocessTrimmed,
    z
      .string({ error: "Please enter a valid email address." })
      .email("Please enter a valid email address.")
      .max(200, "Email address is too long.")
  ),
  mobile: z.preprocess(
    (v) => (typeof v === "string" ? normalizeAustralianMobile(v) : v),
    z
      .string({ error: MOBILE_ERROR_MESSAGE })
      .regex(/^04\d{8}$/, MOBILE_ERROR_MESSAGE)
  ),
  // Safety check fields
  allergies: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Allergy notes must be 1000 characters or fewer.").optional()
  ),
  skinConditions: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Skin conditions must be 1000 characters or fewer.").optional()
  ),
  pregnancy: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(50, "Pregnancy notes must be 50 characters or fewer.").optional()
  ),
  recentTreatments: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Recent treatments must be 1000 characters or fewer.").optional()
  ),
  otherNotes: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Notes must be 1000 characters or fewer.").optional()
  ),
  confirmedAccurate: z
    .boolean({ error: "Please confirm that the information provided is accurate." })
    .refine((val) => val === true, {
      message: "Please confirm that the information provided is accurate.",
    }),

  // Optional legacy fields for backward compatibility
  notes: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Notes must be 1000 characters or fewer.").optional()
  ),
  allergyNotes: z.preprocess(
    preprocessOptionalTrimmed,
    z.string().max(1000, "Allergy notes must be 1000 characters or fewer.").optional()
  ),
  safetyConsent: z.boolean().optional(),

  // Honeypot and formLoadedAt are inspected before Zod validation; ignored here
  tnb_hp_note: z.string().optional(),
  formLoadedAt: z.number().optional(),
});

export const releaseRequestSchema = z.object({
  bookingId: uuidField,
  manageToken: uuidField,
});
