import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import type { AppLocale } from '../frontend/i18n/locales.ts';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content.ts';
import {
  listModelPageTemplateSlugs,
  listPrelaunchModelPageTemplateSlugs,
} from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-template-registry.ts';
import {
  formatEmptyExamplesLabel,
  getModelExamplesUiCopy,
} from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-ui-copy.ts';

const LOCALES = ['en', 'fr', 'es'] as const satisfies readonly AppLocale[];
const LEGACY_GALLERY_KEYS = [
  'galleryTitle',
  'galleryIntro',
  'galleryAllCta',
  'gallerySceneCta',
  'recreateLabel',
] as const;
const CONTENT_ROOT = path.join(process.cwd(), 'content', 'models');
const normalizationSource = readFileSync(
  path.join(process.cwd(), 'frontend', 'lib', 'models', 'i18n-normalization.ts'),
  'utf8',
);

function files(locale: AppLocale) {
  return readdirSync(path.join(CONTENT_ROOT, locale)).filter((name) => name.endsWith('.json')).sort();
}

function readDocument(locale: AppLocale, slug: string): { examples?: unknown } & Record<string, unknown> {
  return JSON.parse(
    readFileSync(path.join(CONTENT_ROOT, locale, `${slug}.json`), 'utf8'),
  ) as { examples?: unknown } & Record<string, unknown>;
}

function structuralSignature(
  value: unknown,
  options: { nullableStringPaths: readonly string[] },
  currentPath = '',
): unknown {
  if (currentPath === 'postGallery') {
    assert.ok(value === null || (value && typeof value === 'object' && !Array.isArray(value)), currentPath);
    return 'nullable-locale-accompaniment';
  }
  if (options.nullableStringPaths.includes(currentPath)) {
    assert.ok(value === null || typeof value === 'string', currentPath);
    return 'nullable-string';
  }
  if (Array.isArray(value)) {
    return {
      kind: 'array',
      length: value.length,
      items: value.map((item, index) => structuralSignature(item, options, `${currentPath}.${index}`)),
    };
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, nested]) => [
          key,
          structuralSignature(nested, options, currentPath ? `${currentPath}.${key}` : key),
        ]),
    );
  }
  return value === null ? 'null' : typeof value;
}

function validExamplesFixture() {
  return {
    modelSlug: 'fixture-model',
    showWhenEmpty: true,
    section: {
      title: 'Fixture examples',
      intro: 'Current Fixture outputs.',
      defaultCtaLabel: 'View all Fixture examples',
      recreateLabel: null,
    },
    filters: [
      { id: 'all', label: 'All' },
      { id: 'product', label: 'Product / Ad' },
    ],
    proofItems: [
      { id: 'renders', icon: 'sparkles', title: 'Real renders', body: 'Review current outputs.' },
      { id: 'recreate', icon: 'zap', title: 'Recreate', body: 'Reuse the runtime setup.' },
      { id: 'audio', icon: 'audio', title: 'Audio', body: 'Check the current audio state.' },
      { id: 'continuity', icon: 'users', title: 'Continuity', body: 'Keep scenes consistent.' },
      { id: 'safety', icon: 'shield', title: 'Production-aware', body: 'Use current safeguards.' },
    ],
    fallbackItems: null,
  };
}

test('Examples parser rejects missing, identity mismatch, unknown fields, blanks and invalid relationships', () => {
  assert.throws(
    () => parseModelExamplesContent(undefined, 'fixture-model', 'en', 'missing.json'),
    /Missing examples content.*fixture-model.*en/,
  );
  assert.throws(
    () => parseModelExamplesContent({ ...validExamplesFixture(), modelSlug: 'other' }, 'fixture-model', 'en'),
    /identity mismatch/i,
  );
  assert.throws(
    () => parseModelExamplesContent({ ...validExamplesFixture(), extra: true }, 'fixture-model', 'en'),
    /Invalid examples content/,
  );
  assert.throws(
    () => parseModelExamplesContent({ ...validExamplesFixture(), filters: [{ id: 'product', label: 'Product' }] }, 'fixture-model', 'en'),
    /first filter.*all/i,
  );
  assert.throws(
    () => parseModelExamplesContent({ ...validExamplesFixture(), proofItems: validExamplesFixture().proofItems.slice(0, 4) }, 'fixture-model', 'en'),
    /proofItems/i,
  );
  assert.throws(
    () => parseModelExamplesContent({ ...validExamplesFixture(), fallbackItems: [{ id: 'fallback', title: 'Fallback', category: 'Product', aspectRatio: '1:1', alt: 'Fallback image', tags: ['edit'] }] }, 'fixture-model', 'en'),
    /undeclared filter.*edit/i,
  );
});

test('Examples parser requires a strict showWhenEmpty boolean', () => {
  const valid = validExamplesFixture();
  assert.equal(
    parseModelExamplesContent(valid, 'fixture-model', 'en', 'fixture.json').showWhenEmpty,
    true,
  );
  const { showWhenEmpty: _omitted, ...missing } = valid;
  assert.throws(
    () => parseModelExamplesContent(missing, 'fixture-model', 'en', 'missing-visibility.json'),
    /showWhenEmpty/,
  );
  assert.throws(
    () => parseModelExamplesContent(
      { ...valid, showWhenEmpty: 'true' },
      'fixture-model',
      'en',
      'string-visibility.json',
    ),
    /showWhenEmpty/,
  );
});

test('generic Examples UI copy is complete and model-neutral', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const copy = getModelExamplesUiCopy(locale);
    assert.ok(copy.viewAllLabel.trim());
    assert.ok(copy.renderLabel.trim());
    assert.ok(copy.openLabel.trim());
    assert.ok(copy.noPreviewLabel.trim());
    assert.ok(copy.numberedExampleLabel.trim());
    assert.ok(formatEmptyExamplesLabel(copy, 'Fixture Model').includes('Fixture Model'));
    assert.doesNotMatch(JSON.stringify(copy), /sora|veo|kling|luma|seedance|nano banana/i);
  }
});

test('all 68 normal-template model documents expose strict Examples content in every locale', () => {
  const expected = listModelPageTemplateSlugs().map((slug) => `${slug}.json`).sort();
  const completeInventory = [
    ...expected,
    ...listPrelaunchModelPageTemplateSlugs().map((slug) => `${slug}.json`),
  ].sort();
  assert.equal(expected.length, 68);
  for (const slug of ['happywan', 'happywan-prime']) assert.ok(expected.includes(`${slug}.json`));
  for (const locale of LOCALES) {
    assert.deepEqual(files(locale), completeInventory);
    for (const fileName of expected) {
      const slug = fileName.slice(0, -5);
      const parsed = parseModelExamplesContent(readDocument(locale, slug).examples, slug, locale);
      assert.equal(parsed.modelSlug, slug);
    }
  }
});

test('all 204 normal-template model documents own an explicit empty-state visibility boolean', () => {
  const counts = { true: 0, false: 0 };
  for (const locale of LOCALES) {
    const localeCounts = { true: 0, false: 0 };
    for (const slug of listModelPageTemplateSlugs()) {
      const parsed = parseModelExamplesContent(readDocument(locale, slug).examples, slug, locale);
      const key = String(parsed.showWhenEmpty) as 'true' | 'false';
      counts[key] += 1;
      localeCounts[key] += 1;
    }
    assert.deepEqual(localeCounts, { true: 34, false: 34 }, locale);
  }
  assert.deepEqual(counts, { true: 102, false: 102 });

  for (const slug of ['happywan', 'happywan-prime', 'kling-image-v4', 'nano-banana-3', 'nano-banana-lite', 'seedream-5-0-pro', 'seedream-5-0-flash', 'seedream-5-5']) {
    for (const locale of LOCALES) {
      assert.equal(
        parseModelExamplesContent(readDocument(locale, slug).examples, slug, locale).showWhenEmpty,
        false,
        `${slug}/${locale}`,
      );
    }
  }
  for (const locale of LOCALES) {
    assert.equal(
      parseModelExamplesContent(readDocument(locale, 'sora-2').examples, 'sora-2', locale).showWhenEmpty,
      true,
      `sora-2/${locale}`,
    );
  }
});

test('model documents contain no legacy Examples ownership', () => {
  for (const locale of LOCALES) {
    for (const slug of listModelPageTemplateSlugs()) {
      const document = readDocument(locale, slug);
      const custom = document.custom && typeof document.custom === 'object'
        ? document.custom as Record<string, unknown>
        : {};
      for (const key of LEGACY_GALLERY_KEYS) {
        assert.equal(Object.hasOwn(document, key), false, `${slug}/${locale}/root/${key}`);
        assert.equal(Object.hasOwn(custom, key), false, `${slug}/${locale}/custom/${key}`);
      }
    }
  }
});

test('each model keeps identical EN FR ES Examples structure and semantic IDs', () => {
  for (const slug of listModelPageTemplateSlugs()) {
    const en = parseModelExamplesContent(readDocument('en', slug).examples, slug, 'en');
    for (const locale of ['fr', 'es'] as const) {
      const localized = parseModelExamplesContent(readDocument(locale, slug).examples, slug, locale);
      assert.deepEqual(
        structuralSignature(localized, {
          nullableStringPaths: ['section.defaultCtaLabel', 'section.recreateLabel'],
        }),
        structuralSignature(en, {
          nullableStringPaths: ['section.defaultCtaLabel', 'section.recreateLabel'],
        }),
      );
      assert.deepEqual(localized.filters.map(({ id }) => id), en.filters.map(({ id }) => id));
      assert.equal(localized.showWhenEmpty, en.showWhenEmpty);
      assert.deepEqual(
        localized.proofItems.map(({ id, icon }) => [id, icon]),
        en.proofItems.map(({ id, icon }) => [id, icon]),
      );
      assert.deepEqual(
        localized.fallbackItems?.map(({ id, tags }) => [id, tags]) ?? null,
        en.fallbackItems?.map(({ id, tags }) => [id, tags]) ?? null,
      );
    }
  }
});

test('localized Examples selection never falls back to English', () => {
  assert.match(normalizationSource, /examples:\s*overlay\.examples/);
  assert.doesNotMatch(normalizationSource, /examples:\s*overlay\.examples\s*\?\?\s*base\.examples/);
});

test('P0 model Examples content is backed by two exact durable playlist assets', () => {
  const manifest = JSON.parse(
    readFileSync(path.join(process.cwd(), 'docs', 'model-launch', 'p0-video-example-pack.json'), 'utf8'),
  ) as {
    assets: Array<{ modelId: string; familyId: string; playlistSlugs: string[] }>;
  };
  const p0ModelIds = [
    'wan-3',
    'wan-3-prime',
    'ltx-2-5-fast',
    'ltx-2-5-pro',
    'grok-imagine-video-1-5',
    'flux-3',
    'flux-3-draft',
  ];

  for (const modelId of p0ModelIds) {
    const accepted = manifest.assets.filter((asset) => asset.modelId === modelId);
    assert.equal(accepted.length, 2, modelId);
    for (const locale of LOCALES) {
      const content = parseModelExamplesContent(readDocument(locale, modelId).examples, modelId, locale);
      assert.equal(content.modelSlug, modelId);
      assert.equal(content.showWhenEmpty, false, `${modelId}/${locale} must not render placeholder examples`);
    }
    for (const asset of accepted) {
      assert.deepEqual(
        new Set(asset.playlistSlugs),
        new Set([`family-${asset.familyId}`, `examples-${modelId}`]),
        modelId,
      );
    }
  }
});


test('optional post-gallery content is explicitly absent in untranslated Wan locales', () => {
  for (const locale of LOCALES) {
    const content = parseModelExamplesContent(readDocument(locale, 'wan-3-prime').examples, 'wan-3-prime', locale);
    if (locale === 'en') assert.ok(content.postGallery);
    else assert.equal(content.postGallery, null);
  }
});
