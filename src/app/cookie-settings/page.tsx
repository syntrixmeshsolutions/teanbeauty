import Link from "next/link";
import { CookiePreferencesPanel } from "@/components/CookiePreferencesPanel";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Cookie Settings",
  description:
    "Review and update your cookie consent preferences for the Tea N Beauty website.",
  path: "/cookie-settings",
});

export default function CookieSettingsPage() {
  return (
    <LegalPageLayout
      title="Cookie Settings"
      eyebrow="Privacy Controls"
      currentPath="/cookie-settings"
    >
      <section>
        <h2>Choose which cookies this browser allows</h2>
        <p>
          Adjust your preferences below and save them to this browser. For more
          detail on each category, read our{" "}
          <Link href="/cookie-policy">Cookie Policy</Link>.
        </p>
      </section>

      <CookiePreferencesPanel />
    </LegalPageLayout>
  );
}

