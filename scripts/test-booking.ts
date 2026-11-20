/**
 * Comprehensive Integration Test Suite for Tea N Beauty Phase 2A Booking Engine.
 *
 * Tests included:
 *   1. 5 concurrent holds for 5 stylists at the same time: all succeed. The 6th fails.
 *   2. Specific stylist conflict vs alternate stylist at 14:00 (same stylist fails, alternate succeeds).
 *   3. 10-minute post-appointment gap test (pinned to ONE specific staffId so other stylists don't fill 12:15):
 *      12:00 held (15 min) -> 12:00 & 12:15 blocked, next offered slot is 12:30.
 *   4. Missing-option rejection on /api/booking/quote and /api/booking/hold (400 option_required).
 *   5. Slot de-duplication: /api/booking/slots returns each slot_start only once even with multiple free stylists.
 *   6. Unstaffed service rejection: holding a service with no qualified stylists rejects cleanly with 409 slot_unavailable.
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
  body: T & { code?: string; error?: string };
}> {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as T & { code?: string; error?: string };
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
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}`;
}

async function releaseHold(bookingId: string, manageToken: string) {
  await postJson("/api/booking/release", { bookingId, manageToken });
}

interface HoldResponseBody {
  bookingId: string;
  reference: string;
  manageToken: string;
  holdExpiresAt: string;
  startAt: string;
  endAt: string;
  totalCents: number | null;
  staffId: string;
  staffName: string;
}

interface StaffResponseBody {
  staff: Array<{
    id: string;
    name: string;
    bio: string | null;
    photoUrl: string | null;
    sortOrder: number;
  }>;
}

async function findOpenSlot(
  serviceId: string,
  preferredHour?: string,
  staffId?: string
): Promise<{
  date: string;
  slotIso: string;
  allSlots: string[];
}> {
  const currentMonth = getMelbourneTodayDateStr().slice(0, 7);
  const monthsToCheck = [currentMonth, addMonthsStr(currentMonth, 1)];

  for (const month of monthsToCheck) {
    const datesRes = await postJson<{ availableDates: string[] }>("/api/booking/dates", {
      items: [{ service_id: serviceId }],
      month,
      staffId,
    });
    assert.equal(datesRes.status, 200, `Expected 200 from /dates, got ${datesRes.status}`);

    for (const date of datesRes.body.availableDates) {
      const slotsRes = await postJson<{ slots: string[] }>("/api/booking/slots", {
        items: [{ service_id: serviceId }],
        date,
        staffId,
      });
      assert.equal(slotsRes.status, 200, `Expected 200 from /slots, got ${slotsRes.status}`);

      if (slotsRes.body.slots.length > 0) {
        if (preferredHour) {
          const match = slotsRes.body.slots.find(
            (s) => getMelbourneTimeHHMM(s) === preferredHour
          );
          if (match) {
            return { date, slotIso: match, allSlots: slotsRes.body.slots };
          }
        } else {
          return {
            date,
            slotIso: slotsRes.body.slots[0],
            allSlots: slotsRes.body.slots,
          };
        }
      }
    }
  }

  throw new Error(
    `Could not find an available slot (preferred: ${preferredHour ?? "any"}) in the next two months.`
  );
}

async function main() {
  console.log(`\n======================================================`);
  console.log(`Tea N Beauty Phase 2A Full Integration Test Suite`);
  console.log(`Target: ${BASE_URL}`);
  console.log(`======================================================\n`);

  // 1. Load active services and stylists from Supabase
  const { data: services, error: svcErr } = await supabasePublic
    .from("services")
    .select("id, slug, name, block_minutes, price_cents")
    .in("slug", ["eyebrow-tint", "eyebrow-wax-or-threading"]);

  if (svcErr || !services || services.length < 2) {
    throw new Error(`Could not load test services from Supabase: ${svcErr?.message}`);
  }

  const fifteenMinService = services.find((s) => s.slug === "eyebrow-tint")!;
  const serviceWithOptions = services.find((s) => s.slug === "eyebrow-wax-or-threading")!;

  const staffRes = await postJson<StaffResponseBody>("/api/booking/staff", {
    items: [{ service_id: fifteenMinService.id }],
  });
  assert.equal(staffRes.status, 200, `Expected 200 from /api/booking/staff, got ${staffRes.status}`);
  const availableStaff = staffRes.body.staff;
  console.log(`Available stylists for ${fifteenMinService.name}: ${availableStaff.length}`);
  availableStaff.forEach((s) => console.log(`  - ${s.name} (sort_order: ${s.sortOrder}, id: ${s.id})`));
  assert(
    availableStaff.length >= 5,
    `Expected at least 5 available stylists from migration 002, got ${availableStaff.length}`
  );

  const stylist1 = availableStaff[0];
  const stylist2 = availableStaff[1];

  // -------------------------------------------------------------------
  // TEST 1: 5 concurrent holds for 5 stylists at the same time: all succeed. The 6th fails.
  // -------------------------------------------------------------------
  console.log("\n--- TEST 1: 5 concurrent holds for 5 stylists (6th fails) ---");
  const slotA = await findOpenSlot(fifteenMinService.id, "11:00");
  console.log(`Selected slot: ${slotA.date} 11:00 Melbourne time (${slotA.slotIso})`);

  const racePromises = Array.from({ length: 6 }, (_, idx) =>
    postJson<HoldResponseBody>("/api/booking/hold", {
      items: [{ service_id: fifteenMinService.id }],
      startAt: slotA.slotIso,
      // no staffId -> "Any available stylist"
    }).then((res) => ({ index: idx + 1, ...res }))
  );

  const raceResults = await Promise.all(racePromises);
  const winners = raceResults.filter((r) => r.status === 201);
  const rejected = raceResults.filter(
    (r) => r.status === 409 && r.body.code === "slot_unavailable"
  );

  console.log(`Hold attempts completed: ${winners.length} succeeded, ${rejected.length} rejected.`);
  for (const win of winners) {
    allCreatedBookingIds.push(win.body.bookingId);
    console.log(
      `  Hold #${win.index}: 201 Held -> Booking ID: ${win.body.bookingId}, Ref: ${win.body.reference}, Stylist: ${win.body.staffName} (id=${win.body.staffId})`
    );
  }
  for (const rej of rejected) {
    console.log(`  Hold #${rej.index}: 409 slot_unavailable (as expected)`);
  }

  assert.equal(
    winners.length,
    5,
    `Expected exactly 5 successful holds for the 5 stylists, got ${winners.length}`
  );
  assert.equal(
    rejected.length,
    1,
    `Expected exactly 1 rejected hold (6th attempt), got ${rejected.length}`
  );

  const assignedStylistIds = new Set(winners.map((w) => w.body.staffId));
  assert.equal(
    assignedStylistIds.size,
    5,
    `Expected all 5 holds to be assigned to 5 distinct stylists, got ${assignedStylistIds.size} unique`
  );
  console.log("  PASS — All 5 stylists held concurrently; 6th attempt rejected with 409 slot_unavailable.\n");

  for (const win of winners) {
    await releaseHold(win.body.bookingId, win.body.manageToken);
  }

  // -------------------------------------------------------------------
  // TEST 2: Specific stylist conflict vs alternate stylist at 14:00
  // -------------------------------------------------------------------
  console.log("--- TEST 2: Specific stylist conflict vs alternate stylist at 14:00 ---");
  const slotB = await findOpenSlot(fifteenMinService.id, "14:00");
  console.log(`Selected slot: ${slotB.date} 14:00 Melbourne time (${slotB.slotIso})`);

  // Step 2.1: Hold Stylist 1 at 14:00 -> succeeds
  const holdSpecific1 = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: slotB.slotIso,
    staffId: stylist1.id,
  });
  assert.equal(holdSpecific1.status, 201, `Expected 201 holding Stylist 1, got ${holdSpecific1.status}`);
  allCreatedBookingIds.push(holdSpecific1.body.bookingId);
  console.log(
    `  Step 2.1: Hold Stylist 1 at 14:00 -> 201 Held (Booking ID: ${holdSpecific1.body.bookingId}, Stylist: ${holdSpecific1.body.staffName})`
  );

  try {
    // Step 2.2: Hold same Stylist 1 at 14:00 again -> fails (409 slot_unavailable)
    const holdSpecificConflict = await postJson<HoldResponseBody>("/api/booking/hold", {
      items: [{ service_id: fifteenMinService.id }],
      startAt: slotB.slotIso,
      staffId: stylist1.id,
    });
    assert.equal(
      holdSpecificConflict.status,
      409,
      `Expected 409 holding already-held Stylist 1, got ${holdSpecificConflict.status}`
    );
    assert.equal(
      holdSpecificConflict.body.code,
      "slot_unavailable",
      `Expected code slot_unavailable, got ${holdSpecificConflict.body.code}`
    );
    console.log(`  Step 2.2: Hold Stylist 1 at 14:00 again -> 409 slot_unavailable (PASS)`);

    // Step 2.3: Hold alternate Stylist 2 at 14:00 -> succeeds
    const holdAlternate = await postJson<HoldResponseBody>("/api/booking/hold", {
      items: [{ service_id: fifteenMinService.id }],
      startAt: slotB.slotIso,
      staffId: stylist2.id,
    });
    assert.equal(
      holdAlternate.status,
      201,
      `Expected 201 holding Stylist 2 at 14:00, got ${holdAlternate.status}`
    );
    allCreatedBookingIds.push(holdAlternate.body.bookingId);
    console.log(
      `  Step 2.3: Hold Stylist 2 at 14:00 -> 201 Held (Booking ID: ${holdAlternate.body.bookingId}, Stylist: ${holdAlternate.body.staffName})`
    );

    assert.equal(holdAlternate.body.staffId, stylist2.id, "Hold must be assigned to Stylist 2");
    console.log("  PASS — Specific stylist conflict blocked while alternate stylist succeeded.\n");

    await releaseHold(holdAlternate.body.bookingId, holdAlternate.body.manageToken);
  } finally {
    await releaseHold(holdSpecific1.body.bookingId, holdSpecific1.body.manageToken);
  }

  // -------------------------------------------------------------------
  // TEST 3: 10-minute gap test (pinned to ONE specific staffId)
  // -------------------------------------------------------------------
  console.log("--- TEST 3: 10-minute gap test (pinned to Stylist 1) ---");
  const gapSlot = await findOpenSlot(fifteenMinService.id, "12:00", stylist1.id);
  console.log(`Selected slot: ${gapSlot.date} 12:00 Melbourne time for ${stylist1.name} (${gapSlot.slotIso})`);

  const holdGap = await postJson<HoldResponseBody>("/api/booking/hold", {
    items: [{ service_id: fifteenMinService.id }],
    startAt: gapSlot.slotIso,
    staffId: stylist1.id,
  });
  assert.equal(holdGap.status, 201, `Expected 201 holding 12:00 for Stylist 1, got ${holdGap.status}`);
  allCreatedBookingIds.push(holdGap.body.bookingId);
  console.log(
    `  Step 3.1: Held 12:00 for Stylist 1 (Booking ID: ${holdGap.body.bookingId}, Ref: ${holdGap.body.reference})`
  );

  try {
    const afterSlotsRes = await postJson<{ slots: string[] }>("/api/booking/slots", {
      items: [{ service_id: fifteenMinService.id }],
      date: gapSlot.date,
      staffId: stylist1.id,
    });
    assert.equal(afterSlotsRes.status, 200, `Expected 200 from /slots, got ${afterSlotsRes.status}`);

    const melbourneTimes = afterSlotsRes.body.slots.map(getMelbourneTimeHHMM);
    assert.equal(
      melbourneTimes.includes("12:00"),
      false,
      "12:00 must NOT be offered to Stylist 1 while held"
    );
    assert.equal(
      melbourneTimes.includes("12:15"),
      false,
      "12:15 must NOT be offered to Stylist 1 (falls inside 10-minute post-appointment buffer)"
    );

    const nextAfterNoon = melbourneTimes.find((hhmm) => hhmm > "12:00");
    assert.equal(
      nextAfterNoon,
      "12:30",
      `Expected next offered slot for Stylist 1 after 12:00 to be 12:30, got ${nextAfterNoon}`
    );
    console.log(
      `  PASS — On ${gapSlot.date} for Stylist 1 (${stylist1.name}), 12:00 and 12:15 are blocked and next offered slot is 12:30.\n`
    );
  } finally {
    await releaseHold(holdGap.body.bookingId, holdGap.body.manageToken);
  }

  // -------------------------------------------------------------------
  // TEST 4: Service with options rejects missing option on /quote and /hold
  // -------------------------------------------------------------------
  console.log("--- TEST 4: Service with options rejects missing option on /quote and /hold ---");
  const quoteWithoutOption = await postJson("/api/booking/quote", {
    items: [{ service_id: serviceWithOptions.id }],
  });
  assert.equal(
    quoteWithoutOption.status,
    400,
    `Expected 400 from /quote without option, got ${quoteWithoutOption.status}`
  );
  assert.equal(
    quoteWithoutOption.body.code,
    "option_required",
    `Expected code option_required on /quote, got ${quoteWithoutOption.body.code}`
  );

  const holdWithoutOption = await postJson("/api/booking/hold", {
    items: [{ service_id: serviceWithOptions.id }],
    startAt: slotA.slotIso,
  });
  assert.equal(
    holdWithoutOption.status,
    400,
    `Expected 400 from /hold without option, got ${holdWithoutOption.status}`
  );
  assert.equal(
    holdWithoutOption.body.code,
    "option_required",
    `Expected code option_required on /hold, got ${holdWithoutOption.body.code}`
  );
  console.log("  PASS — Both /quote and /hold rejected missing option with 400 option_required.\n");

  // -------------------------------------------------------------------
  // TEST 5: Slot de-duplication for 'any stylist'
  // -------------------------------------------------------------------
  console.log("--- TEST 5: Slot de-duplication for 'any stylist' ---");
  const slotsRes = await postJson<{ slots: string[] }>("/api/booking/slots", {
    items: [{ service_id: fifteenMinService.id }],
    date: slotA.date,
  });
  assert.equal(slotsRes.status, 200, `Expected 200 from /slots, got ${slotsRes.status}`);
  assert(slotsRes.body.slots.length > 0, "Slots list should not be empty");

  const uniqueSlots = new Set(slotsRes.body.slots);
  console.log(
    `  Total returned slots on ${slotA.date}: ${slotsRes.body.slots.length}, Unique slot times: ${uniqueSlots.size}`
  );
  assert.equal(
    uniqueSlots.size,
    slotsRes.body.slots.length,
    `Duplicate slot_starts detected in /slots! (${slotsRes.body.slots.length} total, ${uniqueSlots.size} unique)`
  );
  console.log("  PASS — All slots are unique and de-duplicated by start time.\n");

  // -------------------------------------------------------------------
  // TEST 6: Hold a service with no qualified stylists (fails cleanly)
  // -------------------------------------------------------------------
  console.log("--- TEST 6: Hold a service with no qualified stylists ---");
  const { data: category } = await supabaseAdmin
    .from("service_categories")
    .select("id")
    .limit(1)
    .single();

  assert(category, "service category required for unstaffed service test");

  const tempSlug = `test-unstaffed-${Date.now()}`;
  const { data: unstaffedSvc, error: createSvcErr } = await supabaseAdmin
    .from("services")
    .insert({
      category_id: category.id,
      name: "Temporary Unstaffed Test Service",
      slug: tempSlug,
      duration_min: 15,
      duration_max: 15,
      block_minutes: 15,
      price_cents: 2000,
    })
    .select("id, slug")
    .single();

  if (createSvcErr || !unstaffedSvc) {
    throw new Error(`Failed to create temporary unstaffed service: ${createSvcErr?.message}`);
  }

  try {
    const staffCheck = await postJson<StaffResponseBody>("/api/booking/staff", {
      items: [{ service_id: unstaffedSvc.id }],
    });
    assert.equal(staffCheck.status, 200);
    assert.equal(
      staffCheck.body.staff.length,
      0,
      `Expected 0 qualified stylists for unstaffed service, got ${staffCheck.body.staff.length}`
    );
    console.log("  /api/booking/staff cleanly returned 0 qualified stylists.");

    const unstaffedHold = await postJson("/api/booking/hold", {
      items: [{ service_id: unstaffedSvc.id }],
      startAt: slotA.slotIso,
    });
    assert.equal(
      unstaffedHold.status,
      409,
      `Expected 409 holding unstaffed service, got ${unstaffedHold.status}`
    );
    assert.equal(
      unstaffedHold.body.code,
      "slot_unavailable",
      `Expected code slot_unavailable, got ${unstaffedHold.body.code}`
    );
    console.log("  /api/booking/hold cleanly rejected unstaffed service with 409 slot_unavailable.");
    console.log("  PASS — Unstaffed service handled cleanly without exceptions.\n");
  } finally {
    await supabaseAdmin.from("services").delete().eq("id", unstaffedSvc.id);
  }

  console.log("======================================================");
  console.log("ALL 6 INTEGRATION TESTS COMPLETED SUCCESSFULLY");
  console.log("======================================================");
  console.log("\nCreated booking IDs during this test run:");
  if (allCreatedBookingIds.length === 0) {
    console.log("  (None)");
  } else {
    allCreatedBookingIds.forEach((id) => console.log(`  - ${id}`));
    console.log(
      `\n(All ${allCreatedBookingIds.length} holds were released cleanly via /api/booking/release after each test assertion.)`
    );
  }
}

main().catch((err) => {
  console.error("\nTEST SUITE FAILED:", err);
  process.exit(1);
});
