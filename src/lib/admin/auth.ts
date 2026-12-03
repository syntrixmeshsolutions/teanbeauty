import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { getAdminSupabaseClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminVerifyResult =
  | {
      ok: true;
      userId: string;
      adminEmail: string;
      adminClient: SupabaseClient;
    }
  | {
      ok: false;
      status: 401 | 403 | 500;
      error: string;
    };

const getCachedAdminEmails = unstable_cache(
  async (): Promise<string[]> => {
    const adminClient = getAdminSupabaseClient();
    if (!adminClient) return [];

    const { data, error } = await adminClient.from("admins").select("email");
    if (error || !data) {
      throw new Error(error?.message ?? "admins_fetch_failed");
    }

    return data
      .map((row) => String(row.email ?? "").trim().toLowerCase())
      .filter(Boolean);
  },
  ["admin-emails-v1"],
  {
    revalidate: 15,
    tags: ["admin-emails"],
  }
);

/**
 * Server-only helper to verify that the incoming request is from an authenticated admin.
 * Uses getClaims() + cached admin email allowlist in parallel, and memoizes per RSC render.
 */
export const verifyAdminSession = cache(async (): Promise<AdminVerifyResult> => {
  const adminClient = getAdminSupabaseClient();
  if (!adminClient) {
    return {
      ok: false,
      status: 500,
      error: "Server configuration error: missing service role key",
    };
  }

  const [userClient, cachedEmails] = await Promise.all([
    createServerSupabaseClient(),
    getCachedAdminEmails().catch(() => null),
  ]);

  if (!userClient) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required",
    };
  }

  let userId: string | null = null;
  let userEmail: string | null = null;

  // Verify JWT claims directly (uses JWKS locally on asymmetric keys or server check if needed)
  const { data: claimsData } = await userClient.auth.getClaims();
  if (claimsData?.claims?.sub) {
    userId = String(claimsData.claims.sub);
    if (typeof claimsData.claims.email === "string") {
      userEmail = claimsData.claims.email;
    }
  }

  // Fallback to getUser() only if claims didn't contain email
  if (!userId || !userEmail) {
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
    userId = user.id;
    userEmail = user.email;
  }

  const normalizedEmail = userEmail.trim().toLowerCase();

  let isAuthorized = cachedEmails !== null && cachedEmails.includes(normalizedEmail);

  // Fallback to live DB lookup on cache miss / recently added admin email
  if (!isAuthorized) {
    const { data: adminRecord, error: adminQueryErr } = await adminClient
      .from("admins")
      .select("id")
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

    isAuthorized = Boolean(adminRecord);
  }

  if (!isAuthorized) {
    return {
      ok: false,
      status: 403,
      error: "Access denied: You are not authorized to access the admin portal",
    };
  }

  return {
    ok: true,
    userId,
    adminEmail: normalizedEmail,
    adminClient,
  };
});
