import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import {
  isValidAustralianMobile,
  MOBILE_ERROR_MESSAGE,
  normalizeAustralianMobile,
} from "@/lib/booking/validation";

export async function GET() {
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

  const client = getAdminSupabaseClient() ?? userClient;
  const { data: profile } = await client
    .from("profiles")
    .select("first_name, last_name, email, mobile, marketing_consent")
    .eq("id", user.id)
    .maybeSingle();

  return NextResponse.json({
    profile: {
      firstName: profile?.first_name ?? "",
      lastName: profile?.last_name ?? "",
      email: profile?.email ?? user.email ?? "",
      mobile: profile?.mobile ?? "",
      marketingConsent: Boolean(profile?.marketing_consent),
    },
  });
}

export async function PATCH(request: Request) {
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

  const client = getAdminSupabaseClient() ?? userClient;
  const { data: updated, error } = await client
    .from("profiles")
    .upsert(
      {
        id: user.id,
        first_name: firstName,
        last_name: lastName || null,
        email: user.email ?? null,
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
      email: updated.email ?? user.email ?? "",
      mobile: updated.mobile ?? "",
      marketingConsent: Boolean(updated.marketing_consent),
    },
  });
}
