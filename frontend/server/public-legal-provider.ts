import 'server-only';
import { createHash } from 'node:crypto';
import type { AppLocale } from '@/i18n/locales';

const supportEmail = 'admin@maxvideoai.com';
const previewLabel: Record<AppLocale, string> = {
  en: '[Private preview · details omitted]',
  fr: '[Aperçu privé · données omises]',
  es: '[Vista previa privada · datos omitidos]',
};

// Approved public contact data only. Read on the server. No secret, customer
// record, invoice, or payment-account setting belongs in these fields.
export function readPublicLegalProvider(locale: AppLocale = 'en', env: NodeJS.ProcessEnv = process.env) {
  // Git previews must remain reviewable without publishing provider details,
  // even when an approved field is inherited from project configuration.
  if (env.VERCEL_ENV === 'preview') {
    const label = previewLabel[locale];
    return { name: label, taxId: label, register: null, email: supportEmail };
  }

  function field(key: string) {
    const value = env[key]?.trim();
    if (!value || /[\[\]{}<>\r\n]|^(?:TODO|TBD|N\/A|DRAFT|TEST|PLACEHOLDER)$/i.test(value)) {
      throw new Error('Public legal data missing or pending review: ' + key);
    }
    return value;
  }

  if (env.MAXVIDEOAI_ES_PUBLIC_APPROVED !== 'yes') throw new Error('Public legal data not approved');
  const taxId = field('MAXVIDEOAI_ES_PUBLIC_NIF').toUpperCase();
  if (!/^[XYZ]\d{7}[A-Z]$/.test(taxId)) throw new Error('Invalid public national identifier');
  return {
    name: field('MAXVIDEOAI_ES_PUBLIC_NAME'),
    taxId,
    register: env.MAXVIDEOAI_ES_PUBLIC_REGISTER?.trim() ? field('MAXVIDEOAI_ES_PUBLIC_REGISTER') : null,
    email: supportEmail,
  };
}

type AddressUse = 'ESTABLISHMENT' | 'COMPLAINTS' | 'WITHDRAWAL';
type Provider = ReturnType<typeof readPublicLegalProvider>;

function postalLine(value: unknown): string {
  if (
    typeof value !== 'string' || value !== value.trim() || !value ||
    /[\[\]{}<>\r\n]|\b(?:TODO|TBD|DRAFT|TEST|PLACEHOLDER|PENDING|UNKNOWN|N\/A)\b/i.test(value)
  ) {
    throw new Error('Public postal address incomplete');
  }
  return value;
}

// A separate digest for each use pins the reviewed value to this provider.
// This detects configuration drift. It cannot verify delivery or replace human review.
// Only enter the digest of the explicitly approved tuple, never compute an approval at deployment.
function approvedAddress(use: AddressUse, provider: Provider, env: NodeJS.ProcessEnv) {
  const key = 'MAXVIDEOAI_ES_PUBLIC_' + use + '_ADDRESS';
  const raw = env[key];
  const approval = env[key + '_APPROVED_SHA256'];
  if (!raw || !approval) throw new Error('Missing public address or approval for ' + use);
  const tuple = JSON.stringify(['postal-v1', use, provider.name, provider.taxId, raw]);
  if (createHash('sha256').update(tuple).digest('hex') !== approval) {
    throw new Error('Public address approval mismatch for ' + use);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // A JSON parser's error message can include fragments of the address.
    throw new Error('Invalid public address format for ' + use);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid public address format for ' + use);
  }
  const fields = parsed as Record<string, unknown>;
  if (Object.keys(fields).some((k) => !['street', 'postalCode', 'locality', 'country'].includes(k))) {
    throw new Error('Unexpected public address field for ' + use);
  }
  const street = postalLine(fields.street);
  const postalCode = postalLine(fields.postalCode);
  const locality = postalLine(fields.locality);
  const country = postalLine(fields.country);
  if (!/\p{L}/u.test(street) || !/\d|\bs\s*\/\s*n\b/i.test(street) ||
      !/^\d{5}$/.test(postalCode) || !/\p{L}/u.test(locality) || !/\p{L}/u.test(country)) {
    throw new Error('Incomplete public address for ' + use);
  }
  return [street, postalCode + ' ' + locality, country].join(', ');
}

export function readPublicLegalNotice(locale: AppLocale, env: NodeJS.ProcessEnv = process.env) {
  const provider = readPublicLegalProvider(locale, env);
  if (env.VERCEL_ENV === 'preview') {
    return { ...provider, establishment: previewLabel[locale], complaints: previewLabel[locale], sharedAddress: false };
  }
  const establishment = approvedAddress('ESTABLISHMENT', provider, env);
  const complaints = approvedAddress('COMPLAINTS', provider, env);
  return { ...provider, establishment, complaints, sharedAddress: establishment === complaints };
}

// Only the model form needs the address chosen to receive withdrawal notices.
export function readWithdrawalContact(locale: AppLocale, env: NodeJS.ProcessEnv = process.env) {
  const provider = readPublicLegalProvider(locale, env);
  const withdrawal = env.VERCEL_ENV === 'preview'
    ? previewLabel[locale]
    : approvedAddress('WITHDRAWAL', provider, env);
  return { name: provider.name, email: provider.email, withdrawal };
}

// A personal, account or historic number must never be used as a fallback.
// Missing approval leaves the phone unpublished. Check readiness separately before B2C release.
export function readConsumerPhone(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL_ENV === 'preview' || env.MAXVIDEOAI_CONSUMER_PHONE_APPROVED !== 'yes') return null;
  const value = env.MAXVIDEOAI_CONSUMER_PHONE?.trim();
  return value && /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}
