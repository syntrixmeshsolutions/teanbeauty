"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

function GoogleIcon() {
  return (
    <svg className={styles.googleIcon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.14z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.25 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.25 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("redirect") ?? searchParams.get("next") ?? "/account";
  const errorParam = searchParams.get("error");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    errorParam === "auth_failed"
      ? "Google sign-in could not be completed. Please try again."
      : null
  );

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const supabase = createBrowserSupabaseClient();
      const redirectUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        next
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl,
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setLoading(false);
      }
    } catch {
      setErrorMessage("Could not connect to authentication service. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className={styles.card}>
      <span className={styles.eyebrow}>Client Area</span>
      <h1 className={styles.title}>Sign in to Tea N Beauty</h1>
      <p className={styles.subcopy}>
        Sign in to view your appointments, reschedule upcoming visits, or view
        past treatment notes.
      </p>

      {errorMessage ? (
        <div className={styles.errorBanner} role="alert">
          {errorMessage}
        </div>
      ) : null}

      <button
        type="button"
        className={styles.googleBtn}
        onClick={handleGoogleSignIn}
        disabled={loading}
      >
        <GoogleIcon />
        <span>{loading ? "Connecting to Google..." : "Continue with Google"}</span>
      </button>

      <div>
        <Link href="/book" className={styles.guestLink}>
          Or continue as guest to book &rarr;
        </Link>
      </div>

      <div className={styles.footerNotes}>
        <p>
          By signing in, you agree to our{" "}
          <Link href="/terms-and-conditions">Terms &amp; Conditions</Link> and{" "}
          <Link href="/privacy-policy">Privacy Policy</Link>.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <section className={styles.section} aria-labelledby="login-heading">
      <div className="container">
        <Suspense fallback={<div className={styles.card}>Loading sign in...</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </section>
  );
}
