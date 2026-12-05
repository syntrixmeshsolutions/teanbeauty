import { LegalPageLayout } from "@/components/LegalPageLayout";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Legal Disclaimer",
  description:
    "General information, treatment safety, and preview placeholder disclaimer for the Tea N Beauty website.",
  path: "/legal-disclaimer",
});

export default function LegalDisclaimerPage() {
  return (
    <LegalPageLayout title="Legal Disclaimer" currentPath="/legal-disclaimer">
      <section>
        <h2>1. General information only</h2>
        <p>
          Content on the <strong>{SITE_CONFIG.name}</strong> website is provided
          for general salon information only. It is not medical or
          dermatological advice. Always let your therapist know about allergies,
          skin sensitivities, medications or medical conditions before a
          service.
        </p>
      </section>

      <section>
        <h2>2. Pending business contact details</h2>
        <p>
          Contact details (final street address, phone number, email address)
          and formal registration details ({SITE_CONFIG.legal.abn}) for{" "}
          {SITE_CONFIG.legal.registeredBusinessName} are awaiting final
          confirmation and update.
        </p>
      </section>

      <section>
        <h2>3. External links</h2>
        <p>
          Where this site links to external websites (such as government privacy
          resources), {SITE_CONFIG.name} is not responsible for the content or
          privacy practices of those external sites.
        </p>
      </section>
    </LegalPageLayout>
  );
}

