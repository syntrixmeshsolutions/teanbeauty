import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import { checkRateLimit, getClientIp } from "@/lib/booking/rate-limit";
import { getStaffName, runBookingQuote } from "@/lib/booking/server-helpers";
import type { HoldApiResponse } from "@/lib/booking/types";
import { holdRequestSchema } from "@/lib/booking/validation";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

interface BookingRow {
  id: string;
  reference: string;
  manage_token: string;
  staff_id: string;
  hold_expires_at: string;
  start_at: string;
  end_at: string;
  total_cents: number;
}

export async function POST(request: Request) {
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return jsonNotConfiguredError();
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit({
    key: `hold:${ip}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        code: "rate_limited",
        error: "Too many booking requests in a short time. Please wait a moment and try again.",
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

  const parsed = holdRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  try {
    const { data, error } = await supabase.rpc("create_booking_hold", {
      p_start_at: parsed.data.startAt,
      p_items: parsed.data.items,
      p_staff_id: parsed.data.staffId ?? null,
      p_profile_id: null,
    });

    if (error) {
      return jsonDatabaseError(error);
    }

    const booking = (Array.isArray(data) ? data[0] : data) as BookingRow | undefined;
    if (!booking) {
      return jsonError(500, "hold_failed", "Could not hold this time. Please try again.");
    }

    const staffName = booking.staff_id
      ? await getStaffName(supabase, booking.staff_id)
      : "Your Stylist";

    // Determine whether total should be displayed as Price TBC (null)
    let totalCents: number | null = booking.total_cents;
    if (booking.total_cents === 0) {
      try {
        const quote = await runBookingQuote(supabase, parsed.data.items);
        totalCents = quote.totalCents;
      } catch {
        // Keep booking.total_cents fallback
      }
    }

    const response: HoldApiResponse = {
      bookingId: booking.id,
      reference: booking.reference,
      manageToken: booking.manage_token,
      holdExpiresAt: new Date(booking.hold_expires_at).toISOString(),
      startAt: new Date(booking.start_at).toISOString(),
      endAt: new Date(booking.end_at).toISOString(),
      totalCents,
      staffId: booking.staff_id,
      staffName,
    };

    return NextResponse.json(response, { status: 201 });
  } catch (err) {
    return jsonDatabaseError(err);
  }
}

