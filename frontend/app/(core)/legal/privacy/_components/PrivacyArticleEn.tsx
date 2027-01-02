import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';
import type { PrivacyBodyProps } from './PrivacyArticle';

export function PrivacyArticleEn({
  links,
}: {
  version: string;
  effective: string | null;
  links: PrivacyBodyProps['links'];
}) {
  const { email } = readPublicLegalProvider();
  return (
    <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
      <p>
        This Privacy Policy explains how MaxVideoAI (“we”, “us”) collects, uses, discloses, and protects personal data when you visit maxvideoai.com, create an account, purchase
        top-ups, or generate AI outputs.
      </p>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">1. Scope</h3>
        <p>
          The Policy covers the processing of personal data across the MaxVideoAI workspace, including account management, billing, analytics, content generation, and support interactions.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">2. Categories of data we process</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Account &amp; identity:</strong> name, email, password hash, country/region, language.
          </li>
          <li>
            <strong>Transactional:</strong> wallet operations, top-ups, receipts (amount, currency, tax, timestamps), job IDs.
          </li>
          <li>
            <strong>Payments:</strong> processed by Stripe; we store Stripe identifiers and minimal payment metadata, never full card numbers.
          </li>
          <li>
            <strong>Usage &amp; telemetry:</strong> device information, IP, user-agent, approximate location, feature flags, error diagnostics, logs.
          </li>
          <li>
            <strong>Content:</strong> prompts, inputs, generated outputs, and file uploads needed to provide the Service.
          </li>
          <li>
            <strong>Consents &amp; preferences:</strong> legal document versions accepted, cookie choices, marketing opt-in, preferred currency.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">3. Purposes &amp; legal bases (GDPR)</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Provide the Service:</strong> account management, wallet, video jobs, support — legal basis: contract.
          </li>
          <li>
            <strong>Payments &amp; fraud prevention:</strong> processing payments, fraud monitoring — legal bases: contract, legitimate interests, legal obligation.
          </li>
          <li>
            <strong>Analytics &amp; product improvement:</strong> measuring usage to improve features — legal bases: consent for non-essential cookies; otherwise legitimate interests with safeguards.
          </li>
          <li>
            <strong>Marketing emails:</strong> sending product updates when you opt in — legal basis: consent (revocable anytime).
          </li>
          <li>
            <strong>Legal compliance &amp; security:</strong> record keeping, audit trails, incident response — legal bases: legal obligation and legitimate interests.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">4. Retention</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li><strong>Account and workspace:</strong> account data, projects, conversations and media are kept to provide your workspace, history and downloads. You may request erasure.</li>
          <li><strong>Internal assistant review:</strong> authorised reviewers may review Milo and Studio exchanges and their context to find issues and improve the service. Detailed review access expires 90 days after the exchange. Additional review snapshots and free-text reviewer notes are eligible for deletion after 90 days; scheduled cleanup runs hourly in batches. This does not delete the original workspace conversations, media, operational recovery records or billing evidence, which have their separate purposes and retention rules.</li>
          <li><strong>Accounting records:</strong> We keep invoices and supporting documents for the statutory periods that apply to the transaction and accounting year concerned. We restrict further retention to records needed for an ongoing audit or dispute, or required by law.</li>
          <li><strong>Technical logs and backups:</strong> retention depends on the service concerned and the needs of security, recovery and legal obligations.</li>
        </ul>
        <p>A deletion request is recorded for processing; it does not itself erase all data. Expiring a quote or link, or removing a gallery item, does not automatically erase stored copies.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">5. Service providers</h3>
        <p>Hosting, storage, authentication, payments and emails use the services listed in our provider register. Depending on the feature, AI providers receive the prompts, settings and references needed for generation. Milo, in the generators and Studio, sends OpenAI messages, selected models and settings, relevant draft/project/history context and selected references or media excerpts for assistance and requested analyses.</p>
        <p>When a customer uses a face or voice as a reference, the provider running the generation receives the media and processes the facial or voice data needed for the requested output. For example, BytePlus processes these data for Seedance requests that we send to it. If you are the person depicted or heard, you can use the contact details below to report unauthorized use or withdraw your consent for future uses, even without an account.</p>
        <p><Link href={links.subprocessorsHref} className="text-brand underline hover:text-brandHover">Providers and data concerned</Link>.</p>
        <p>If you use an external assistant through MCP, data handled by that assistant also falls under its own privacy policy.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">6. International transfers</h3>
        <p>
          When personal data leaves the EEA/UK, we rely on appropriate safeguards such as Standard Contractual Clauses and implement supplementary measures where required.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">7. Security</h3>
        <p>
          We apply technical and organisational measures including encryption in transit, access controls, least-privilege principles, monitoring, and incident response processes. No method is entirely
          secure, so we encourage strong passwords and two-factor authentication when available.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">8. Cookies &amp; similar technologies</h3>
        <p>With your analytics and advertising consent, we share an OpenAI ad click reference and confirmed registration or paid wallet top-up events with OpenAI to measure advertising results. These events include a pseudonymous event reference, date and, for payments, the amount and currency. This integration does not send your email address, phone number, prompts or generated media. You can withdraw consent in cookie settings.</p>
        <p>
          We use essential cookies to run the site and, with your consent, analytics or advertising cookies. Consent can be withdrawn at any time via the cookie banner or settings. See the{' '}
          <Link href={links.cookiesHref} className="text-brand underline hover:text-brandHover">
            Cookie Policy
          </Link>{' '}
          for details.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">9. Your rights (EU/EEA/UK)</h3>
        <p>
          Subject to conditions and applicable law, you may request access, rectification, erasure, restriction, objection, and data portability. You may also withdraw consent at any time. To exercise
          rights, email{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          . In the EU, you can lodge a complaint with a data protection authority, particularly where you usually live, work or believe the infringement took place. You can also contact the <a className="underline" href="https://www.aepd.es/">Agencia Española de Protección de Datos (AEPD)</a>.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">10. Children</h3>
        <p>The Service is reserved for adults aged 18 or over, or the age of legal majority in their country if higher. If you believe a minor has provided personal data, contact us so we can investigate and delete the data as appropriate.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">11. Changes</h3>
        <p>We will notify you of material changes in the app or by email. This notice explains how we process data. Where we rely on consent for a new purpose, we will ask for it separately. You may withdraw it without affecting the lawfulness of processing before you withdrew it.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">12. Contact</h3>
        <p>
          Questions about privacy?{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          .
        </p>
      </section>
    </article>
  );
}
