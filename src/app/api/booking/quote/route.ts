import { NextResponse } from "next/server";
import {
  jsonDatabaseError,
  jsonError,
  jsonNotConfiguredError,
  jsonValidationError,
} from "@/lib/booking/errors";
import { runBookingQuote } from "@/lib/booking/server-helpers";
import type { QuoteApiResponse } from "@/lib/booking/types";
import { quoteRequestSchema } from "@/lib/booking/validation";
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

  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonValidationError(parsed.error);
  }

  try {
    const quote = await runBookingQuote(supabase, parsed.data.items);
    const response: QuoteApiResponse = {
      blockMinutes: quote.blockMinutes,
      totalCents: quote.totalCents,
      durationLabel: quote.durationLabel,
    };
    return NextResponse.json(response);
  } catch (err) {
    return jsonDatabaseError(err);
  }
}

