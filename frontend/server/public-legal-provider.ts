import 'server-only';

// Approved public contact data only. Read on the server. No secret, customer
// record, invoice, or payment-account setting belongs in these fields.
export function readPublicLegalProvider(env: NodeJS.ProcessEnv = process.env) {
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
  const address = field('MAXVIDEOAI_ES_PUBLIC_ADDRESS');
  if (!/\d{5}/.test(address)) throw new Error('Public address must include postal code');
  return {
    name: field('MAXVIDEOAI_ES_PUBLIC_NAME'),
    address,
    taxId,
    complaints: env.MAXVIDEOAI_ES_PUBLIC_COMPLAINTS_ADDRESS?.trim() ? field('MAXVIDEOAI_ES_PUBLIC_COMPLAINTS_ADDRESS') : address,
    register: env.MAXVIDEOAI_ES_PUBLIC_REGISTER?.trim() ? field('MAXVIDEOAI_ES_PUBLIC_REGISTER') : null,
    email: 'admin@maxvideoai.com',
  };
}

// A personal, account or historic number must never be used as a fallback.
// Missing approval leaves the phone unpublished. Check readiness separately before B2C release.
export function readConsumerPhone(env: NodeJS.ProcessEnv = process.env) {
  if (env.MAXVIDEOAI_CONSUMER_PHONE_APPROVED !== 'yes') return null;
  const value = env.MAXVIDEOAI_CONSUMER_PHONE?.trim();
  return value && /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}
