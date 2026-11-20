import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import { releaseRequestSchema } from "@/lib/booking/validation";
import { getAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = getAdminSupabaseClient();
  if (!supabase) {
    return jsonNotConfiguredError();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "invalid_json", "Invalid request body.");
  }

  const parsed = releaseRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  try {
    // Only release active holds (never accidentally cancel an already-confirmed booking)
    const { data: existing } = await supabase
      .from("bookings")
      .select("status")
      .eq("id", parsed.data.bookingId)
      .eq("manage_token", parsed.data.manageToken)
      .maybeSingle();

    if (!existing || existing.status !== "held") {
      return NextResponse.json({ released: true });
    }

    const { error } = await supabase.rpc("cancel_booking", {
      p_booking_id: parsed.data.bookingId,
      p_manage_token: parsed.data.manageToken,
      p_reason: "hold_released_by_customer",
    });

    if (error) {
      const msg = error.message ?? "";
      if (msg.includes("not_cancellable") || msg.includes("booking_not_found")) {
        return NextResponse.json({ released: true });
      }
      return jsonDatabaseError(error);
    }

    return NextResponse.json({ released: true });
  } catch (err) {
    return jsonDatabaseError(err);
  }
}
