import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
} from "@/lib/booking/errors";
import { checkRateLimit, getClientIp } from "@/lib/booking/rate-limit";
import { bookingRequiresSafetyCheck, getStaffName } from "@/lib/booking/server-helpers";
import type { ConfirmApiResponse } from "@/lib/booking/types";
import { confirmRequestSchema } from "@/lib/booking/validation";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

interface BookingRow {
  id: string;
  reference: string;
  manage_token: string;
  staff_id: string;
  start_at: string;
  end_at: string;
  total_cents: number;
}

const BOT_MIN_ELAPSED_MS = 2000;

export async function POST(request: Request) {
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return jsonNotConfiguredError();
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({
    key: `confirm:${ip}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        code: "rate_limited",
        error: "Too many confirmation attempts. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_json", "Invalid request body.");
  }

  // Bot check: only treat as a bot if the neutral honeypot has a value AND
  // the form was submitted in under 2 seconds. Otherwise ignore the honeypot value.
  if (typeof body === "object" && body !== null) {
    const raw = body as Record<string, unknown>;
    const hpValue = typeof raw.tnb_hp_note === "string" ? raw.tnb_hp_note.trim() : "";
    const loadedAt = typeof raw.formLoadedAt === "number" ? raw.formLoadedAt : null;
    const elapsedMs = loadedAt !== null ? Date.now() - loadedAt : Number.POSITIVE_INFINITY;

    if (hpValue.length > 0 && elapsedMs < BOT_MIN_ELAPSED_MS) {
      const nowIso = new Date().toISOString();
      const fakeOk: ConfirmApiResponse = {
        bookingId: "00000000-0000-0000-0000-000000000000",
        reference: "RECEIVED",
        manageToken: "00000000-0000-0000-0000-000000000000",
        startAt: nowIso,
        endAt: nowIso,
        totalCents: null,
        staffId: "00000000-0000-0000-0000-000000000000",
        staffName: "Stylist",
      };
      return NextResponse.json(fakeOk, { status: 200 });
    }
  }

  const parsed = confirmRequestSchema.safeParse(body);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] ? String(issue.path[0]) : "form";
      if (!fields[key]) {
        fields[key] = issue.message;
      }
    }
    // Log failing field names only (never values or personal data)
    console.warn("[booking/confirm] validation_failed fields:", Object.keys(fields));
    return NextResponse.json(
      {
        code: "validation_failed",
        error: "Please check the highlighted fields and try again.",
        fields,
      },
      { status: 422 }
    );
  }

  try {
    const needsSafety = await bookingRequiresSafetyCheck(
      supabase,
      parsed.data.bookingId
    );
    if (needsSafety && !parsed.data.safetyConsent) {
      console.warn("[booking/confirm] validation_failed fields:", ["safetyConsent"]);
      return NextResponse.json(
        {
          code: "validation_failed",
          error: "Please complete the safety check consent before confirming your booking.",
          fields: {
            safetyConsent:
              "Please complete the safety check consent before confirming your booking.",
          },
        },
        { status: 422 }
      );
    }

    const { data, error } = await supabase.rpc("confirm_booking", {
      p_booking_id: parsed.data.bookingId,
      p_manage_token: parsed.data.manageToken,
      p_name: parsed.data.name,
      p_email: parsed.data.email,
      p_mobile: parsed.data.mobile,
      p_notes: parsed.data.notes ?? null,
      p_allergy_notes: parsed.data.allergyNotes ?? null,
      p_safety_consent: parsed.data.safetyConsent,
    });

    if (error) {
      return jsonDatabaseError(error);
    }

    const booking = (Array.isArray(data) ? data[0] : data) as BookingRow | undefined;
    if (!booking) {
      return jsonError(
        500,
        "confirm_failed",
        "Could not confirm your booking. Please try again."
      );
    }

    const staffName = booking.staff_id
      ? await getStaffName(supabase, booking.staff_id)
      : "Your Stylist";

    const response: ConfirmApiResponse = {
      bookingId: booking.id,
      reference: booking.reference,
      manageToken: booking.manage_token,
      startAt: new Date(booking.start_at).toISOString(),
      endAt: new Date(booking.end_at).toISOString(),
      totalCents: booking.total_cents === 0 ? null : booking.total_cents,
      staffId: booking.staff_id,
      staffName,
    };

    return NextResponse.json(response);
  } catch (err) {
    return jsonDatabaseError(err);
  }
}
