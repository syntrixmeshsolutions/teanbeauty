import Link from "next/link";
import { LegalPageLayout } from "@/components/LegalPageLayout";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "How Tea N Beauty handles personal and treatment-safety information under the Australian Privacy Act 1988 and the Australian Privacy Principles.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout title="Privacy Policy" currentPath="/privacy-policy">
      <section>
        <h2>1. Overview and Australian Privacy Law</h2>
        <p>
          {SITE_CONFIG.legal.registeredBusinessName} trading as{" "}
          <strong>{SITE_CONFIG.name}</strong> ({SITE_CONFIG.legal.abn}) respects
          your privacy. We handle personal information in accordance with the{" "}
          <strong>Australian Privacy Act 1988 (Cth)</strong> and the{" "}
          <strong>Australian Privacy Principles (APPs)</strong>.
        </p>
      </section>

      <section>
        <h2>2. Information collected on this website now (Phase 1)</h2>
        <p>
          During this initial website phase, online booking, accounts, payments
          and enquiry delivery are not yet active. We do not collect or store
          your contact details through this website at this stage. Your cookie
          preference choice is stored only on your own browser so the banner
          remembers your selection.
        </p>
      </section>

      <section>
        <h2>3. Information collected when online booking launches</h2>
        <p>
          When our online booking system opens, we will collect only the
          information reasonably necessary to schedule and safely carry out your
          appointments:
        </p>
        <ul>
          <li>
            Your name, email address, and mobile number for appointment
            confirmations, reminders and rescheduling.
          </li>
          <li>
            Treatment selection, preferred options (such as wax or threading),
            and appointment history.
          </li>
          <li>
            <strong>Allergy and skin sensitivity information:</strong> relevant
            health or skin-reaction details (for example, tint, henna, lash
            adhesive or skincare sensitivities) will be collected{" "}
            <strong>only with your consent</strong> as sensitive information under
            the Privacy Act solely for treatment safety.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. How we use and protect personal information</h2>
        <p>
          We use your information to confirm bookings in {SITE_CONFIG.timezoneLabel},
          prepare safely for treatments, respond to enquiries, and meet
          Australian legal or record-keeping obligations. We do not sell your
          personal information to third parties.
        </p>
        <p>
          Where third-party software providers (such as booking or database
          hosting) process records on our behalf, we take reasonable steps to
          ensure they protect your data in line with the APPs.
        </p>
      </section>

      <section>
        <h2>5. Access, correction and complaints</h2>
        <p>
          You may request access to, or correction of, any personal information
          we hold about you by emailing{" "}
          <a href={`mailto:${SITE_CONFIG.legal.privacyEmail}`}>
            {SITE_CONFIG.legal.privacyEmail}
          </a>
          . If you are not satisfied with our response, you may contact the
          Office of the Australian Information Commissioner (OAIC) at{" "}
          <a href="https://www.oaic.gov.au" target="_blank" rel="noreferrer">
            oaic.gov.au
          </a>
          .
        </p>
        <p>
          For browser cookie controls, see our{" "}
          <Link href="/cookie-policy">Cookie Policy</Link> or{" "}
          <Link href="/cookie-settings">Cookie Settings</Link>.
        </p>
      </section>
    </LegalPageLayout>
  );
}

