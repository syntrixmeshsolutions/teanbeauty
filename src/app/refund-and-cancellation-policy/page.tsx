import { LegalPageLayout } from "@/components/LegalPageLayout";
import { SITE_CONFIG } from "@/config/site";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Refund & Cancellation Policy",
  description:
    "Draft cancellation, rescheduling, late arrival and refund guidelines for Tea N Beauty in Melbourne.",
  path: "/refund-and-cancellation-policy",
});

export default function RefundAndCancellationPolicyPage() {
  return (
    <LegalPageLayout
      title="Refund & Cancellation Policy"
      currentPath="/refund-and-cancellation-policy"
    >
      <section>
        <h2>1. Placeholder notice period</h2>
        <p>
          [Placeholder — to be confirmed by client] We kindly ask for at least{" "}
          <strong>{SITE_CONFIG.legal.cancellationNoticeHours} hours&apos; notice</strong>{" "}
          (measured in {SITE_CONFIG.timezoneLabel}) if you need to reschedule or
          cancel your appointment so another client can book that time.
        </p>
      </section>

      <section>
        <h2>2. Late cancellations &amp; missed appointments</h2>
        <p>
          [Placeholder rules — confirm deposit/fee terms before Phase 2
          online booking opens.] Late cancellations inside the{" "}
          {SITE_CONFIG.legal.cancellationNoticeHours}-hour window or missed
          appointments without notice may incur a cancellation fee or forfeit of
          any booking deposit once online payments are enabled.
        </p>
      </section>

      <section>
        <h2>3. Late arrivals</h2>
        <p>
          [Placeholder — confirm grace period] Please arrive a few minutes early
          to settle in. If you arrive more than{" "}
          {SITE_CONFIG.legal.lateArrivalGraceMinutes} minutes late, we may need
          to shorten or reschedule your appointment so later clients are not
          delayed.
        </p>
      </section>

      <section>
        <h2>4. Refunds &amp; Australian Consumer Law</h2>
        <p>
          Prepaid deposits or future service payments are non-refundable for
          change of mind outside the notice window, except where a refund or
          remedy is required under the{" "}
          <strong>Australian Consumer Law</strong>. If you are unhappy with a
          treatment, please contact us within [placeholder: 48 hours] at{" "}
          <a href={`mailto:${SITE_CONFIG.contact.email}`}>
            {SITE_CONFIG.contact.email}
          </a>{" "}
          so we can review and put things right.
        </p>
      </section>
    </LegalPageLayout>
  );
}
