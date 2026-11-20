import Link from "next/link";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import { LEGAL_NAV_LINKS, MAIN_NAV_LINKS } from "@/config/site";
import { SERVICE_CATEGORIES } from "@/data/services";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Site Map",
  description:
    "HTML site map listing all public pages, service categories and policy documents on Tea N Beauty.",
  path: "/sitemap-page",
});

export default function SitemapPage() {
  return (
    <LegalPageLayout
      title="HTML Site Map"
      eyebrow="Navigation Directory"
      currentPath="/sitemap-page"
    >
      <section>
        <h2>Main pages</h2>
        <ul>
          <li>
            <Link href="/">Home</Link>
          </li>
          {MAIN_NAV_LINKS.map((item) => (
            <li key={item.href}>
              <Link href={item.href}>{item.label}</Link>
            </li>
          ))}
          <li>
            <Link href="/book">Book now</Link>
          </li>
        </ul>
      </section>

      <section>
        <h2>Service categories</h2>
        <ul>
          {SERVICE_CATEGORIES.map((category) => (
            <li key={category.slug}>
              <Link href={`/services#${category.slug}`}>{category.category}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Policies &amp; legal</h2>
        <ul>
          {LEGAL_NAV_LINKS.map((item) => (
            <li key={item.href}>
              <Link href={item.href}>{item.label}</Link>
            </li>
          ))}
        </ul>
      </section>
    </LegalPageLayout>
  );
}

