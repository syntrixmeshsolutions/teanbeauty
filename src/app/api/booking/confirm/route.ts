import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
} from "@/lib/booking/errors";
import { checkRateLimit, getClientIp } from "@/lib/booking/rate-limit";
import type { ConfirmApiResponse } from "@/lib/booking/types";
import { confirmRequestSchema } from "@/lib/booking/validation";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

interface BookingRow {
  id: string;
  reference: string;
  manage_token: string;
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

  // Detect logged in user session only if Supabase auth cookie is present
  let activeUserId: string | null = null;
  try {
    const cookieStore = await cookies();
    const hasAuthCookie = cookieStore.getAll().some((c) => c.name.startsWith("sb-"));
    if (hasAuthCookie) {
      const userClient = await createServerSupabaseClient();
      if (userClient) {
        const { data: userData } = await userClient.auth.getUser();
        activeUserId = userData.user?.id ?? null;
      }
    }
  } catch {
    // Session read error fallback
  }

  try {
    const { data, error } = await supabase.rpc("confirm_booking", {
      p_booking_id: parsed.data.bookingId,
      p_manage_token: parsed.data.manageToken,
      p_name: parsed.data.name,
      p_email: parsed.data.email,
      p_mobile: parsed.data.mobile,
      p_allergies: parsed.data.allergies ?? null,
      p_skin_conditions: parsed.data.skinConditions ?? null,
      p_pregnancy: parsed.data.pregnancy ?? null,
      p_recent_treatments: parsed.data.recentTreatments ?? null,
      p_other_notes: parsed.data.otherNotes ?? parsed.data.notes ?? null,
      p_confirmed_accurate: parsed.data.confirmedAccurate,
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

    // Link user_id / profile_id and sync contact details onto profile for future bookings
    let targetProfileId: string | null = activeUserId ?? null;
    const trimmedEmail = parsed.data.email?.trim() ?? "";

    if (!targetProfileId && trimmedEmail) {
      const { data: profileMatch } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", trimmedEmail)
        .maybeSingle();
      targetProfileId = profileMatch?.id ?? null;
    }

    if (targetProfileId) {
      const trimmedMobile = parsed.data.mobile?.trim() || null;
      const nameParts = (parsed.data.name ?? "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const parsedFirstName = nameParts[0] || null;
      const parsedLastName =
        nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;

      const [, existingProfileRes] = await Promise.all([
        supabase
          .from("bookings")
          .update({ user_id: targetProfileId, profile_id: targetProfileId })
          .eq("id", booking.id),
        supabase
          .from("profiles")
          .select("first_name, last_name, email, mobile")
          .eq("id", targetProfileId)
          .maybeSingle(),
      ]);

      const existingProfile = existingProfileRes.data as {
        first_name?: string | null;
        last_name?: string | null;
        email?: string | null;
        mobile?: string | null;
      } | null;

      const profilePatch: Record<string, string> = {};
      if (trimmedMobile && trimmedMobile !== existingProfile?.mobile) {
        profilePatch.mobile = trimmedMobile;
      }
      if (!existingProfile?.first_name && parsedFirstName) {
        profilePatch.first_name = parsedFirstName;
      }
      if (!existingProfile?.last_name && parsedLastName) {
        profilePatch.last_name = parsedLastName;
      }
      if (!existingProfile?.email && trimmedEmail) {
        profilePatch.email = trimmedEmail.toLowerCase();
      }

      if (Object.keys(profilePatch).length > 0) {
        await supabase
          .from("profiles")
          .upsert({ id: targetProfileId, ...profilePatch }, { onConflict: "id" });
      }
    }

    const response: ConfirmApiResponse = {
      bookingId: booking.id,
      reference: booking.reference,
      manageToken: booking.manage_token,
      startAt: new Date(booking.start_at).toISOString(),
      endAt: new Date(booking.end_at).toISOString(),
      totalCents: booking.total_cents === 0 ? null : booking.total_cents,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (err) {
    return jsonDatabaseError(err);
  }
}
