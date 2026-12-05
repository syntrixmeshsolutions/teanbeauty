import Link from "next/link";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Cookie Policy",
  description:
    "Details of strictly necessary and optional cookie categories used by the Tea N Beauty website.",
  path: "/cookie-policy",
});

export default function CookiePolicyPage() {
  return (
    <LegalPageLayout title="Cookie Policy" currentPath="/cookie-policy">
      <section>
        <h2>1. What cookies are</h2>
        <p>
          Cookies and browser storage are small pieces of data saved on your
          device when you visit a website. They help the site remember choices
          such as your cookie consent preferences.
        </p>
      </section>

      <section>
        <h2>2. Categories we use</h2>
        <ul>
          <li>
            <strong>Strictly necessary:</strong> Always active to store your
            consent preference record (<code>tnb_cookie_consent</code>) and
            keep basic site behaviour working reliably.
          </li>
          <li>
            <strong>Analytics (optional):</strong> Intended to help understand
            overall page visits and improve navigation. No third-party analytics
            scripts are currently active, and this category stays off unless you
            opt in.
          </li>
          <li>
            <strong>Marketing (optional):</strong> Reserved for future
            promotional measurement if ever introduced. Off unless you opt in.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. Managing your preferences</h2>
        <p>
          You can change or withdraw your consent at any time on our{" "}
          <Link href="/cookie-settings">Cookie Settings</Link> page or via your
          browser privacy controls. Questions can also be sent to{" "}
          <a href={`mailto:${SITE_CONFIG.legal.privacyEmail}`}>
            {SITE_CONFIG.legal.privacyEmail}
          </a>
          .
        </p>
      </section>
    </LegalPageLayout>
  );
}

