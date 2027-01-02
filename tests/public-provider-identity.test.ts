import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { getNoticeCopy } from '../frontend/app/(core)/legal/mentions/_lib/copy';
import { matchesPublicRevision } from '../frontend/app/(core)/legal/_lib/public-revision';
import { HEADER_COPY as terms } from '../frontend/app/(core)/legal/terms/_lib/terms-page-copy';
import { HEADER_COPY as privacy } from '../frontend/app/(core)/legal/privacy/_lib/privacy-page-copy';
import { buildSeoMetadata } from '../frontend/lib/seo/metadata';
import { buildSiteOrganizationSchema } from '../frontend/lib/seo/site-organization-schema';
import { SITE_ORIGIN } from '../frontend/lib/siteOrigin';

const root = 'frontend/app/(core)/legal/';
const source = (file: string) => readFileSync(root + file, 'utf8');
const localePaths = { en: '', fr: '/fr', es: '/es' };
const inappropriate = /Novillers|Alicante|Millot|SIREN|\bEI\b|sole proprietor|entrepreneur individuel|empresario individual|autónomo|\b(?:Spain|España|Espagne|France|Francia)\b/i;

for (const locale of ['en', 'fr', 'es'] as const) {
  test(locale + ' identifies the provider in plain view and keeps personal details out of metadata', () => {
    const copy = getNoticeCopy(locale);
    for (const label of Object.values(copy)) assert.ok(label.trim());
    assert.match(copy.taxId, /NIF/);
    const metadata = buildSeoMetadata({
      locale, title: copy.title, description: copy.description, englishPath: '/legal/mentions',
      hreflangGroup: 'legalMentions', availableLocales: ['en', 'fr', 'es'],
    });
    assert.equal(metadata.alternates?.canonical, SITE_ORIGIN + localePaths[locale] + '/legal/mentions');
    for (const [lang, prefix] of Object.entries({ ...localePaths, 'x-default': '' })) {
      assert.equal(metadata.alternates?.languages?.[lang], SITE_ORIGIN + prefix + '/legal/mentions');
    }
    assert.doesNotMatch(JSON.stringify([metadata, buildSiteOrganizationSchema(), terms[locale], privacy[locale]]), inappropriate);
    assert.match(terms[locale].companyLine, /MaxVideoAI/);
    assert.match(privacy[locale].companyLine, /MaxVideoAI/);
    const suffix = locale[0].toUpperCase() + locale[1];
    const article = source('terms/_components/TermsArticle' + suffix + '.tsx');
    for (const id of ['wallet-credits', 'reference-rights', 'generated-media-rights', 'withdrawal']) {
      assert.ok(article.includes('id="' + id + '"'));
    }
    assert.ok(article.includes('WithdrawalForm locale="' + locale + '"'));
    assert.doesNotMatch(article, /postal address in the legal notice|adresse des mentions légales|dirección del aviso legal/i);
    assert.match(article, /postal address in the withdrawal form|adresse figurant sur le formulaire|dirección que figura en el formulario/);
    assert.match(article, /14 (calendar days|jours calendaires|días naturales)/);
    assert.match(article, /return-policy#refund-review/);
    assert.match(source('privacy/_components/PrivacyArticle' + suffix + '.tsx'), /https:\/\/www.aepd.es/);
  });
}

test('direct access, same provider, no invented company or static revision date', () => {
  for (const name of ['terms', 'privacy']) {
    const page = source(name + '/page.tsx');
    assert.match(page, /readPublicLegalProvider\(locale\)/);
    assert.match(page, /provider.name/);
    assert.match(page, /matchesPublicRevision/);
    assert.match(page, /\/legal\/mentions/);
    assert.doesNotMatch(page, inappropriate);
  }
  for (const name of ['acceptable-use', 'takedown']) {
    const page = source(name + '/page.tsx');
    assert.match(page, /\/legal\/mentions/);
    assert.doesNotMatch(page, /(?:Société |Company|Empresa): MaxVideoAI/);
  }
  assert.match(readFileSync('frontend/components/marketing/MarketingFooter.tsx', 'utf8'), /\/legal\/mentions/);
});

test('missing, future, unrelated and stale registry records cannot date a new body', () => {
  const old = '2026-11-30';
  const env = process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION;
  try {
    const doc = { key: 'terms' as const, publishedAt: new Date(5000), title: 'Terms', version: 'review', url: '/legal/terms' };
    delete process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION;
    assert.equal(matchesPublicRevision('terms', doc, old), false);
    process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION = 'review';
    assert.equal(matchesPublicRevision('terms', doc, old), true);
    for (const item of [null, { ...doc, publishedAt: null }, { ...doc, publishedAt: new Date(Date.now() + 60000) },
      { ...doc, version: old }, { ...doc, version: 'other' }, { ...doc, key: 'privacy' as const }]) {
      assert.equal(matchesPublicRevision('terms', item, old), false);
    }
    process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION = old;
    assert.equal(matchesPublicRevision('terms', { ...doc, version: old }, old), false);
  } finally {
    if (env === undefined) delete process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION;
    else process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION = env;
  }
});

function loadProvider() {
  const load = createRequire(import.meta.url);
  // Match the server-only marker used by Next's server compilation.
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      return specifier === 'server-only'
        ? { url: pathToFileURL(load.resolve('../frontend/node_modules/next/dist/compiled/server-only/empty')).href, shortCircuit: true }
        : nextResolve(specifier, context);
    },
  });
  try {
    return load('../frontend/server/public-legal-provider') as typeof import('../frontend/server/public-legal-provider');
  } finally {
    hook.deregister();
  }
}

const { readPublicLegalProvider, readPublicLegalNotice, readWithdrawalContact, readConsumerPhone } = loadProvider();

test('Git previews ignore configured provider data while production still requires approval', () => {
  const phone = '+' + '1'.repeat(10);
  const preview = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    MAXVIDEOAI_ES_PUBLIC_APPROVED: 'yes',
    MAXVIDEOAI_ES_PUBLIC_NAME: 'Should never be rendered',
    MAXVIDEOAI_CONSUMER_PHONE_APPROVED: 'yes',
    MAXVIDEOAI_CONSUMER_PHONE: phone,
  } as const;
  for (const locale of ['en', 'fr', 'es'] as const) {
    const shown = readPublicLegalNotice(locale, preview);
    assert.match(shown.name, /^\[.+\]$/);
    assert.equal(shown.establishment, shown.name);
    assert.equal(shown.taxId, shown.name);
    assert.equal(shown.complaints, shown.name);
    assert.equal(shown.register, null);
    assert.equal(readWithdrawalContact(locale, preview).withdrawal, shown.name);
    assert.equal(shown.email, 'admin@maxvideoai.com');
    assert.doesNotMatch(JSON.stringify(shown), /Should never be rendered/);
  }
  assert.equal(readConsumerPhone(preview), null);
  const production = { ...preview, VERCEL_ENV: 'production' };
  assert.throws(() => readPublicLegalProvider('en', production), /missing or pending/);
  assert.throws(() => readPublicLegalProvider('en', { ...production, MAXVIDEOAI_ES_PUBLIC_APPROVED: '' }), /not approved/);
  assert.equal(readConsumerPhone(production), phone);
  assert.equal(readConsumerPhone({ ...production, MAXVIDEOAI_CONSUMER_PHONE_APPROVED: '' }), null);
});

const uses = ['ESTABLISHMENT', 'COMPLAINTS', 'WITHDRAWAL'] as const;
type Use = typeof uses[number];

function syntheticIdentity(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    MAXVIDEOAI_ES_PUBLIC_APPROVED: 'yes',
    MAXVIDEOAI_ES_PUBLIC_NAME: 'Synthetic provider',
    MAXVIDEOAI_ES_PUBLIC_NIF: 'X' + '0'.repeat(7) + 'A',
    MAXVIDEOAI_ES_PUBLIC_ADDRESS: 'Never use legacy data',
  };
}

function postalFixture(label: string) {
  return { street: label + ' fixture 0', postalCode: '00000', locality: 'Fixtureville', country: 'Exampleland' };
}

function approve(env: NodeJS.ProcessEnv, use: Use, raw: string) {
  const key = 'MAXVIDEOAI_ES_PUBLIC_' + use + '_ADDRESS';
  const record = JSON.stringify(['postal-v1', use, env.MAXVIDEOAI_ES_PUBLIC_NAME, env.MAXVIDEOAI_ES_PUBLIC_NIF, raw]);
  env[key] = raw;
  env[key + '_APPROVED_SHA256'] = createHash('sha256').update(record).digest('hex');
}

test('postal details are scoped to the notice or the withdrawal form and never use a fallback', () => {
  const env = syntheticIdentity();
  for (const use of uses) approve(env, use, JSON.stringify(postalFixture(use)));
  for (const locale of ['en', 'fr', 'es'] as const) {
    const identity = readPublicLegalProvider(locale, env);
    assert.doesNotMatch(JSON.stringify(identity), /fixture|legacy/i);
    const notice = readPublicLegalNotice(locale, env);
    assert.match(notice.establishment, /^ESTABLISHMENT/);
    assert.match(notice.complaints, /^COMPLAINTS/);
    assert.equal(notice.sharedAddress, false);
    assert.doesNotMatch(JSON.stringify(notice), /WITHDRAWAL|legacy/);
    const contact = readWithdrawalContact(locale, env);
    assert.match(contact.withdrawal, /^WITHDRAWAL.*Exampleland$/);
    assert.doesNotMatch(JSON.stringify(contact), /ESTABLISHMENT|COMPLAINTS|legacy/);
    const preview = { ...env, VERCEL_ENV: 'preview' };
    const displayed = [readPublicLegalNotice(locale, preview), readWithdrawalContact(locale, preview)];
    assert.doesNotMatch(JSON.stringify(displayed), /Synthetic|fixture|Exampleland|legacy/i);
  }
  const form = source('terms/_components/WithdrawalForm.tsx');
  assert.match(form, /readWithdrawalContact\(locale\)/);
  assert.match(form, /provider\.withdrawal/);
  assert.doesNotMatch(form, /provider\.(address|complaints|establishment)|copy\.country/);
});

test('each use requires its own approved value even when postal destinations coincide', () => {
  const env = syntheticIdentity();
  const raw = JSON.stringify(postalFixture('Shared'));
  assert.throws(() => readPublicLegalNotice('en', env), /ESTABLISHMENT/);
  approve(env, 'ESTABLISHMENT', raw);
  assert.throws(() => readPublicLegalNotice('en', env), /COMPLAINTS/);
  approve(env, 'COMPLAINTS', raw);
  assert.equal(readPublicLegalNotice('en', env).sharedAddress, true);
  assert.throws(() => readWithdrawalContact('en', env), /WITHDRAWAL/);
  approve(env, 'WITHDRAWAL', raw);
  assert.equal(readWithdrawalContact('en', env).withdrawal, readPublicLegalNotice('en', env).establishment);
  for (const use of uses) {
    const key = 'MAXVIDEOAI_ES_PUBLIC_' + use + '_ADDRESS';
    const digest = key + '_APPROVED_SHA256';
    const read = use === 'WITHDRAWAL' ? readWithdrawalContact : readPublicLegalNotice;
    assert.throws(() => read('fr', { ...env, [key]: '' }), /Missing/);
    assert.throws(() => read('fr', { ...env, [digest]: '' }), /Missing/);
    const other = use === 'ESTABLISHMENT' ? 'COMPLAINTS' : 'ESTABLISHMENT';
    const copied = env['MAXVIDEOAI_ES_PUBLIC_' + other + '_ADDRESS_APPROVED_SHA256'];
    assert.throws(() => read('fr', { ...env, [digest]: copied }), /mismatch/);
    assert.throws(() => read('es', { ...env, [key]: raw.replace('Exampleland', 'Elsewhere') }), /mismatch/);
    assert.throws(() => read('es', { ...env, MAXVIDEOAI_ES_PUBLIC_NAME: 'Another provider' }), /mismatch/);
  }
});

test('malformed or incomplete approved records fail without logging values', () => {
  const env = syntheticIdentity();
  const entry = postalFixture('Sentinel');
  for (const raw of [
    'Sentinel malformed', 'null', '[]', '{}', JSON.stringify({ ...entry, street: 'Sentinel' }),
    JSON.stringify({ ...entry, postalCode: '123' }), JSON.stringify({ ...entry, locality: ' ' }),
    JSON.stringify({ ...entry, country: '[pending]' }), JSON.stringify({ ...entry, extra: 'Sentinel' }),
  ]) {
    approve(env, 'WITHDRAWAL', raw);
    assert.throws(() => readWithdrawalContact('fr', env), (err: Error) => {
      assert.doesNotMatch(err.message, /Sentinel/);
      return /address/i.test(err.message);
    });
  }
});

test('only personal details and the model form are marked to stay out of snippets', () => {
  const notice = source('mentions/page.tsx');
  const form = source('terms/_components/WithdrawalForm.tsx');
  const center = source('page.tsx');
  const headers = [source('terms/page.tsx'), source('privacy/page.tsx')];

  for (const html of [notice, form, center, ...headers]) {
    assert.doesNotMatch(html, /noindex/);
    for (const tag of html.matchAll(/<([\w-]+)\b[^>]*\bdata-nosnippet\b[^>]*>/g)) {
      assert.ok(['div', 'span', 'section'].includes(tag[1]));
      assert.doesNotMatch(tag[0], /aria-hidden|sr-only|\bhidden\b|invisible/);
    }
  }
  assert.match(notice, /<div key=\{label\} data-nosnippet=\{personal \? '' : undefined\}>/);
  for (const field of ['name', 'establishment', 'taxId', 'register', 'complaints']) {
    assert.ok(notice.includes('provider.' + field + ', true]'), field);
  }
  assert.match(form, /<section id="withdrawal-form" data-nosnippet\b/);
  for (const header of headers) {
    assert.ok(header.includes('<span data-nosnippet>{provider.name}</span>'));
    assert.doesNotMatch(header, /provider\.(establishment|complaints|withdrawal|address|taxId)/);
  }
  assert.match(center, /<span data-nosnippet>\s*<a[^>]*tel:[^>]*>\{phone\}<\/a>\s*<\/span>/);
});

test('each language identifies a postal destination without implying a storefront', () => {
  for (const [locale, address, complaints] of [
    ['en', 'Provider’s address', 'complaints'],
    ['fr', 'Adresse du prestataire', 'réclamations'],
    ['es', 'Dirección del prestador', 'reclamaciones'],
  ] as const) {
    const copy = getNoticeCopy(locale);
    assert.equal(copy.address, address);
    assert.ok(copy.sharedAddress.startsWith(address));
    assert.ok(copy.sharedAddress.includes(complaints));
    assert.ok(copy.complaints.toLowerCase().includes(complaints));
  }
});
