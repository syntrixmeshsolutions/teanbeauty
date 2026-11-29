"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { MAIN_NAV_LINKS, SITE_CONFIG } from "@/config/site";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./SiteHeader.module.css";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const menuOpen = openForPath === pathname;
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    try {
      const supabase = createBrowserSupabaseClient();
      supabase.auth.getUser().then(({ data }) => {
        setUser(data.user);
      });

      const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
      });

      return () => {
        authListener.subscription.unsubscribe();
      };
    } catch {
      // Supabase unconfigured or network failure fallback
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/admin/check")
      .then((res) => res.json())
      .then((data) => {
        if (active) setIsAdmin(Boolean(data.isAdmin));
      })
      .catch(() => {
        if (active) setIsAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenForPath(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const closeMenu = () => setOpenForPath(null);

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } finally {
      setUser(null);
      closeMenu();
      router.push("/");
      router.refresh();
    }
  };

  const displayName = user
    ? (user.user_metadata?.full_name?.split(" ")[0] ||
       user.user_metadata?.name?.split(" ")[0] ||
       user.email?.split("@")[0] ||
       "Account")
    : null;

  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.brandLink} aria-label="Tea N Beauty — Home">
          <Image
            src={SITE_CONFIG.logo.src}
            alt={SITE_CONFIG.logo.alt}
            width={SITE_CONFIG.logo.width}
            height={SITE_CONFIG.logo.height}
            priority
            className={styles.brandLogo}
          />
        </Link>

        <nav className={styles.desktopNav} aria-label="Main navigation">
          <ul className={styles.navList}>
            {MAIN_NAV_LINKS.map((link) => {
              const isCurrent = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={styles.navLink}
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
            {user ? (
              <>
                {user && isAdmin && (
                  <li>
                    <Link
                      href="/admin"
                      className={styles.navLink}
                      style={{ color: "#CB6AA5", fontWeight: 600 }}
                    >
                      Admin
                    </Link>
                  </li>
                )}
                <li>
                  <Link
                    href="/account"
                    className={styles.navLink}
                    aria-current={pathname === "/account" ? "page" : undefined}
                  >
                    Hi, {displayName}
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    className={styles.signOutBtn}
                    onClick={handleSignOut}
                  >
                    Sign out
                  </button>
                </li>
              </>
            ) : (
              <li>
                <Link
                  href="/login"
                  className={styles.navLink}
                  aria-current={pathname === "/login" ? "page" : undefined}
                >
                  Login
                </Link>
              </li>
            )}
          </ul>
          <Link href="/book" className="btn btn-primary">
            Book now
          </Link>
        </nav>

        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          onClick={() => setOpenForPath(menuOpen ? null : pathname)}
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
      </div>

      {menuOpen ? (
        <div id="mobile-nav-drawer" className={styles.mobileDrawer}>
          <nav className="container" aria-label="Mobile navigation">
            <ul className={styles.mobileList}>
              <li>
                <Link
                  href="/"
                  className={styles.mobileLink}
                  aria-current={pathname === "/" ? "page" : undefined}
                  onClick={closeMenu}
                >
                  Home
                </Link>
              </li>
              {MAIN_NAV_LINKS.map((link) => {
                const isCurrent = pathname === link.href;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className={styles.mobileLink}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={closeMenu}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              })}
              {user ? (
                <>
                  {user && isAdmin && (
                    <li>
                      <Link
                        href="/admin"
                        className={styles.mobileLink}
                        style={{ color: "#CB6AA5", fontWeight: 600 }}
                        onClick={closeMenu}
                      >
                        Admin Portal
                      </Link>
                    </li>
                  )}
                  <li>
                    <Link
                      href="/account"
                      className={styles.mobileLink}
                      aria-current={pathname === "/account" ? "page" : undefined}
                      onClick={closeMenu}
                    >
                      My Account ({displayName})
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={styles.mobileSignOutBtn}
                      onClick={handleSignOut}
                    >
                      Sign out
                    </button>
                  </li>
                </>
              ) : (
                <li>
                  <Link
                    href="/login"
                    className={styles.mobileLink}
                    aria-current={pathname === "/login" ? "page" : undefined}
                    onClick={closeMenu}
                  >
                    Login / Sign in
                  </Link>
                </li>
              )}
            </ul>
            <div className={styles.mobileBookWrap}>
              <Link
                href="/book"
                className="btn btn-primary"
                style={{ width: "100%" }}
                onClick={closeMenu}
              >
                Book now
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
