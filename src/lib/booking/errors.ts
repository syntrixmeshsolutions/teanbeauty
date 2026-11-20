import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export interface MappedBookingError {
  status: number;
  code: string;
  error: string;
}

const DB_ERROR_MAP: Record<string, MappedBookingError> = {
  no_services: {
    status: 400,
    code: "no_services",
    error: "Please choose at least one treatment to continue.",
  },
  too_many_services: {
    status: 400,
    code: "too_many_services",
    error: "That is more treatments than can be booked in a single appointment.",
  },
  invalid_service: {
    status: 400,
    code: "invalid_service",
    error: "One of the selected treatments is no longer available.",
  },
  duplicate_service: {
    status: 400,
    code: "duplicate_service",
    error: "Each treatment can only be added once per booking.",
  },
  invalid_option: {
    status: 400,
    code: "invalid_option",
    error: "The selected treatment option is not valid. Please re-select it.",
  },
  option_required: {
    status: 400,
    code: "option_required",
    error: "Please choose an option for every treatment that requires one.",
  },
  slot_unavailable: {
    status: 409,
    code: "slot_unavailable",
    error: "Sorry, someone just took that time. Please pick another slot.",
  },
  booking_not_found: {
    status: 404,
    code: "booking_not_found",
    error: "We could not find that booking hold. Please choose a new time.",
  },
  hold_expired: {
    status: 410,
    code: "hold_expired",
    error: "Your held time has expired. Please choose another available slot.",
  },
  too_late_to_cancel: {
    status: 409,
    code: "too_late_to_cancel",
    error: "This booking is inside the cancellation cutoff window.",
  },
  not_cancellable: {
    status: 409,
    code: "not_cancellable",
    error: "This booking can no longer be changed or released.",
  },
};

export function mapDatabaseError(err: unknown): MappedBookingError {
  const message =
    typeof err === "object" && err !== null && "message" in err && typeof err.message === "string"
      ? err.message
      : "";

  for (const [key, mapped] of Object.entries(DB_ERROR_MAP)) {
    if (message.includes(key)) {
      return mapped;
    }
  }

  return {
    status: 500,
    code: "booking_error",
    error: "Something went wrong while processing your booking. Please try again.",
  };
}

export function jsonError(status: number, code: string, error: string) {
  return NextResponse.json({ code, error }, { status });
}

export function jsonDatabaseError(err: unknown) {
  const mapped = mapDatabaseError(err);
  return jsonError(mapped.status, mapped.code, mapped.error);
}

export function jsonValidationError(err: ZodError) {
  const first = err.issues[0];
  return jsonError(
    400,
    "validation_error",
    first?.message ?? "Please check the information provided and try again."
  );
}

export function jsonNotConfiguredError() {
  return jsonError(
    503,
    "booking_not_configured",
    "Online booking is not configured yet. Please contact the salon directly."
  );
}

