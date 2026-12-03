import { NextResponse } from "next/server";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedUserFromRequest } from "@/lib/supabase/server-client";
import {
  isValidAustralianMobile,
  MOBILE_ERROR_MESSAGE,
  normalizeAustralianMobile,
} from "@/lib/booking/validation";

function splitDisplayName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : "",
  };
}

export async function GET() {
  const authUser = await getAuthenticatedUserFromRequest({ requireEmail: true });
  if (!authUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const client = getAdminSupabaseClient() ?? authUser.userClient;
  const userEmail = (authUser.email ?? "").trim().toLowerCase();

  let recentBookingsQuery = client
    .from("bookings")
    .select("guest_name, guest_email, guest_mobile")
    .order("created_at", { ascending: false })
    .limit(10);

  if (userEmail) {
    recentBookingsQuery = recentBookingsQuery.or(
      `user_id.eq.${authUser.userId},profile_id.eq.${authUser.userId},guest_email.ilike.${userEmail}`
    );
  } else {
    recentBookingsQuery = recentBookingsQuery.or(
      `user_id.eq.${authUser.userId},profile_id.eq.${authUser.userId}`
    );
  }

  const [profileRes, bookingsRes] = await Promise.all([
    client
      .from("profiles")
      .select("first_name, last_name, email, mobile, marketing_consent")
      .eq("id", authUser.userId)
      .maybeSingle(),
    recentBookingsQuery,
  ]);

  const profile = profileRes.data as {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
    mobile?: string | null;
    marketing_consent?: boolean | null;
  } | null;

  const recentBookings = (bookingsRes.data ?? []) as Array<{
    guest_name: string | null;
    guest_email: string | null;
    guest_mobile: string | null;
  }>;

  const bookingMobile =
    recentBookings.find((b) => Boolean(b.guest_mobile?.trim()))?.guest_mobile?.trim() ?? "";
  const bookingName =
    recentBookings.find((b) => Boolean(b.guest_name?.trim()))?.guest_name?.trim() ?? "";
  const bookingEmail =
    recentBookings.find((b) => Boolean(b.guest_email?.trim()))?.guest_email?.trim() ?? "";

  const meta = authUser.userMetadata ?? {};
  const metaFullName =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    "";
  const splitBooking = splitDisplayName(bookingName);
  const splitMeta = splitDisplayName(metaFullName);
  const metaFirst =
    (typeof meta.first_name === "string" && meta.first_name.trim()) ||
    splitMeta.firstName;
  const metaLast =
    (typeof meta.last_name === "string" && meta.last_name.trim()) ||
    splitMeta.lastName;

  const firstName =
    profile?.first_name?.trim() || splitBooking.firstName || metaFirst || "";
  const lastName =
    profile?.last_name?.trim() || splitBooking.lastName || metaLast || "";
  const email = profile?.email?.trim() || authUser.email || bookingEmail || "";
  const mobile = profile?.mobile?.trim() || bookingMobile || "";

  // Backfill profile if bookings/auth metadata supplied fields missing in profiles
  const backfill: Record<string, string> = {};
  if (!profile?.mobile?.trim() && mobile) backfill.mobile = mobile;
  if (!profile?.first_name?.trim() && firstName) backfill.first_name = firstName;
  if (!profile?.last_name?.trim() && lastName) backfill.last_name = lastName;
  if (!profile?.email?.trim() && email) backfill.email = email.toLowerCase();

  if (Object.keys(backfill).length > 0) {
    await client
      .from("profiles")
      .upsert({ id: authUser.userId, ...backfill }, { onConflict: "id" });
  }

  return NextResponse.json({
    profile: {
      firstName,
      lastName,
      email,
      mobile,
      marketingConsent: Boolean(profile?.marketing_consent),
    },
  });
}

export async function PATCH(request: Request) {
  const authUser = await getAuthenticatedUserFromRequest({ requireEmail: true });
  if (!authUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const lastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 60) : "";
  const rawMobile = typeof body.mobile === "string" ? body.mobile.trim() : "";
  const marketingConsent = Boolean(body.marketingConsent);

  if (firstName.length < 1) {
    return NextResponse.json({ error: "First name is required." }, { status: 400 });
  }

  let normalizedMobile: string | null = null;
  if (rawMobile.length > 0) {
    if (!isValidAustralianMobile(rawMobile)) {
      return NextResponse.json({ error: MOBILE_ERROR_MESSAGE }, { status: 400 });
    }
    normalizedMobile = normalizeAustralianMobile(rawMobile);
  }

  const client = getAdminSupabaseClient() ?? authUser.userClient;
  const { data: updated, error } = await client
    .from("profiles")
    .upsert(
      {
        id: authUser.userId,
        first_name: firstName,
        last_name: lastName || null,
        email: authUser.email ?? null,
        mobile: normalizedMobile,
        marketing_consent: marketingConsent,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )
    .select("first_name, last_name, email, mobile, marketing_consent")
    .single();

  if (error || !updated) {
    console.error("[account/profile] update failed:", error?.message);
    return NextResponse.json({ error: "Could not save profile." }, { status: 500 });
  }

  return NextResponse.json({
    profile: {
      firstName: updated.first_name ?? "",
      lastName: updated.last_name ?? "",
      email: updated.email ?? authUser.email ?? "",
      mobile: updated.mobile ?? "",
      marketingConsent: Boolean(updated.marketing_consent),
    },
  });
}
