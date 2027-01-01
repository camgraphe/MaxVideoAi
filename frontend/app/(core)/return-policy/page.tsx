import type { Metadata } from 'next';
import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';
import { buildSeoMetadata } from '@/lib/seo/metadata';

export function generateMetadata(): Metadata {
  return buildSeoMetadata({
    locale: 'en',
    title: 'Refund & Return Policy | MaxVideoAI',
    description: 'Refund and return policy for MaxVideoAI digital AI video generation credits and services.',
    englishPath: '/return-policy',
    availableLocales: ['en'],
    canonicalOverride: 'https://maxvideoai.com/return-policy',
    ogType: 'article',
    imageAlt: 'MaxVideoAI refund and return policy.',
    titleBranding: 'none',
  });
}

function SupportEmailLink() {
  const { email } = readPublicLegalProvider();
  return <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>;
}

export default function ReturnPolicyPage() {
  return (
    <main className="bg-bg py-10 sm:py-16">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 sm:px-8">
        <header className="flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-semibold text-text-primary">Legal</h2>
          <Link
            href="/"
            className="text-sm font-medium text-brand transition hover:text-brandHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            Back to homepage
          </Link>
        </header>

        <section className="stack-gap-xl rounded-card border border-border bg-surface p-6 shadow-card sm:p-10">
          <header className="stack-gap-sm">
            <h1 className="text-xl font-semibold text-text-primary">Refund &amp; Return Policy</h1>
            <p className="text-sm text-text-secondary">Original policy: June 2, 2026</p>
            <p className="text-sm text-text-secondary">Wallet and payment refund distinction clarified: October 18, 2026</p>
          </header>

          <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">1. Overview</h3>
              <p>
                MaxVideoAI provides digital AI video generation services, wallet credits, and related software access. We do not sell or
                ship physical products. Because our services are digital, there is no physical return process and no product exchange
                process.
              </p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">2. Failed or defective generations</h3>
              <p>
                If a generation job fails because of a technical issue on MaxVideoAI&apos;s side, we may automatically refund the related
                charge to the user&apos;s wallet or, where appropriate, refund the original payment method.
              </p>
              <p>
                A wallet recredit restores credits for later use; it does not reverse the card or bank payment used to top up.
                To request a payment refund, follow the review procedure below. A new generation attempt has its own current quote,
                including after a completed result that did not meet your creative expectations.
              </p>
              <p>A failed or defective generation may include:</p>
              <ul className="ml-5 list-disc space-y-2">
                <li>a job that cannot be completed due to a platform or provider error;</li>
                <li>credits charged for a generation that never starts or never completes;</li>
                <li>a confirmed technical failure preventing delivery of the requested digital output.</li>
              </ul>
              <p>
                Refunds are not normally issued for subjective dissatisfaction with an AI-generated result, prompt choices, uploaded inputs,
                or expected creative variations, unless required by applicable law.
              </p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">3. Successful digital generations</h3>
              <p>
                Under our voluntary refund policy, a generation that was successfully delivered is generally non-returnable and non-refundable
                if you simply prefer a different creative result.
              </p>
              <p>
                Delivery alone does not end your statutory rights. If the result does not conform to the contract, you may be entitled to
                have it brought into conformity free of charge or, where the law provides, to a price reduction or termination of the contract.
                Section 5 explains your separate right of withdrawal.
              </p>
            </section>

            <section id="wallet-credits" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
              <h3 className="text-lg font-semibold text-text-primary">4. Wallet credits and unused balances</h3>
              <p>
                Unused wallet credits may be reviewed for refund on request, subject to payment processor limitations, fraud checks,
                promotional credit exclusions, and applicable law.
              </p>
              <p>Promotional, bonus, or free credits have no cash value and are not refundable.</p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">5. Right of withdrawal for EU/EEA/UK consumers</h3>
              <p>If you are a consumer in the EU, EEA, or UK, you may have a statutory right of withdrawal for distance purchases.</p>
              <p>
                In the EU, the usual period for an online purchase is 14 calendar days from the contract date.
                Starting a paid service early does not by itself end this right. Full performance, prior express consent and
                acknowledgement of the loss of this right are required. For paid digital content supplied without a physical medium,
                the right may end when supply begins if you gave prior express consent, acknowledged the loss of your right and
                received the required confirmation on a durable medium.
              </p>
              <p>
                Send a clear withdrawal statement to the seller before the deadline. No commercial review is required.
                See the instructions and model form in{' '}
                <Link className="underline" href="/legal/terms#withdrawal">English</Link>,{' '}
                <Link className="underline" href="/fr/legal/terms#withdrawal" lang="fr">français</Link> or{' '}
                <Link className="underline" href="/es/legal/terms#withdrawal" lang="es">español</Link>.
              </p>
              <p>Nothing in this policy limits any mandatory consumer protection rights that apply to you.</p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">6. Exchanges</h3>
              <p>We do not offer exchanges, because MaxVideoAI provides digital services and not physical products.</p>
            </section>

            <section id="refund-review" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
              <h3 className="text-lg font-semibold text-text-primary">7. How to request a refund review</h3>
              <p>
                For an earlier purchase, check the seller and date on your receipt or invoice. To request a refund review,
                contact <SupportEmailLink /> with:
              </p>
              <ul className="ml-5 list-disc space-y-2">
                <li>the email address linked to your MaxVideoAI account;</li>
                <li>the transaction ID or receipt, if available;</li>
                <li>the generation/job ID, if applicable;</li>
                <li>a short explanation of the issue.</li>
              </ul>
              <p>We may request additional information to verify the issue.</p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">8. Refund processing time</h3>
              <p>Approved wallet credit refunds are usually applied as soon as the failed job is confirmed.</p>
              <p>
                Approved payment refunds are processed through our payment provider. The time for funds to appear on your card, bank account,
                or payment method depends on your payment provider and bank.
              </p>
            </section>

            <section className="stack-gap-sm">
              <h3 className="text-lg font-semibold text-text-primary">9. Contact</h3>
              <p>
                <Link className="underline" href="/legal/mentions">Seller details and complaints</Link>. You can also reach
                support at <SupportEmailLink />.
              </p>
            </section>
          </article>
        </section>
      </div>
    </main>
  );
}
