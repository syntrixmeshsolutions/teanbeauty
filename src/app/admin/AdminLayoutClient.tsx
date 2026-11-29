"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import styles from "./AdminLayout.module.css";

interface AdminLayoutClientProps {
  adminEmail: string;
  children: React.ReactNode;
}

export function AdminLayoutClient({ adminEmail, children }: AdminLayoutClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/");
      router.refresh();
    }
  };

  const navItems = [
    { label: "Bookings", href: "/admin", match: pathname === "/admin" || pathname.startsWith("/admin/bookings") },
    { label: "Services", href: "/admin/services", match: pathname.startsWith("/admin/services") },
    { label: "Settings", href: "/admin/settings", match: pathname.startsWith("/admin/settings") },
  ];

  return (
    <div className={styles.adminRoot}>
      <header className={styles.topNav}>
        <div className={styles.navContainer}>
          <div className={styles.brandGroup}>
            <Link href="/admin" className={styles.brandTitle}>
              Tea N Beauty
              <span className={styles.adminBadge}>Admin</span>
            </Link>

            <nav className={styles.navLinks} aria-label="Admin Navigation">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navLink} ${item.match ? styles.navLinkActive : ""}`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className={styles.userControls}>
            <Link href="/" target="_blank" rel="noopener noreferrer" className={styles.viewSiteLink}>
              <span>View Salon Site</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </Link>

            <span className={styles.adminEmailPill} title={`Signed in as ${adminEmail}`}>
              {adminEmail}
            </span>

            <button type="button" onClick={handleSignOut} className={styles.signOutBtn}>
              Sign out
            </button>

            <button
              type="button"
              className={styles.mobileMenuBtn}
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {mobileOpen ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </>
                ) : (
                  <>
                    <line x1="3" y1="12" x2="21" y2="12"></line>
                    <line x1="3" y1="6" x2="21" y2="6"></line>
                    <line x1="3" y1="18" x2="21" y2="18"></line>
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className={styles.mobileDrawer}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.mobileNavLink} ${item.match ? styles.mobileNavLinkActive : ""}`}
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/"
              className={styles.mobileNavLink}
              onClick={() => setMobileOpen(false)}
              target="_blank"
            >
              View Salon Site ↗
            </Link>
          </div>
        )}
      </header>

      <main className={styles.adminMain}>{children}</main>
    </div>
  );
}
