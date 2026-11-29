import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const origin = requestUrl.origin;
  const next = requestUrl.searchParams.get("next") ?? "/account";

  if (code) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        // Safe redirect to relative path on the same origin
        const redirectPath = next.startsWith("/") ? next : "/account";
        return NextResponse.redirect(`${origin}${redirectPath}`);
      }
      console.error("[auth/callback] exchangeCodeForSession error:", error.message);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
