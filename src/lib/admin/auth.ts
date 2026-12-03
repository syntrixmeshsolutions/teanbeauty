import "server-only";
import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import type { User, SupabaseClient } from "@supabase/supabase-js";

export type AdminVerifyResult =
  | {
      ok: true;
      user: User;
      adminEmail: string;
      adminClient: SupabaseClient;
    }
  | {
      ok: false;
      status: 401 | 403 | 500;
      error: string;
    };

/**
 * Server-only helper to verify that the incoming request is from an authenticated admin.
 * Memoized per request via React cache() so layout + page checks reuse the same result.
 */
export const verifyAdminSession = cache(async (): Promise<AdminVerifyResult> => {
  const userClient = await createServerSupabaseClient();
  if (!userClient) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required",
    };
  }

  const {
    data: { user },
  } = await userClient.auth.getUser();

  if (!user || !user.email) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required",
    };
  }

  const adminClient = getAdminSupabaseClient();
  if (!adminClient) {
    return {
      ok: false,
      status: 500,
      error: "Server configuration error: missing service role key",
    };
  }

  const normalizedEmail = user.email.trim().toLowerCase();

  const { data: adminRecord, error: adminQueryErr } = await adminClient
    .from("admins")
    .select("id, email")
    .ilike("email", normalizedEmail)
    .maybeSingle();

  if (adminQueryErr) {
    console.error("Error querying admins table:", adminQueryErr);
    return {
      ok: false,
      status: 500,
      error: "Failed to verify admin status",
    };
  }

  if (!adminRecord) {
    return {
      ok: false,
      status: 403,
      error: "Access denied: You are not authorized to access the admin portal",
    };
  }

  return {
    ok: true,
    user,
    adminEmail: normalizedEmail,
    adminClient,
  };
});
