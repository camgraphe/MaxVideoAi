import assert from 'node:assert/strict';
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

test('Git previews ignore configured provider data while production still requires approval', () => {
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
    const { readConsumerPhone, readPublicLegalProvider } =
      load('../frontend/server/public-legal-provider') as typeof import('../frontend/server/public-legal-provider');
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
      const shown = readPublicLegalProvider(locale, preview);
      assert.match(shown.name, /^\[.+\]$/);
      assert.equal(shown.address, shown.name);
      assert.equal(shown.taxId, shown.name);
      assert.equal(shown.complaints, shown.name);
      assert.equal(shown.register, null);
      assert.equal(shown.email, 'admin@maxvideoai.com');
      assert.doesNotMatch(JSON.stringify(shown), /Should never be rendered/);
    }
    assert.equal(readConsumerPhone(preview), null);
    const production = { ...preview, VERCEL_ENV: 'production' };
    assert.throws(() => readPublicLegalProvider('en', production), /missing or pending/);
    assert.throws(() => readPublicLegalProvider('en', { ...production, MAXVIDEOAI_ES_PUBLIC_APPROVED: '' }), /not approved/);
    assert.equal(readConsumerPhone(production), phone);
    assert.equal(readConsumerPhone({ ...production, MAXVIDEOAI_CONSUMER_PHONE_APPROVED: '' }), null);
  } finally {
    hook.deregister();
  }
});
