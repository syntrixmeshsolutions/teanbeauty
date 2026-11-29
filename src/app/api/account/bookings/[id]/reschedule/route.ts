import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import { readSiteSettings } from "@/lib/booking/server-helpers";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: bookingId } = await params;

  const userClient = await createServerSupabaseClient();
  if (!userClient) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const {
    data: { user },
  } = await userClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { newStartAt } = (body as { newStartAt?: string }) ?? {};
  if (!newStartAt || Number.isNaN(Date.parse(newStartAt))) {
    return NextResponse.json(
      { error: "A valid new start time is required." },
      { status: 400 }
    );
  }

  const adminClient = getAdminSupabaseClient();
  if (!adminClient) {
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }

  // 1. Verify ownership and status
  const { data: booking, error: fetchErr } = await adminClient
    .from("bookings")
    .select("id, status, start_at, guest_email, user_id, profile_id")
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const userEmail = (user.email ?? "").trim().toLowerCase();
  const guestEmail = (booking.guest_email ?? "").trim().toLowerCase();
  const isOwner =
    booking.user_id === user.id ||
    booking.profile_id === user.id ||
    (guestEmail.length > 0 && guestEmail === userEmail);

  if (!isOwner) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (booking.status !== "confirmed") {
    return NextResponse.json(
      { error: "Only confirmed bookings can be rescheduled." },
      { status: 400 }
    );
  }

  // 2. Verify cancellation cutoff from site_settings
  const settings = await readSiteSettings(adminClient);
  const cutoffMs = settings.cancellation_cutoff_hours * 60 * 60 * 1000;
  const startMs = Date.parse(booking.start_at);
  const msUntilAppointment = startMs - Date.now();

  if (msUntilAppointment < cutoffMs) {
    return NextResponse.json(
      {
        code: "too_late_to_reschedule",
        error: `Online rescheduling is only available up to ${settings.cancellation_cutoff_hours} hours before your appointment. Please contact the salon directly on (03) 9000 0000.`,
      },
      { status: 400 }
    );
  }

  // 3. Call stored procedure or atomic update
  const { error: rpcErr } = await adminClient.rpc(
    "reschedule_booking",
    {
      p_booking_id: bookingId,
      p_user_id: user.id,
      p_new_start_at: newStartAt,
    }
  );

  if (rpcErr) {
    if (rpcErr.message.includes("slot_unavailable")) {
      return NextResponse.json(
        {
          code: "slot_unavailable",
          error: "That time slot is no longer available. Please select another time.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: rpcErr.message || "Failed to reschedule booking. Please try again." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    bookingId,
    newStartAt,
  });
}
