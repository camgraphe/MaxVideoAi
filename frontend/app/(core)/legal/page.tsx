import Link from 'next/link';
import type { Metadata } from 'next';
import { matchesPublicRevision } from './_lib/public-revision';
import { LEGAL_FALLBACK_VERSIONS, getLegalDocuments } from '@/lib/legal';
import { resolveLocale } from '@/lib/i18n/server';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { readConsumerPhone, readPublicLegalProvider } from '@/server/public-legal-provider';
import { buildSeoMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await resolveLocale()) as AppLocale;
  const copy = HERO_COPY[locale] ?? HERO_COPY.en;
  return buildSeoMetadata({
    locale,
    title: copy.title,
    description: copy.description,
    hreflangGroup: 'legal',
    englishPath: '/legal',
    availableLocales: ['en', 'fr', 'es'] as AppLocale[],
    imageAlt: 'Legal resources overview.',
  });
}

type LinkKey =
  | 'terms'
  | 'privacy'
  | 'returnPolicy'
  | 'cookies'
  | 'acceptableUse'
  | 'takedown'
  | 'mentions'
  | 'subprocessors';

const LINKS: Array<{ href: string; key: LinkKey; docKey?: 'terms' | 'privacy' | 'cookies'; localize?: boolean }> = [
  { href: '/legal/mentions', key: 'mentions' },
  { href: '/legal/terms', key: 'terms', docKey: 'terms' },
  { href: '/legal/privacy', key: 'privacy', docKey: 'privacy' },
  { href: '/return-policy', key: 'returnPolicy', localize: false },
  { href: '/legal/cookies-list', key: 'cookies', docKey: 'cookies' },
  { href: '/legal/acceptable-use', key: 'acceptableUse' },
  { href: '/legal/takedown', key: 'takedown' },
  { href: '/legal/subprocessors', key: 'subprocessors' },
];

type HeroCopy = {
  title: string;
  description: string;
  intro: string;
  columns: Array<{ title: string; body: string; consumerContact?: boolean }>;
  phoneLabel: string;
  versionLabel: string;
  links: Record<LinkKey, string>;
};

const EMAIL_TOKEN = '{{email}}';

const HERO_COPY: Record<AppLocale, HeroCopy> = {
  en: {
    title: 'Legal center',
    description: 'Find the provider’s details, the terms for your purchase and your privacy rights.',
    intro: 'Open the legal notice for the seller’s name and contact details. If you have a question about an earlier purchase, check the date and seller on your receipt or invoice.',
    columns: [
      { title: 'Payments', body: 'A credit to your wallet restores your balance. To ask for a payment refund, see the procedure below.' },
      { title: 'Consumer enquiries and complaints', consumerContact: true, body: 'Write to {{email}}. If your request concerns a payment, include the receipt reference if available.' },
    ],
    phoneLabel: 'Phone for enquiries and complaints',
    versionLabel: 'Version',
    links: {
      terms: 'Terms of Service',
      privacy: 'Privacy Policy',
      returnPolicy: 'Refund & Return Policy',
      cookies: 'Cookie Policy',
      acceptableUse: 'Acceptable Use Policy',
      takedown: 'Notice & Takedown',
      mentions: 'Legal Notice',
      subprocessors: 'Sub-processors',
    },
  },
  fr: {
    title: 'Centre juridique',
    description: 'Retrouvez les coordonnées du prestataire, les conditions de votre achat et vos droits sur vos données.',
    intro: 'Les mentions légales indiquent le nom et les coordonnées du vendeur. Pour une question sur un achat antérieur, vérifiez la date et le vendeur sur le reçu ou la facture.',
    columns: [
      { title: 'Paiements', body: 'Un recrédit rétablit votre solde. Pour demander le remboursement d’un paiement, consultez la procédure ci-dessous.' },
      { title: 'Informations et réclamations des consommateurs', consumerContact: true, body: 'Écrivez à {{email}}. Pour une demande concernant un paiement, indiquez si possible la référence du reçu.' },
    ],
    phoneLabel: 'Téléphone pour les demandes et réclamations',
    versionLabel: 'Version',
    links: {
      terms: "Conditions d’utilisation",
      privacy: 'Politique de confidentialité',
      returnPolicy: 'Remboursements (en anglais)',
      cookies: 'Politique cookies',
      acceptableUse: 'Politique d’utilisation acceptable',
      takedown: 'Notification & retrait',
      mentions: 'Mentions légales',
      subprocessors: 'Sous-traitants',
    },
  },
  es: {
    title: 'Centro legal',
    description: 'Consulta los datos del prestador, las condiciones de compra y tus derechos sobre tus datos.',
    intro: 'El aviso legal indica el nombre y los datos de contacto del vendedor. Si tu consulta se refiere a una compra anterior, comprueba la fecha y el vendedor en el recibo o en la factura.',
    columns: [
      { title: 'Pagos', body: 'Un abono de créditos restablece tu saldo. Para solicitar el reembolso de un pago, consulta el procedimiento que figura a continuación.' },
      { title: 'Información y reclamaciones de consumidores', consumerContact: true, body: 'Escribe a {{email}}. Si tu consulta se refiere a un pago, incluye la referencia del recibo si la tienes.' },
    ],
    phoneLabel: 'Teléfono de consultas y reclamaciones',
    versionLabel: 'Versión',
    links: {
      terms: 'Términos del servicio',
      privacy: 'Política de privacidad',
      returnPolicy: 'Reembolsos (en inglés)',
      cookies: 'Política de cookies',
      acceptableUse: 'Política de uso aceptable',
      takedown: 'Notificación y retirada',
      mentions: 'Aviso legal',
      subprocessors: 'Subencargados',
    },
  },
};

export default async function LegalIndexPage() {
  const locale = await resolveLocale();
  const copy = HERO_COPY[locale] ?? HERO_COPY.en;
  const documents = await getLegalDocuments(['terms', 'privacy', 'cookies']);
  for (const key of ['terms', 'privacy'] as const) {
    if (!matchesPublicRevision(key, documents[key], LEGAL_FALLBACK_VERSIONS[key])) documents[key] = null;
  }
  const localizedLinks = LINKS.map((entry) => ({
    ...entry,
    href: entry.localize === false ? entry.href : localizePathFromEnglish(locale, entry.href),
  }));
  const { email } = readPublicLegalProvider();
  const phone = readConsumerPhone();
  const renderEmailText = (text: string) => {
    if (!text.includes(EMAIL_TOKEN)) {
      return text;
    }
    const parts = text.split(EMAIL_TOKEN);
    return parts.map((part, index) => (
      <span key={`${part}-${index}`}>
        {part}
        {index < parts.length - 1 ? (
          <a href={`mailto:${email}`} className="font-semibold underline">{email}</a>
        ) : null}
      </span>
    ));
  };

  return (
    <div className="stack-gap-lg">
      <header className="stack-gap-sm">
        <h1 className="text-xl font-semibold text-text-primary">{copy.title}</h1>
        <p className="text-sm text-text-secondary">{copy.description}</p>
      </header>

      <section className="rounded-card border border-hairline bg-surface-glass-90 p-5 text-sm text-text-secondary shadow-card sm:p-6">
        <p>{copy.intro}</p>
        <div className="mt-4 grid grid-gap-sm sm:grid-cols-2">
          {copy.columns.map((column) => (
            <div key={column.title} id={column.consumerContact ? 'consumer-contact' : undefined}>
              <h3 className="text-xs font-semibold uppercase tracking-micro text-text-muted">{column.title}</h3>
              <p className="mt-2">{renderEmailText(column.body)}</p>
              {column.consumerContact && phone ? (
                <p className="mt-2">
                  {copy.phoneLabel}{' '}
                  <span data-nosnippet>
                    <a className="text-base text-text-primary underline" href={'tel:' + phone}>{phone}</a>
                  </span>
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <ul className="space-y-4">
        {localizedLinks.map((entry) => {
          const meta = entry.docKey ? documents[entry.docKey] : null;
          return (
            <li key={entry.href} className="rounded-card border border-border bg-surface p-5 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Link
                    href={entry.href}
                    className="text-lg font-semibold text-brand transition hover:text-brandHover"
                  >
                    {copy.links[entry.key]}
                  </Link>
                  {meta?.version ? (
                    <p className="mt-1 text-xs uppercase tracking-wide text-text-muted">
                      {copy.versionLabel} {meta.version}
                    </p>
                  ) : null}
                </div>
                <span aria-hidden className="text-text-muted">→</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
