import Link from "next/link";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Terms & Conditions",
  description:
    "Website and salon appointment terms and conditions for Tea N Beauty in Melbourne, Victoria.",
  path: "/terms-and-conditions",
});

export default function TermsAndConditionsPage() {
  return (
    <LegalPageLayout
      title="Terms & Conditions"
      currentPath="/terms-and-conditions"
    >
      <section>
        <h2>1. About these terms</h2>
        <p>
          These Terms &amp; Conditions apply to your use of the{" "}
          <strong>{SITE_CONFIG.name}</strong> website operated by{" "}
          {SITE_CONFIG.legal.registeredBusinessName} ({SITE_CONFIG.legal.abn}),
          located at {SITE_CONFIG.legal.registeredAddress}. By browsing this
          site, you agree to these terms.
        </p>
      </section>

      <section>
        <h2>2. Services, durations and pricing</h2>
        <p>
          Service descriptions, treatment options and estimated durations are
          published as a guide. During this preview phase, treatment prices are
          listed as <strong>Price TBC</strong> and will be confirmed prior to
          launch.
        </p>
        <p>
          All salon opening hours and appointment times refer to{" "}
          <strong>{SITE_CONFIG.timezoneLabel}</strong> ({SITE_CONFIG.timezone}).
        </p>
      </section>

      <section>
        <h2>3. Treatment suitability and client disclosures</h2>
        <p>
          For your safety, please tell your therapist before any treatment if
          you have known allergies, sensitive skin, eye conditions, recent
          chemical peels, prescription topical retinoids, or any health factor
          that may affect waxing, tinting, henna, lamination, lash extensions or
          facials. We may recommend a patch test or an alternative service where
          appropriate.
        </p>
      </section>

      <section>
        <h2>4. Bookings and cancellations</h2>
        <p>
          Online booking is not yet active. Once launched, appointments will be
          subject to our{" "}
          <Link href="/refund-and-cancellation-policy">
            Refund &amp; Cancellation Policy
          </Link>
          .
        </p>
      </section>

      <section>
        <h2>5. Australian Consumer Law</h2>
        <p>
          Nothing in these terms limits or excludes any rights or guarantees you
          have under the <strong>Australian Consumer Law</strong> (Schedule 2 of
          the Competition and Consumer Act 2010 (Cth)).
        </p>
      </section>

      <section>
        <h2>6. Governing law</h2>
        <p>
          These terms are governed by the laws of Victoria, Australia.
        </p>
      </section>
    </LegalPageLayout>
  );
}
