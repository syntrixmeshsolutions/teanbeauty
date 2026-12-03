import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseAnonKey, getSupabaseUrl } from "./config";

/**
 * Creates a cookie-aware Supabase client for Server Components,
 * Server Actions, and Route Handlers.
 */
export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();

  if (!url || !anonKey) {
    return null;
  }

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing user sessions.
        }
      },
    },
  });
}

export interface AuthenticatedRequestUser {
  userId: string;
  email: string | null;
  userMetadata: Record<string, unknown> | null;
  userClient: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
}

/**
 * Fast server-side auth lookup using local JWT claims first, with getUser() fallback.
 */
export async function getAuthenticatedUserFromRequest(options?: {
  requireEmail?: boolean;
}): Promise<AuthenticatedRequestUser | null> {
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore.getAll().some((c) => c.name.startsWith("sb-"));
  if (!hasAuthCookie) {
    return null;
  }

  const userClient = await createServerSupabaseClient();
  if (!userClient) {
    return null;
  }

  let userId: string | null = null;
  let email: string | null = null;
  let userMetadata: Record<string, unknown> | null = null;

  try {
    const { data: claimsData } = await userClient.auth.getClaims();
    if (claimsData?.claims?.sub) {
      userId = String(claimsData.claims.sub);
      if (typeof claimsData.claims.email === "string") {
        email = claimsData.claims.email;
      }
      const meta = claimsData.claims.user_metadata;
      if (meta && typeof meta === "object" && !Array.isArray(meta)) {
        userMetadata = meta as Record<string, unknown>;
      }
    }
  } catch {
    // Fallback below if local JWT claims check fails
  }

  if (!userId || (options?.requireEmail && !email)) {
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) {
      return null;
    }
    userId = user.id;
    email = user.email ?? null;
    userMetadata =
      user.user_metadata && typeof user.user_metadata === "object"
        ? (user.user_metadata as Record<string, unknown>)
        : null;
  }

  return { userId, email, userMetadata, userClient };
}

export function isCustomerBookingOwner(
  booking: {
    user_id?: string | null;
    profile_id?: string | null;
    guest_email?: string | null;
  },
  user: { userId: string; email: string | null }
): boolean {
  if (booking.user_id === user.userId || booking.profile_id === user.userId) {
    return true;
  }
  const normalizedUserEmail = (user.email ?? "").trim().toLowerCase();
  const normalizedGuestEmail = (booking.guest_email ?? "").trim().toLowerCase();
  return (
    normalizedUserEmail.length > 0 &&
    normalizedGuestEmail.length > 0 &&
    normalizedGuestEmail === normalizedUserEmail
  );
}
