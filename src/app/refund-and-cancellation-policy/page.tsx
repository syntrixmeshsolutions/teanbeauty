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
        <h2>1. Notice period for changes &amp; cancellations</h2>
        <p>
          We kindly ask for at least{" "}
          <strong>{SITE_CONFIG.legal.cancellationNoticeHours} hours&apos; notice</strong>{" "}
          (measured in {SITE_CONFIG.timezoneLabel}) if you need to reschedule or
          cancel your appointment so another client can book that time. You can
          reschedule or cancel eligible bookings from your account page.
        </p>
      </section>

      <section>
        <h2>2. Late cancellations &amp; missed appointments</h2>
        <p>
          For cancellations inside the{" "}
          {SITE_CONFIG.legal.cancellationNoticeHours}-hour window or if you are
          unable to attend unexpectedly, please call us directly on{" "}
          <a href={SITE_CONFIG.contact.phoneHref}>{SITE_CONFIG.contact.phoneDisplay}</a>{" "}
          as early as possible.
        </p>
      </section>

      <section>
        <h2>3. Late arrivals</h2>
        <p>
          Please arrive a few minutes early to settle in. If you arrive more
          than {SITE_CONFIG.legal.lateArrivalGraceMinutes} minutes late, we may
          need to shorten or reschedule your appointment so later clients are
          not delayed.
        </p>
      </section>

      <section>
        <h2>4. Refunds &amp; Australian Consumer Law</h2>
        <p>
          Any service payments or remedies are handled in full accordance with the{" "}
          <strong>Australian Consumer Law</strong>. If you are unhappy with a
          treatment, please contact us promptly at{" "}
          <a href={`mailto:${SITE_CONFIG.contact.email}`}>
            {SITE_CONFIG.contact.email}
          </a>{" "}
          so we can review and put things right.
        </p>
      </section>
    </LegalPageLayout>
  );
}
