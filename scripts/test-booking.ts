/**
 * Comprehensive Integration Test Suite for Tea N Beauty Booking Engine (Single Resource).
 *
 * Tests included:
 *   1. Single-resource concurrency: two holds for the exact same slot. Exactly one succeeds (201), the second fails with 409 slot_unavailable.
 *   2. 10-minute post-appointment buffer test: 12:00 held (15 min, blocked until 12:25) -> 12:00 & 12:15 blocked, next offered slot is 12:30.
 *   3. Cancelled booking unblocks slot: cancelled/released bookings immediately free the slot.
 *   4. Missing-option rejection on /api/booking/quote and /api/booking/hold (400 option_required).
 *   5. Safety check confirmation: confirming a booking writes safety answers to booking_safety_checks in the database.
 *   6. Validation rejection: confirming without confirmedAccurate returns 422 with field-level error.
 *
 * Run with:
 *   npm run test:booking
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in .env.local."
  );
  process.exit(1);
}

const supabasePublic = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const allCreatedBookingIds: string[] = [];

async function postJson<T>(
  endpoint: string,
  payload: unknown
): Promise<{
  status: number;
  body: T & { code?: string; error?: string; fields?: Record<string, string> };
}> {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as T & {
    code?: string;
    error?: string;
    fields?: Record<string, string>;
  };
  return { status: res.status, body };
}

function getMelbourneTimeHHMM(isoUtc: string): string {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(isoUtc));
  const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hh}:${mm}`;
}

function getMelbourneTodayDateStr(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function addMonthsStr(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split("-");
  const total = Number(yStr) * 12 + (Number(mStr) - 1) + delta;
  const nextY = Math.floor(total / 12);
  const nextM = (total % 12) + 1;
  return `${String(nextY).padStart(4, "0")}-${String(nextM).padStart(2, "0")}`;
}

interface HoldResponseBody {
  bookingId: string;
  reference: string;
  manageToken: string;
  holdExpiresAt: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
}

interface SlotsResponseBody {
  date: string;
  slots: string[];
  nextAvailableDate: string | null;
}

interface ConfirmResponseBody {
  bookingId: string;
  reference: string;
  manageToken: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
}

async function runTests() {
  console.log("=== TEA N BEAUTY SINGLE-RESOURCE INTEGRATION TESTS ===");
  console.log(`Base URL:     ${BASE_URL}`);
  console.log(`Supabase URL: ${SUPABASE_URL}`);
  console.log();

  // Load catalog services
  const { data: services, error: svcError } = await supabasePublic
    .from("services")
    .select("id, slug, name, duration_min, duration_max, block_minutes, price_cents")
    .order("sort_order");

  if (svcError || !services || services.length === 0) {
    throw new Error(`Failed to load services: ${svcError?.message}`);
  }

  const { data: options } = await supabasePublic
    .from("service_options")
    .select("id, service_id, label")
    .order("sort_order");

  const optionSvc = services.find((s) => (options ?? []).some((o) => o.service_id === s.id));
  assert(optionSvc, "At least one service must have options");

  const fifteenMinService =
    services.find((s) => s.block_minutes === 15 && !(options ?? []).some((o) => o.service_id === s.id)) ??
    services[0];

  console.log(`Using test service: ${fifteenMinService.name} (${fifteenMinService.block_minutes} min block)`);

  // Target test date: next month 10th
  const todayStr = getMelbourneTodayDateStr();
  const currentMonth = todayStr.slice(0, 7);
  const testMonth = addMonthsStr(currentMonth, 1);
  const testDate = `${testMonth}-10`;
  console.log(`Target test date:   ${testDate}\n`);

  // Clean any existing test bookings on test date
  await supabaseAdmin
    .from("bookings")
    .delete()
    .gte("start_at", `${testDate}T00:00:00Z`)
    .lte("start_at", `${testDate}T23:59:59Z`);

  // -------------------------------------------------------------------
  // TEST 1: Single-resource concurrency conflict test
  // -------------------------------------------------------------------
  console.log("TEST 1: Single-resource concurrency conflict test at 14:00...");
  const slotsRes1 = await postJson<SlotsResponseBody>("/api/booking/slots", {
    items: [{ service_id: fifteenMinService.id }],
    date: testDate,
  });
  assert.equal(slotsRes1.status, 200);

  const slot1400 = slotsRes1.body.slots.find((s) => getMelbourneTimeHHMM(s) === "14:00");
  assert(slot1400, `Expected 14:00 slot to be available on ${testDate}`);

  // Launch 2 simultaneous holds for the exact same slot
  const [holdA, holdB] = await Promise.all([
    postJson<HoldResponseBody>("/api/booking/hold", {
      items: [{ service_id: fifteenMinService.id }],
      startAt: slot1400,
    }),
    postJson<HoldResponseBody>("/api/booking/hold", {
      items: [{ service_id: fifteenMinService.id }],
      startAt: slot1400,
    }),
  ]);

  const outcomes = [holdA, holdB];
  const winners = outcomes.filter((r) => r.status === 201);
  const losers = outcomes.filter((r) => r.status === 409);

  assert.equal(winners.length, 1, `Expected exactly 1 hold to succeed, got ${winners.length}`);
  assert.equal(losers.length, 1, `Expected exactly 1 hold to be rejected (409), got ${losers.length}`);
  assert.equal(losers[0].body.code, "slot_unavailable", "Rejected hold must return slot_unavailable code");

  const winningBookingId = winners[0].body.bookingId;
  allCreatedBookingIds.push(winningBookingId);
  console.log(`  Hold winner: 201 Held (Booking ID: ${winningBookingId})`);
  console.log(`  Hold loser:  409 ${losers[0].body.code}`);
  console.log("  PASS — Single-resource concurrency enforced: only 1 booking allowed at 14:00.\n");

  // -------------------------------------------------------------------
  // TEST 2: 10-minute post-appointment buffer test
  // -------------------------------------------------------------------
  console.log("TEST 2: 10-minute buffer test...");
  // Hold 12:00 (15 min service). Ends 12:15, blocked until 12:25.
  const slot1200 = slotsRes1.body.slots.find((s) => getMelbourneTimeHHMM(s) === "12:00");
  assert(slot1200, "12:00 slot required for buffer test");

  const hold1200 = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: slot1200,
  });
  assert.equal(hold1200.status, 201);
  allCreatedBookingIds.push(hold1200.body.bookingId);
  console.log(`  Held 12:00 (Booking ID: ${hold1200.body.bookingId})`);

  // Check slots: 12:00 and 12:15 must NOT appear; next slot must be 12:30
  const slotsAfterBuffer = await postJson<SlotsResponseBody>("/api/booking/slots", {
    items: [{ service_id: fifteenMinService.id }],
    date: testDate,
  });
  assert.equal(slotsAfterBuffer.status, 200);

  const timesAfterBuffer = slotsAfterBuffer.body.slots.map(getMelbourneTimeHHMM);
  assert(!timesAfterBuffer.includes("12:00"), "12:00 must be blocked");
  assert(!timesAfterBuffer.includes("12:15"), "12:15 must be blocked by 10-min buffer");
  assert(timesAfterBuffer.includes("12:30"), "12:30 must be available");
  console.log("  Times check: 12:00 (blocked), 12:15 (blocked by buffer), 12:30 (available)");
  console.log("  PASS — 10-minute post-appointment buffer strictly enforced.\n");

  // -------------------------------------------------------------------
  // TEST 3: Cancelled booking does not block slots
  // -------------------------------------------------------------------
  console.log("TEST 3: Cancelled booking unblocks slots...");
  const slot1600 = slotsRes1.body.slots.find((s) => getMelbourneTimeHHMM(s) === "16:00");
  assert(slot1600, "16:00 slot required for cancellation test");

  const hold1600 = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: slot1600,
  });
  assert.equal(hold1600.status, 201);

  // Release/cancel the hold
  const releaseRes = await postJson("/api/booking/release", {
    bookingId: hold1600.body.bookingId,
    manageToken: hold1600.body.manageToken,
  });
  assert.equal(releaseRes.status, 200);

  // Slot 16:00 must be free again
  const slotsAfterRelease = await postJson<SlotsResponseBody>("/api/booking/slots", {
    items: [{ service_id: fifteenMinService.id }],
    date: testDate,
  });
  const timesAfterRelease = slotsAfterRelease.body.slots.map(getMelbourneTimeHHMM);
  assert(timesAfterRelease.includes("16:00"), "16:00 must be available again after release");
  console.log("  PASS — Released/cancelled booking immediately frees slot.\n");

  // -------------------------------------------------------------------
  // TEST 4: Missing-option rejection
  // -------------------------------------------------------------------
  console.log("TEST 4: Missing-option rejection...");
  const quoteMissing = await postJson("/api/booking/quote", {
    items: [{ service_id: optionSvc.id }],
  });
  assert.equal(quoteMissing.status, 400);
  assert.equal(quoteMissing.body.code, "option_required");

  const holdMissing = await postJson("/api/booking/hold", {
    items: [{ service_id: optionSvc.id }],
    startAt: slot1400,
  });
  assert.equal(holdMissing.status, 400);
  assert.equal(holdMissing.body.code, "option_required");
  console.log("  PASS — Missing option correctly rejected with 400 option_required.\n");

  // -------------------------------------------------------------------
  // TEST 5: Safety check & confirm flow
  // -------------------------------------------------------------------
  console.log("TEST 5: Safety check & confirm booking flow...");
  const slot1700 = slotsRes1.body.slots.find((s) => getMelbourneTimeHHMM(s) === "17:00");
  assert(slot1700, "17:00 slot required for confirm test");

  const hold1700 = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: slot1700,
  });
  assert.equal(hold1700.status, 201);
  allCreatedBookingIds.push(hold1700.body.bookingId);

  const confirmRes = await postJson<ConfirmResponseBody>("/api/booking/confirm", {
    bookingId: hold1700.body.bookingId,
    manageToken: hold1700.body.manageToken,
    name: "Sarah Test",
    email: "sarah.test@example.com.au",
    mobile: "0412 987 654",
    allergies: "Mild skin sensitivity to strong acids",
    skinConditions: "Eczema flare-ups in winter",
    pregnancy: "no",
    recentTreatments: "None in past 6 months",
    otherNotes: "Looking forward to appointment",
    confirmedAccurate: true,
  });

  assert.equal(confirmRes.status, 200, `Expected 200 from confirm, got ${confirmRes.status}`);
  assert.equal(confirmRes.body.reference.length, 8);

  // Verify in database: booking is confirmed
  const { data: dbBooking } = await supabaseAdmin
    .from("bookings")
    .select("status, guest_name, guest_email")
    .eq("id", hold1700.body.bookingId)
    .single();

  assert.equal(dbBooking?.status, "confirmed");
  assert.equal(dbBooking?.guest_name, "Sarah Test");

  // Verify in database: booking_safety_checks row was inserted
  const { data: safetyRow } = await supabaseAdmin
    .from("booking_safety_checks")
    .select("allergies, skin_conditions, pregnancy, confirmed_accurate")
    .eq("booking_id", hold1700.body.bookingId)
    .maybeSingle();

  assert(safetyRow, "Expected safety check row in booking_safety_checks");
  assert.equal(safetyRow.allergies, "Mild skin sensitivity to strong acids");
  assert.equal(safetyRow.skin_conditions, "Eczema flare-ups in winter");
  assert.equal(safetyRow.pregnancy, "no");
  assert.equal(safetyRow.confirmed_accurate, true);
  console.log("  Database verified: booking confirmed and safety check record linked.");
  console.log("  PASS — Safety check and confirmation completed successfully.\n");

  // -------------------------------------------------------------------
  // TEST 6: Validation rejection on confirm without confirmedAccurate
  // -------------------------------------------------------------------
  console.log("TEST 6: Validation rejection when confirmedAccurate is false...");
  const slot1100 = slotsRes1.body.slots.find((s) => getMelbourneTimeHHMM(s) === "11:00");
  assert(slot1100, "11:00 slot required for validation test");

  const hold1100 = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: slot1100,
  });
  assert.equal(hold1100.status, 201);
  allCreatedBookingIds.push(hold1100.body.bookingId);

  const unconfirmedAccuracy = await postJson("/api/booking/confirm", {
    bookingId: hold1100.body.bookingId,
    manageToken: hold1100.body.manageToken,
    name: "Test User",
    email: "test@example.com",
    mobile: "0412 111 222",
    confirmedAccurate: false,
  });

  assert.equal(unconfirmedAccuracy.status, 422);
  assert.equal(unconfirmedAccuracy.body.code, "validation_failed");
  assert(unconfirmedAccuracy.body.fields?.confirmedAccurate);
  console.log("  PASS — Confirm cleanly rejects missing safety confirmation with 422 validation_failed.\n");

  console.log("=== ALL INTEGRATION TESTS PASSED SUCCESSFULLY! ===");
}

async function cleanup() {
  if (allCreatedBookingIds.length > 0) {
    console.log(`Cleaning up ${allCreatedBookingIds.length} test bookings from database...`);
    await supabaseAdmin.from("bookings").delete().in("id", allCreatedBookingIds);
    console.log("Cleaned up.");
  }
}

runTests()
  .catch((err) => {
    console.error("\n❌ TEST SUITE FAILED:", err);
    process.exitCode = 1;
  })
  .finally(() => {
    cleanup().then(() => {
      process.exit(process.exitCode ?? 0);
    });
  });
