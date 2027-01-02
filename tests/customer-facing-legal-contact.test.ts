import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const i18nDictionaryFiles = readdirSync('frontend/lib/i18n/dictionary-data')
  .filter((file) => file.endsWith('.ts'))
  .map((file) => `frontend/lib/i18n/dictionary-data/${file}`);

const customerFacingFiles = [
  'frontend/app/(core)/legal/mentions/page.tsx',
  'frontend/app/(core)/legal/privacy/page.tsx',
  'frontend/app/(core)/legal/terms/page.tsx',
  'frontend/app/(localized)/[locale]/(marketing)/contact/page.tsx',
  'frontend/app/(localized)/[locale]/(marketing)/blog/page.tsx',
  'frontend/app/(localized)/[locale]/(marketing)/docs/page.tsx',
  'frontend/app/(localized)/[locale]/(marketing)/status/page.tsx',
  'frontend/lib/i18n/dictionaries.ts',
  'frontend/lib/i18n/dictionary-types.ts',
  ...i18nDictionaryFiles,
  'frontend/messages/en.json',
  'frontend/messages/fr.json',
  'frontend/messages/es.json',
];


test('customer-facing email references never use the unrelated maxvideo.ai domain', () => {
  for (const file of customerFacingFiles) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /maxvideo\.ai/, `${file} should not use an unrelated email domain`);
  }
});

test('the legal notice displays the approved provider and contact fields without a payment-account fallback', () => {
  const page = readFileSync('frontend/app/(core)/legal/mentions/page.tsx', 'utf8');
  assert.match(page, /readPublicLegalNotice\(locale\)/);
  for (const field of ['name', 'establishment', 'email', 'taxId', 'complaints', 'register']) {
    assert.ok(page.includes('provider.' + field), field);
  }
  assert.match(page, /mailto:/);
  assert.match(page, /provider\.sharedAddress \? copy\.sharedAddress/);
  assert.match(page, /provider\.sharedAddress \? null : provider\.complaints/);
  assert.doesNotMatch(page, /withdrawal|provider\.address/);
  assert.doesNotMatch(page, /tel:|provider\.phone|readConsumerPhone/);
  assert.match(page, /#consumer-contact/);
  assert.doesNotMatch(page, /ObfuscatedEmailLink|SIREN|stripeLegalAddress|NEXT_PUBLIC_/);
  const source = readFileSync('frontend/server/public-legal-provider.ts', 'utf8');
  assert.match(source, /import 'server-only'/);
  assert.match(source, /MAXVIDEOAI_ES_PUBLIC_APPROVED/);
  assert.match(source, /admin@maxvideoai\.com/);
  assert.doesNotMatch(source, /NEXT_PUBLIC_|process\.env\.STRIPE/);
});

test('only an independently approved consumer contact can appear in the legal center', () => {
  const center = readFileSync('frontend/app/(core)/legal/page.tsx', 'utf8');
  assert.match(center, /readConsumerPhone\(\)/);
  assert.match(center, /column.consumerContact && phone/);
  assert.match(center, /'tel:' \+ phone/);
  assert.match(center, /'consumer-contact'/);
  const api = readFileSync('frontend/server/public-legal-provider.ts', 'utf8');
  assert.match(api, /MAXVIDEOAI_CONSUMER_PHONE_APPROVED !== 'yes'/);
  assert.doesNotMatch(api, /MAXVIDEOAI_ES_PUBLIC_PHONE|STRIPE_|PRIVATE_PHONE/);
});
