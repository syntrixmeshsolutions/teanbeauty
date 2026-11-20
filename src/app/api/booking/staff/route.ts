import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import { fetchStaffForServices, runBookingQuote } from "@/lib/booking/server-helpers";
import type { StaffApiResponse } from "@/lib/booking/types";
import { staffRequestSchema } from "@/lib/booking/validation";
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

  const parsed = staffRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  try {
    const quote = await runBookingQuote(supabase, parsed.data.items);
    const staff = await fetchStaffForServices(supabase, quote.serviceIds);

    const response: StaffApiResponse = { staff };
    return NextResponse.json(response);
  } catch (err) {
    return jsonDatabaseError(err);
  }
}
