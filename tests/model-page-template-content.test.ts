import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'node:url';

import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { getHubComparisonSlugsForSitemap } from '../frontend/lib/compare-hub/data';
import { getIndexableComparisonSlugs } from '../frontend/lib/compare-hub/indexation';
import { ModelArchivePage } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelArchivePage';
import { parseModelArchiveContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-archive-content';
import { buildModelArchiveMetadata } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-archive-metadata';
import { listFalEngines } from '../frontend/src/config/falEngines.ts';
import { buildModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-data.ts';
import { buildModelSchemaPayloads } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-schema-payloads.ts';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content.ts';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content.ts';
import { buildModelDecisionDataFromContent } from './helpers/model-decision-content.ts';

const MIGRATED_TEMPLATE_SLUGS = [
  'kling-v4',
  'flux-3-max',
  'seedance-1-5-pro',
  'seedance-2-0',
  'seedance-2-0-fast',
  'seedance-2-5',
  'dreamina-seedance-2-0-mini',
  'ltx-2',
  'ltx-2-fast',
  'ltx-2-3-fast',
  'veo-3-1',
  'veo-3-1-fast',
  'veo-3-1-lite',
  'kling-2-5-turbo',
  'kling-2-6-pro',
  'kling-3-pro',
  'kling-3-standard',
  'kling-3-4k',
  'ltx-2-3-pro',
  'seedream',
  'seedream-5-0-flash',
  'seedream-5-5',
  'sora-2',
  'sora-2-pro',
  'wan-2-5',
  'wan-2-6',
  'luma-ray-2',
  'luma-ray-2-flash',
  'luma-ray-3-2',
  'luma-uni-1',
  'luma-uni-1-max',
  'happy-horse-1-1',
  'happy-horse-1-0',
  'minimax-h3',
  'minimax-hailuo-02-text',
  'pika-text-to-video',
  'gpt-image-2',
  'nano-banana',
  'nano-banana-2',
  'nano-banana-pro',
] as const;

const LOCALES = ['en', 'fr', 'es'] as const;
const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LUMA_AGENT_TEMPLATE_SLUGS = ['luma-ray-3-2', 'luma-uni-1', 'luma-uni-1-max'] as const;
const LOCALIZED_LUMA_AGENT_COPY_FORBIDDEN_TERMS =
  /\b(?:fallback|fallback-safe|fal-reference|direct-only|layout|stills?|hero|display pricing|workspace|Workflow|workflows|web-grounded|checks?|loop|loops|labels|asset|assets)\b/i;
const LOCALIZED_LUMA_AGENT_EXAMPLES_FORBIDDEN_TERMS =
  /\b(?:fallback|fallback-safe|fal-reference|direct-only|layout|hero|display pricing|workspace|Workflow|workflows|web-grounded|checks?|loop|loops|labels|asset|assets)\b/i;
const LOCALIZED_CONTENT_SKIP_KEYS = new Set(['brand', 'href', 'icon', 'id', 'image', 'kind', 'modelSlug']);

function getEngine(slug: (typeof MIGRATED_TEMPLATE_SLUGS)[number]) {
  const engine = listFalEngines().find((candidate) => candidate.id === slug || candidate.modelSlug === slug);
  assert.ok(engine, `Missing engine ${slug}`);
  return engine;
}

function visibleDecisionText(decision: NonNullable<ReturnType<typeof buildModelDecisionData>>) {
  return JSON.stringify(
    {
      decisionCards: decision.decisionCards,
      features: decision.features,
      hero: decision.hero,
      media: decision.media,
      meta: decision.meta,
      pricing: decision.pricing,
      referenceWorkflows: decision.referenceWorkflows,
    },
    null,
    2
  );
}

function assertNonEmptyString(value: string, label: string) {
  assert.equal(typeof value, 'string', `${label} should be a string`);
  assert.ok(value.trim().length > 0, `${label} should not be empty`);
}

function readModelContentJson(locale: (typeof LOCALES)[number], slug: string) {
  const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, `${slug}.json`);
  return JSON.parse(readFileSync(contentPath, 'utf8')) as {
    marketingName?: string;
    seo?: { title?: string; description?: string };
    custom?: {
      specSections?: Array<Record<string, unknown>>;
    };
    prompting?: unknown;
    examples?: unknown;
    decision?: unknown;
    archive?: unknown;
  };
}

test('Seedance 2.0 keeps unique titles while introducing a localized Seedance 2.5 discovery module', () => {
  const expectations = {
    en: {
      title: 'Seedance 2.0 | AI Video Model, Pricing, Native Audio & Use Cases | MaxVideoAI',
      href: '/models/seedance-2-5',
      anchor: /Discover (?:the latest )?Seedance 2\.5/i,
    },
    fr: {
      title: 'Seedance 2.0 | Modèle vidéo IA, prix, audio natif et cas d’usage | MaxVideoAI',
      href: '/fr/modeles/seedance-2-5',
      anchor: /Découvrir (?:le nouveau )?Seedance 2\.5/i,
    },
    es: {
      title: 'Seedance 2.0 | Modelo de video IA, precios, audio nativo y ejemplos | MaxVideoAI',
      href: '/es/modelos/seedance-2-5',
      anchor: /Descubrir (?:el nuevo )?Seedance 2\.5/i,
    },
  } as const;

  for (const locale of LOCALES) {
    const content = readModelContentJson(locale, 'seedance-2-0');
    const decision = buildModelDecisionDataFromContent({ engine: getEngine('seedance-2-0'), locale });
    assert.ok(decision);
    const discoveryCard = decision.decisionCards.find((card) => card.cta.href === expectations[locale].href);

    assert.equal(content.marketingName, 'Seedance 2.0');
    assert.equal(content.seo?.title, expectations[locale].title);
    assert.ok(discoveryCard, `${locale} Seedance 2.0 should link to the localized 2.5 profile`);
    assert.match(discoveryCard.cta.label, expectations[locale].anchor);
  }
});

function collectCustomerFacingStrings(value: unknown, skipKeys = new Set<string>()): string[] {
  if (typeof value === 'string') {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectCustomerFacingStrings(entry, skipKeys));
  }

  if (!value || typeof value !== 'object') {
    return [];
  }

  return Object.entries(value).flatMap(([key, entry]) =>
    skipKeys.has(key) ? [] : collectCustomerFacingStrings(entry, skipKeys)
  );
}

test('migrated model templates provide complete localized decision data', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    const engine = getEngine(slug);
    const en = buildModelDecisionDataFromContent({ engine, locale: 'en' });
    assert.ok(en, `${slug}/en decision data should exist`);

    for (const locale of LOCALES) {
      const decision = buildModelDecisionDataFromContent({ engine, locale });
      assert.ok(decision, `${slug}/${locale} decision data should exist`);

      assertNonEmptyString(decision.meta.title, `${slug}/${locale} meta title`);
      assertNonEmptyString(decision.meta.description, `${slug}/${locale} meta description`);
      assertNonEmptyString(decision.hero.subtitle, `${slug}/${locale} hero subtitle`);
      assertNonEmptyString(decision.hero.primaryCta.label, `${slug}/${locale} primary CTA label`);
      assertNonEmptyString(decision.hero.primaryCta.href, `${slug}/${locale} primary CTA href`);
      assertNonEmptyString(decision.hero.secondaryCta.label, `${slug}/${locale} secondary CTA label`);
      assertNonEmptyString(decision.hero.secondaryCta.href, `${slug}/${locale} secondary CTA href`);

      assert.ok(decision.features.length > 0, `${slug}/${locale} should have features`);
      assert.ok(decision.decisionCards.length > 0, `${slug}/${locale} should have decision cards`);
      assert.ok(decision.referenceWorkflows.length > 0, `${slug}/${locale} should have reference workflows`);
      assert.ok(
        decision.hero.subtitleHighlights.length > 0,
        `${slug}/${locale} should have hero subtitle highlights`
      );

      for (const [index, highlight] of decision.hero.subtitleHighlights.entries()) {
        assert.ok(
          decision.hero.subtitle.toLocaleLowerCase(locale).includes(highlight.toLocaleLowerCase(locale)),
          `${slug}/${locale} subtitle highlight ${index + 1} should appear in the localized subtitle`
        );
      }

      assert.ok(
        decision.features.every((feature) => feature.title.trim().length > 0 && feature.body.trim().length > 0),
        `${slug}/${locale} features should have visible title and body copy`
      );
      assert.ok(
        decision.decisionCards.every(
          (card) =>
            card.title.trim().length > 0 &&
            card.body.trim().length > 0 &&
            card.cta.label.trim().length > 0 &&
            card.cta.href.trim().length > 0
        ),
        `${slug}/${locale} decision cards should have visible copy and CTAs`
      );
      assert.ok(
        decision.referenceWorkflows.every(
          (workflow) => workflow.title.trim().length > 0 && workflow.body.trim().length > 0
        ),
        `${slug}/${locale} reference workflows should have visible copy`
      );

      if (locale !== 'en') {
        assert.notEqual(decision.hero.subtitle, en.hero.subtitle, `${slug}/${locale} subtitle should be localized`);
        assert.notEqual(
          decision.meta.description,
          en.meta.description,
          `${slug}/${locale} meta description should be localized`
        );
      }
    }
  }
});

test('Sora 2 Pro template locales retain the strict customer-visible Examples contract', () => {
  const expected = {
    en: ['Example Gallery: Sora 2 Pro Outputs', 'Recreate this Pro shot →', 'Audio on'],
    fr: ['Galerie d’exemples : rendus Sora 2 Pro', 'Recréer ce plan Pro →', 'Audio activé'],
    es: ['Galería de ejemplos: renders Sora 2 Pro', 'Recrear esta toma Pro →', 'Audio activado'],
  } as const;

  for (const locale of LOCALES) {
    const content = readModelContentJson(locale, 'sora-2-pro');
    const examples = parseModelExamplesContent(content.examples, 'sora-2-pro', locale);

    assert.equal(examples.section.title, expected[locale][0]);
    assert.equal(examples.section.recreateLabel, expected[locale][1]);
    assert.equal(examples.filters.find(({ id }) => id === 'audio')?.label, expected[locale][2]);
    assert.deepEqual(
      examples.proofItems.map(({ icon }) => icon),
      ['sparkles', 'zap', 'audio', 'users', 'shield'],
    );
  }
});

test('Luma Ray 3.2 localized spec sections match the English structure', () => {
  const englishSections = readModelContentJson('en', 'luma-ray-3-2').custom?.specSections;
  assert.ok(Array.isArray(englishSections), 'luma-ray-3-2/en should define custom spec sections');

  for (const locale of ['fr', 'es'] as const) {
    const localizedSections = readModelContentJson(locale, 'luma-ray-3-2').custom?.specSections;
    assert.ok(Array.isArray(localizedSections), `luma-ray-3-2/${locale} should define custom spec sections`);
    assert.equal(
      localizedSections.length,
      englishSections.length,
      `luma-ray-3-2/${locale} should keep the same custom spec section count as English`
    );

    for (const [index, englishSection] of englishSections.entries()) {
      const localizedSection = localizedSections[index];
      assert.ok(localizedSection, `luma-ray-3-2/${locale} spec section ${index + 1} should exist`);
      assert.deepEqual(
        Object.keys(localizedSection).sort(),
        Object.keys(englishSection).sort(),
        `luma-ray-3-2/${locale} spec section ${index + 1} should keep the same keys as English`
      );
    }
  }
});

test('Spanish migrated template copy avoids Spain-only second-person and device phrasing', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    const decision = buildModelDecisionDataFromContent({ engine: getEngine(slug), locale: 'es' });
    assert.ok(decision, `${slug}/es decision data should exist`);

    assert.doesNotMatch(
      visibleDecisionText(decision),
      /\b(?:ordenador|vosotros|vosotras|vuestro|vuestra|vuestros|vuestras)\b/i,
      `${slug}/es should avoid Spain-only phrasing in visible copy`
    );
  }
});

test('Luma Agents localized FR and ES copy avoids internal English launch terms', () => {
  for (const locale of ['fr', 'es'] as const) {
    for (const slug of LUMA_AGENT_TEMPLATE_SLUGS) {
      const decision = buildModelDecisionDataFromContent({ engine: getEngine(slug), locale });
      assert.ok(decision, `${slug}/${locale} decision data should exist`);

      for (const value of collectCustomerFacingStrings(decision, LOCALIZED_CONTENT_SKIP_KEYS)) {
        assert.doesNotMatch(
          value,
          LOCALIZED_LUMA_AGENT_COPY_FORBIDDEN_TERMS,
          `${slug}/${locale} decision copy should avoid internal English term in "${value}"`
        );
      }

      const content = readModelContentJson(locale, slug);
      const { examples, ...contentWithoutExamples } = content;
      for (const value of collectCustomerFacingStrings(contentWithoutExamples, LOCALIZED_CONTENT_SKIP_KEYS)) {
        assert.doesNotMatch(
          value,
          LOCALIZED_LUMA_AGENT_COPY_FORBIDDEN_TERMS,
          `${slug}/${locale} localized content should avoid internal English term in "${value}"`
        );
      }
      for (const value of collectCustomerFacingStrings(examples, LOCALIZED_CONTENT_SKIP_KEYS)) {
        assert.doesNotMatch(
          value,
          LOCALIZED_LUMA_AGENT_EXAMPLES_FORBIDDEN_TERMS,
          `${slug}/${locale} localized Examples should avoid internal English term in "${value}"`
        );
      }
    }
  }
});

test('localized content checks scan prompting customer copy but skip semantic kind enums', () => {
  assert.equal(LOCALIZED_CONTENT_SKIP_KEYS.has('examples'), false);
  assert.equal(LOCALIZED_CONTENT_SKIP_KEYS.has('prompting'), false);
  assert.equal(LOCALIZED_CONTENT_SKIP_KEYS.has('kind'), true);
  const content = readModelContentJson('fr', 'luma-uni-1');
  const promptingStrings = collectCustomerFacingStrings(content.prompting, LOCALIZED_CONTENT_SKIP_KEYS);
  const contentStrings = collectCustomerFacingStrings(content, LOCALIZED_CONTENT_SKIP_KEYS);
  assert.ok(promptingStrings.length > 0);
  assert.ok(promptingStrings.every((value) => contentStrings.includes(value)));
});

test('migrated template prompt links keep users on the Prompt Lab section', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    for (const locale of LOCALES) {
      const decision = buildModelDecisionDataFromContent({ engine: getEngine(slug), locale });
      assert.ok(decision, `${slug}/${locale} decision data should exist`);

      const promptQuickLinks = decision.hero.quickLinks.filter((link) => /prompt/i.test(link.label));
      const promptCardCtas = decision.decisionCards
        .map((card) => card.cta)
        .filter((link) => /prompt lab|prompt/i.test(link.label));

      assert.ok(promptQuickLinks.length > 0, `${slug}/${locale} should expose a prompt quick link`);
      const hasApprovedKlingBridge = ['kling-2-5-turbo', 'kling-2-6-pro', 'kling-3-pro', 'kling-3-standard', 'kling-3-4k'].includes(slug);
      if (hasApprovedKlingBridge) {
        const bridgeHref = { en: '/models/kling-v4', fr: '/fr/modeles/kling-v4', es: '/es/modelos/kling-v4' }[locale];
        assert.ok(decision.decisionCards.some(card => card.cta.href === bridgeHref), `${slug}/${locale} should retain its approved current-model bridge`);
      } else {
        assert.ok(promptCardCtas.length > 0, `${slug}/${locale} should expose a Prompt Lab card CTA`);
      }
      assert.ok(
        [...promptQuickLinks, ...promptCardCtas].every((link) => link.href === '#prompting'),
        `${slug}/${locale} prompt links should stay anchored to #prompting`
      );
    }
  }
});

test('migrated app-enabled template links use the active engine id, not only the SEO slug', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    const engine = getEngine(slug);
    const model = getRuntimeModelById(engine.id);
    const expectedHref = `${engine.category === 'image' ? '/app/image' : '/app'}?engine=${engine.id}`;

    for (const locale of LOCALES) {
      const decision = buildModelDecisionDataFromContent({ engine, locale });
      assert.ok(decision, `${slug}/${locale} decision data should exist`);
      if (!engine.surfaces.app.enabled) {
        const localizedArchive = readModelContentJson(locale, slug).archive;
        // Exactly the route's localized archive guard permits retaining historical template data.
        if (model?.lifecycle === 'deep_legacy' && localizedArchive) {
          parseModelArchiveContent(localizedArchive);
          continue;
        }
        assert.doesNotMatch(decision.hero.primaryCta.href, /^\/app(?:\/image)?\?engine=/,
          `${slug}/${locale} disabled models without an archive cannot expose a generation CTA`);
        continue;
      }
      assert.equal(decision.hero.primaryCta.href, expectedHref, `${slug}/${locale} primary CTA should use engine.id`);
    }
  }
});

test('rendered Pika archives preserve localized URLs and history without generation actions', () => {
  const engine = getEngine('pika-text-to-video');
  const model = getRuntimeModelById(engine.id);
  assert.ok(model);
  assert.equal(engine.surfaces.app.enabled, false);
  assert.equal(model.lifecycle, 'deep_legacy');
  assert.equal(model.publication.model.published, true);
  for (const locale of LOCALES) {
    const archive = parseModelArchiveContent(readModelContentJson(locale, model.slug).archive);
    const metadata = buildModelArchiveMetadata(model, archive, locale);
    const prefix = { en: '/models/', fr: '/fr/modeles/', es: '/es/modelos/' }[locale];
    assert.equal(metadata.alternates?.canonical, `https://maxvideoai.com${prefix}pika-text-to-video`);
    assert.ok(archive.historyBody);
    assert.ok(archive.alternatives.every(alternative => getRuntimeModelById(alternative.modelId)?.publication.app.published));
    const previousReact = Object.getOwnPropertyDescriptor(globalThis, 'React');
    Object.defineProperty(globalThis, 'React', { configurable: true, value: React });
    try {
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC',
        children: React.createElement(ModelArchivePage, { model, value: archive, locale }) }));
      const dom = new JSDOM(html);
      try {
        const document = dom.window.document;
        assert.equal(document.querySelector('h1')?.textContent, archive.title);
        const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')];
        assert.ok(links.some(link => link.getAttribute('href') === '/app/library'));
        const examplesHref = { en: '/examples/pika', fr: '/fr/galerie/pika', es: '/es/galeria/pika' }[locale];
        assert.ok(links.some(link => link.getAttribute('href') === examplesHref));
        const comparisonPrefix = { en: '/ai-video-engines/', fr: '/fr/comparatif/', es: '/es/comparativa/' }[locale];
        const expectedComparisons = getIndexableComparisonSlugs(locale, getHubComparisonSlugsForSitemap())
          .filter(pair => pair.split('-vs-').includes(model.slug))
          .map(pair => `${comparisonPrefix}${pair}`).sort();
        assert.ok(expectedComparisons.length > 0);
        const archivedLinks = [...document.querySelectorAll<HTMLAnchorElement>('details[data-archived-comparisons] a[href]')];
        assert.deepEqual(archivedLinks.map(link => link.getAttribute('href')).sort(), expectedComparisons);
        assert.deepEqual(links.map(link => link.getAttribute('href')).sort(), [
          '/app/library', examplesHref, ...expectedComparisons,
          ...archive.alternatives.map(alternative => `${prefix}${getRuntimeModelById(alternative.modelId)!.slug}`),
        ].sort());
        assert.equal(links.some(link => /\/app(?:\/image)?(?:\?|$)/.test(link.getAttribute('href') ?? '')), false,
          `${locale} rendered archive must not offer a generation workspace`);
        assert.equal(document.querySelector('button,form'), null);
        const webpage = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
        assert.equal(webpage['@type'], 'WebPage');
        assert.equal(webpage.url, metadata.alternates?.canonical);
        assert.doesNotMatch(html, /[?&](?:amp;)?engine=pika/);
      } finally { dom.window.close(); }
    } finally {
      if (previousReact) Object.defineProperty(globalThis, 'React', previousReact); else Reflect.deleteProperty(globalThis, 'React');
    }
  }
});

test('image model prompt actions route to the image workspace', () => {
  const promptTabsSource = readFileSync(
    join(
      PROJECT_ROOT,
      'frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelDecisionPromptTabs.client.tsx'
    ),
    'utf8'
  );

  assert.match(promptTabsSource, /usePromptHref:\s*string\s*\|\s*null/);
  assert.doesNotMatch(promptTabsSource, /isImageEngine|\/app\/image\?engine=/);
});

test('Nano Banana Pro uses image-specific pricing scenario labels', () => {
  const nanoPro = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-pro'), locale: 'en' });
  assert.ok(nanoPro);

  assert.deepEqual(
    nanoPro.pricing.scenarios.map((scenario) => scenario.label),
    ['2K still', '4K still', 'Reference edit set']
  );
});

test('Nano Banana 2 uses display pricing and still-image scenario labels', () => {
  const nano2 = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-2'), locale: 'en' });
  assert.ok(nano2);

  assert.deepEqual(
    nano2.pricing.scenarios.map((scenario) => [scenario.label, scenario.value]),
    [
      ['Entry draft', '$0.06'],
      ['Standard preview', '$0.11'],
      ['4K still', '$0.21'],
      ['Reference edit set', '$0.44'],
    ]
  );

  for (const locale of LOCALES) {
    const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, 'nano-banana-2.json');
    const rawContent = readFileSync(contentPath, 'utf8');
    assert.doesNotMatch(rawContent, /\$0\.04|\$0\.08|\$0\.12|0,04 \$|0,08 \$|0,12 \$/);
    assert.match(rawContent, /still images only|images fixes uniquement|solo para imágenes fijas/i);
  }
});

test('Nano Banana pages link to the current image model without changing older generation actions', () => {
  const bases = { en: '/models', fr: '/fr/modeles', es: '/es/modelos' } as const;
  for (const locale of LOCALES) {
    const currentHref = `${bases[locale]}/nano-banana-3`;
    for (const slug of ['nano-banana-2', 'nano-banana-2-1'] as const) {
      const decision = buildModelDecisionDataFromContent({ engine: getEngine(slug), locale });
      assert.ok(decision);
      assert.equal(decision.hero.primaryCta.href, `/app/image?engine=${slug}`);
      assert.ok(decision.hero.quickLinks.some(link => link.href === currentHref));
    }
    const lite = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-lite'), locale });
    assert.ok(lite);
    assert.equal(lite.hero.secondaryCta.href, currentHref);
    assert.equal(lite.decisionCards[0].cta.href, currentHref);
    assert.ok(lite.decisionCards.some(card => card.cta.href === `${bases[locale]}/nano-banana-2`));
  }
});

test('GPT Image 2 stays image-first with text, edit, mask, and display-pricing copy', () => {
  const gptImage = buildModelDecisionDataFromContent({ engine: getEngine('gpt-image-2'), locale: 'en' });
  assert.ok(gptImage);

  assert.equal(gptImage.hero.title, 'GPT Image 2');
  assert.equal(gptImage.hero.primaryCta.href, '/app/image?engine=gpt-image-2');
  assert.deepEqual(
    gptImage.pricing.scenarios.map((scenario) => [scenario.label, scenario.value, scenario.note]),
    [
      ['Product still', '$0.20', 'High-resolution still'],
      ['4K hero still', '$0.54', 'High-resolution still'],
      ['4 medium variants', '$0.24', 'Check live quote'],
    ]
  );
  assert.doesNotMatch(
    visibleDecisionText(gptImage),
    /Seedance 2\.0|Text-to-video|Audio on|12s|16:9|Armored skull biker|before Nano Banana/i
  );

  for (const locale of LOCALES) {
    const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, 'gpt-image-2.json');
    const rawContent = readFileSync(contentPath, 'utf8');
    assert.doesNotMatch(rawContent, /Seedance 2\.0|Armored skull biker|Text-to-video|Audio on|before Nano Banana/i);
    assert.match(rawContent, /MaxVideoAI.*(display|affich|mostr)|cotizacion|devis|quote/i);
    assert.match(rawContent, /mask_url|mask URL|Mask URL/i);
  }
});

test('Seedream uses image-prep identity, official guide copy, and batch pricing context', () => {
  const seedream = buildModelDecisionDataFromContent({ engine: getEngine('seedream'), locale: 'en' });
  assert.ok(seedream);

  assert.equal(seedream.hero.title, 'Seedream 5.0 Lite');
  assert.deepEqual(
    seedream.pricing.scenarios.map((scenario) => [scenario.label, scenario.value, scenario.note]),
    [
      ['2K image', '$0.06', 'Single generated still'],
      ['4K image', '$0.06', 'High-resolution still'],
      ['Reference batch', '$0.24', '4 generated images · $0.06/image'],
    ]
  );

  for (const locale of LOCALES) {
    const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, 'seedream.json');
    const rawContent = readFileSync(contentPath, 'utf8');
    assert.doesNotMatch(rawContent, /Seedream 4\.0-5\.0|BytePlus|ModelArk|docs\.byteplus\.com/i);
    assert.match(rawContent, /4 generated images|4 images générées|4 imágenes generadas/i);
    assert.match(rawContent, /jpeg.*png|png.*jpeg/i);
  }
});

test('Luma Uni image pages stay image-only and avoid compare routes', () => {
  for (const slug of ['luma-uni-1', 'luma-uni-1-max'] as const) {
    const decision = buildModelDecisionDataFromContent({ engine: getEngine(slug), locale: 'en' });
    assert.ok(decision);
    assert.match(decision.hero.primaryCta.href, /^\/app\/image\?engine=/);
    assert.doesNotMatch(visibleDecisionText(decision), /text-to-video|image-to-video|MP4|HDR|EXR|vs /i);

    for (const locale of LOCALES) {
      const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, `${slug}.json`);
      const rawContent = readFileSync(contentPath, 'utf8');
      assert.doesNotMatch(rawContent, /\/ai-video-engines\/|compare|comparar|comparer|vs /i);
      assert.doesNotMatch(rawContent, /text-to-video|image-to-video|MP4|HDR|EXR/i);
    }
  }
});

test('Luma Ray 3.2 page is Modify/Reframe-first and does not expose direct-only HDR copy at launch', () => {
  const decision = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-3-2'), locale: 'en' });
  assert.ok(decision);
  assert.equal(decision.hero.primaryCta.href, '/app?engine=luma-ray-3-2');
  assert.doesNotMatch(visibleDecisionText(decision), /EXR|HDR export|video edit controls/i);
  assert.match(visibleDecisionText(decision), /Modify|Reframe|guide\/keyframe|source-video/i);
  assert.match(visibleDecisionText(decision), /silent video outputs|Silent by design/i);
  assert.match(visibleDecisionText(decision), /5s|10s|540p|720p|1080p/i);
});

test('migrated localized model content avoids placeholder media copy', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    for (const locale of LOCALES) {
      const contentPath = join(PROJECT_ROOT, 'content', 'models', locale, `${slug}.json`);
      const rawContent = readFileSync(contentPath, 'utf8');
      const content = JSON.parse(rawContent) as {
        seo?: { image?: string };
        examples?: unknown;
      };
      const seoImage = content.seo?.image ?? '';
      const examples = parseModelExamplesContent(content.examples, slug, locale);

      assert.doesNotMatch(
        seoImage,
        /\/assets\/placeholders\/|placeholder/i,
        `${slug}/${locale} SEO image should not point to placeholder media`
      );
      assert.doesNotMatch(
        examples.section.intro,
        /placeholder/i,
        `${slug}/${locale} Examples intro should not expose branch placeholder copy`
      );
      assert.doesNotMatch(
        rawContent,
        /<img[^>]+src=["']image["']|src=["']\s*image\s*["']/i,
        `${slug}/${locale} should not contain broken img src=image placeholders`
      );
    }
  }
});

test('shared decision sections do not hardcode Seedance identity fallbacks', () => {
  const decisionSectionPaths = [
    'ModelDecisionPromptingSection.tsx',
    'ModelDecisionTipsSection.tsx',
    'ModelDecisionSafetyFaqSection.tsx',
  ].map((file) =>
    join(
      PROJECT_ROOT,
      'frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components',
      file
    )
  );
  const sharedSource = decisionSectionPaths.map((path) => readFileSync(path, 'utf8')).join('\n');

  assert.doesNotMatch(
    sharedSource,
    /Prompt Lab — Seedance 2\.0|How Seedance 2\.0 uses references|strongest results with Seedance 2\.0|responsible creation with Seedance 2\.0|engine:\s*['"]Seedance 2\.0['"]/,
    'shared decision components should derive identity fallback copy from the active model name'
  );
});

test('migrated template metadata preserves non-cannibalizing route intent', () => {
  const seedance = buildModelDecisionDataFromContent({ engine: getEngine('seedance-2-0'), locale: 'en' });
  const seedanceFast = buildModelDecisionDataFromContent({ engine: getEngine('seedance-2-0-fast'), locale: 'en' });
  const seedance15 = buildModelDecisionDataFromContent({ engine: getEngine('seedance-1-5-pro'), locale: 'en' });
  const veo = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1'), locale: 'en' });
  const veoFast = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1-fast'), locale: 'en' });
  const veoLite = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1-lite'), locale: 'en' });
  const kling25 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-5-turbo'), locale: 'en' });
  const kling26 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-6-pro'), locale: 'en' });
  const kling = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-pro'), locale: 'en' });
  const klingStandard = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-standard'), locale: 'en' });
  const kling4k = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-4k'), locale: 'en' });
  const ltx2 = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2'), locale: 'en' });
  const ltx2Fast = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-fast'), locale: 'en' });
  const ltxFast = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-3-fast'), locale: 'en' });
  const ltxPro = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-3-pro'), locale: 'en' });
  const seedream = buildModelDecisionDataFromContent({ engine: getEngine('seedream'), locale: 'en' });
  const sora = buildModelDecisionDataFromContent({ engine: getEngine('sora-2'), locale: 'en' });
  const soraPro = buildModelDecisionDataFromContent({ engine: getEngine('sora-2-pro'), locale: 'en' });
  const wan25 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-5'), locale: 'en' });
  const wan26 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-6'), locale: 'en' });
  const luma = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2'), locale: 'en' });
  const lumaFlash = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2-flash'), locale: 'en' });
  const lumaRay32 = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-3-2'), locale: 'en' });
  const lumaUni = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1'), locale: 'en' });
  const lumaUniMax = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1-max'), locale: 'en' });
  const happyHorse11 = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-1'), locale: 'en' });
  const happyHorse = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-0'), locale: 'en' });
  const hailuo = buildModelDecisionDataFromContent({ engine: getEngine('minimax-hailuo-02-text'), locale: 'en' });
  const pika = buildModelDecisionDataFromContent({ engine: getEngine('pika-text-to-video'), locale: 'en' });
  const gptImage = buildModelDecisionDataFromContent({ engine: getEngine('gpt-image-2'), locale: 'en' });
  const nano = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana'), locale: 'en' });
  const nano2 = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-2'), locale: 'en' });
  const nanoPro = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-pro'), locale: 'en' });

  assert.ok(seedance);
  assert.ok(seedanceFast);
  assert.ok(seedance15);
  assert.ok(veo);
  assert.ok(veoFast);
  assert.ok(veoLite);
  assert.ok(kling25);
  assert.ok(kling26);
  assert.ok(kling);
  assert.ok(klingStandard);
  assert.ok(kling4k);
  assert.ok(ltx2);
  assert.ok(ltx2Fast);
  assert.ok(ltxFast);
  assert.ok(ltxPro);
  assert.ok(seedream);
  assert.ok(sora);
  assert.ok(soraPro);
  assert.ok(wan25);
  assert.ok(wan26);
  assert.ok(luma);
  assert.ok(lumaFlash);
  assert.ok(lumaRay32);
  assert.ok(lumaUni);
  assert.ok(lumaUniMax);
  assert.ok(luma);
  assert.ok(lumaFlash);
  assert.ok(luma);
  assert.ok(lumaFlash);
  assert.ok(happyHorse11);
  assert.ok(happyHorse);
  assert.ok(hailuo);
  assert.ok(pika);
  assert.ok(gptImage);
  assert.ok(nano);
  assert.ok(nano2);
  assert.ok(nanoPro);

  assert.equal(seedance.meta.title, 'Seedance 2.0 AI Video: Max Length, Pricing & Best Uses');
  assert.equal(
    seedance.meta.description,
    'See Seedance 2.0 pricing, 4K output, max video length, native audio, reference workflows and when to use it instead of Seedance Fast.'
  );
  assert.notEqual(seedanceFast.meta.title, seedance.meta.title);
  assert.notEqual(seedanceFast.meta.description, seedance.meta.description);
  assert.equal(ltxFast.meta.title, 'LTX 2.3 Fast: Pricing, Max Length & Fast vs Pro');
  assert.equal(
    ltxFast.meta.description,
    'Compare LTX 2.3 Fast pricing, max length, resolution limits and when to use Fast instead of LTX 2.3 Pro for draft loops and prompt testing.'
  );
  assert.equal(veo.meta.title, 'Google Veo 3.1 AI Video: Price, Prompts & References');
  assert.equal(
    veo.meta.description,
    'See Google Veo 3.1 pricing, native audio, image references, first/last frame control, prompt tips and best uses before you render.'
  );

  const routeTitles = new Map([
    ['veo-3-1', veo.meta.title],
    ['veo-3-1-fast', veoFast.meta.title],
    ['veo-3-1-lite', veoLite.meta.title],
    ['kling-2-5-turbo', kling25.meta.title],
    ['kling-2-6-pro', kling26.meta.title],
    ['kling-3-pro', kling.meta.title],
    ['kling-3-standard', klingStandard.meta.title],
    ['kling-3-4k', kling4k.meta.title],
    ['ltx-2', ltx2.meta.title],
    ['ltx-2-fast', ltx2Fast.meta.title],
    ['ltx-2-3-fast', ltxFast.meta.title],
    ['ltx-2-3-pro', ltxPro.meta.title],
    ['seedream', seedream.meta.title],
    ['seedance-1-5-pro', seedance15.meta.title],
    ['sora-2', sora.meta.title],
    ['sora-2-pro', soraPro.meta.title],
    ['wan-2-5', wan25.meta.title],
    ['wan-2-6', wan26.meta.title],
    ['luma-ray-2', luma.meta.title],
    ['luma-ray-2-flash', lumaFlash.meta.title],
    ['luma-ray-3-2', lumaRay32.meta.title],
    ['luma-uni-1', lumaUni.meta.title],
    ['luma-uni-1-max', lumaUniMax.meta.title],
    ['happy-horse-1-1', happyHorse11.meta.title],
    ['happy-horse-1-0', happyHorse.meta.title],
    ['minimax-hailuo-02-text', hailuo.meta.title],
    ['pika-text-to-video', pika.meta.title],
    ['gpt-image-2', gptImage.meta.title],
    ['nano-banana', nano.meta.title],
    ['nano-banana-2', nano2.meta.title],
    ['nano-banana-pro', nanoPro.meta.title],
  ]);
  assert.equal(new Set(routeTitles.values()).size, routeTitles.size, 'priority migrated title tags should be distinct');
  assert.match(veo.meta.title, /Pricing|References|Native Audio/i);
  assert.match(kling25.meta.title, /Pricing|Silent Drafts/i);
  assert.match(kling26.meta.title, /Pricing|Audio|Examples/i);
  assert.match(kling.meta.title, /Pricing|Control|15s/i);
  assert.match(ltx2.meta.title, /Pricing|4K Clips/i);
  assert.match(ltx2Fast.meta.title, /Pricing|20s Drafts/i);
  assert.match(seedream.meta.title, /Image Pricing|Reference Prep/i);
  assert.match(seedance15.meta.title, /historical model/i);
  assert.match(sora.meta.title, /generation closed/i);
  assert.match(soraPro.meta.title, /generation closed/i);
  assert.match(wan25.meta.title, /Pricing|Audio Drafts|Examples/i);
  assert.match(wan26.meta.title, /Pricing|References|Examples/i);
  assert.match(luma.meta.title, /Legacy|Modify|Reframe/i);
  assert.match(lumaFlash.meta.title, /Legacy|Pricing|Drafts/i);
  assert.match(lumaRay32.meta.title, /Pricing|5s\/10s|Examples/i);
  assert.match(lumaUni.meta.title, /Image Pricing|References|Editing/i);
  assert.match(lumaUniMax.meta.title, /Pricing|2K Images|Editing/i);
  assert.match(happyHorse11.meta.title, /Pricing|Native Audio|Reference/i);
  assert.match(happyHorse.meta.title, /Legacy|Video Edit/i);
  assert.match(hailuo.meta.title, /Pricing|Motion Drafts|Examples/i);
  assert.equal(pika.meta.title, 'Pika Text-to-Video Limits: 5s/10s, Pricing & Best Uses');
  assert.equal(
    pika.meta.description,
    'Check Pika 2.2 text-to-video limits, 5s/10s duration, 720p/1080p pricing and when to use another AI video model.'
  );
  assert.match(gptImage.meta.title, /Pricing|Text Rendering|Editing/i);
  assert.match(nano.meta.title, /Pricing|Fast Image Drafts|Edits/i);
  assert.match(nano2.meta.title, /Pricing|Grounded Images|Editing/i);
  assert.match(nanoPro.meta.title, /Pricing|4K Images|Typography/i);
  assert.notEqual(sora.meta.title, soraPro.meta.title);
  assert.notEqual(sora.meta.description, soraPro.meta.description);
  assert.notEqual(wan25.meta.title, wan26.meta.title);
  assert.notEqual(wan25.meta.description, wan26.meta.description);
  assert.notEqual(luma.meta.title, lumaFlash.meta.title);
  assert.notEqual(luma.meta.description, lumaFlash.meta.description);
});

test('migrated template visible copy avoids route cannibalization claims', () => {
  const seedanceFast = buildModelDecisionDataFromContent({ engine: getEngine('seedance-2-0-fast'), locale: 'en' });
  const seedanceMini = buildModelDecisionDataFromContent({ engine: getEngine('dreamina-seedance-2-0-mini'), locale: 'en' });
  const seedance15 = buildModelDecisionDataFromContent({ engine: getEngine('seedance-1-5-pro'), locale: 'en' });
  const seedance = buildModelDecisionDataFromContent({ engine: getEngine('seedance-2-0'), locale: 'en' });
  const ltx2 = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2'), locale: 'en' });
  const ltx2Fast = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-fast'), locale: 'en' });
  const ltxFast = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-3-fast'), locale: 'en' });
  const ltxPro = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-3-pro'), locale: 'en' });
  const kling25 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-5-turbo'), locale: 'en' });
  const kling26 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-6-pro'), locale: 'en' });
  const sora = buildModelDecisionDataFromContent({ engine: getEngine('sora-2'), locale: 'en' });
  const soraPro = buildModelDecisionDataFromContent({ engine: getEngine('sora-2-pro'), locale: 'en' });
  const wan25 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-5'), locale: 'en' });
  const wan26 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-6'), locale: 'en' });
  const luma = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2'), locale: 'en' });
  const lumaFlash = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2-flash'), locale: 'en' });
  const lumaRay32 = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-3-2'), locale: 'en' });
  const lumaUni = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1'), locale: 'en' });
  const lumaUniMax = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1-max'), locale: 'en' });
  const happyHorse11 = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-1'), locale: 'en' });
  const happyHorse = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-0'), locale: 'en' });
  const hailuo = buildModelDecisionDataFromContent({ engine: getEngine('minimax-hailuo-02-text'), locale: 'en' });
  const pika = buildModelDecisionDataFromContent({ engine: getEngine('pika-text-to-video'), locale: 'en' });
  const gptImage = buildModelDecisionDataFromContent({ engine: getEngine('gpt-image-2'), locale: 'en' });
  const nano = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana'), locale: 'en' });
  const nano2 = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-2'), locale: 'en' });
  const nanoPro = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-pro'), locale: 'en' });

  assert.ok(seedanceFast);
  assert.ok(seedanceMini);
  assert.ok(seedance15);
  assert.ok(seedance);
  assert.ok(ltx2);
  assert.ok(ltx2Fast);
  assert.ok(ltxFast);
  assert.ok(ltxPro);
  assert.ok(kling25);
  assert.ok(kling26);
  assert.ok(sora);
  assert.ok(soraPro);
  assert.ok(wan25);
  assert.ok(wan26);
  assert.ok(luma);
  assert.ok(lumaFlash);
  assert.ok(lumaRay32);
  assert.ok(lumaUni);
  assert.ok(lumaUniMax);
  assert.ok(happyHorse11);
  assert.ok(happyHorse);
  assert.ok(hailuo);
  assert.ok(pika);
  assert.ok(gptImage);
  assert.ok(nano);
  assert.ok(nano2);
  assert.ok(nanoPro);

  assert.doesNotMatch(
    visibleDecisionText(seedanceFast),
    /final-quality|native audio|polished ads|current (?:seedance )?production route/i
  );
  assert.match(visibleDecisionText(seedance), /current (?:Dreamina )?Seedance production route/i);
  assert.match(visibleDecisionText(seedance), /native audio/i);
  assert.match(visibleDecisionText(seedance), /multi-shot/i);
  assert.match(visibleDecisionText(seedanceMini), /lower-cost|batch|value/i);
  assert.doesNotMatch(
    visibleDecisionText(seedanceMini),
    /1080p|flagship|replaces Seedance 2\.0/i,
    'Seedance 2.0 Mini should stay lower-cost batch/value positioned without production-route overclaims'
  );
  assert.match(visibleDecisionText(seedance15), /no longer available for new generations/i);
  assert.match(visibleDecisionText(seedance15), /camera-fixed|seed/i);
  assert.doesNotMatch(
    visibleDecisionText(seedance15),
    /current Seedance production route|broader reference workflows/i,
    'Seedance 1.5 Pro should not cannibalize Seedance 2.0 production-route copy'
  );
  assert.doesNotMatch(visibleDecisionText(ltxFast), /audio-to-video|retake|extend/i);
  assert.match(visibleDecisionText(ltxPro), /audio-to-video|retake|extend/i);
  assert.doesNotMatch(visibleDecisionText(ltxPro), /\/app\?engine=ltx-2-3-pro/i);
  assert.match(visibleDecisionText(ltx2), /supported older Pro LTX route|16:9 clips/i);
  assert.match(visibleDecisionText(ltx2Fast), /supported older fast LTX route|20s timing checks/i);
  assert.doesNotMatch(visibleDecisionText(ltx2), /audio-to-video|retake|extend|vertical\/social|9:16/i);
  assert.doesNotMatch(visibleDecisionText(ltx2Fast), /audio-to-video|retake|extend|vertical\/social|9:16/i);
  assert.match(visibleDecisionText(kling25), /silent|look-dev|negative prompt/i);
  assert.doesNotMatch(visibleDecisionText(kling25), /native audio|Audio on|4K|Elements|15s|voice IDs/i);
  assert.match(visibleDecisionText(kling26), /supported older Kling route|native audio|1080p/i);
  assert.doesNotMatch(visibleDecisionText(kling26), /4K|Elements|15s|voice IDs/i);
  assert.doesNotMatch(
    visibleDecisionText(sora),
    /1080p delivery|higher-resolution finals|Pro route/i,
    'Sora 2 copy should not cannibalize Sora 2 Pro final-delivery intent'
  );
  assert.doesNotMatch(
    visibleDecisionText(soraPro),
    /fast 720p concept passes|faster 720p concept|idea machine/i,
    'Sora 2 Pro copy should not cannibalize Sora 2 concept-pass intent'
  );
  assert.match(visibleDecisionText(wan26), /15s multi-shot|reference-to-video/i);
  assert.match(visibleDecisionText(wan25), /Audio-ready 5-10s|prompt expansion/i);
  assert.doesNotMatch(
    wan25.hero.subtitle,
    /15s|reference-to-video/i,
    'Wan 2.5 hero should not cannibalize Wan 2.6 reference-video positioning'
  );
  assert.match(visibleDecisionText(luma), /legacy|Ray 3\.2|Modify|Reframe/i);
  assert.match(visibleDecisionText(lumaFlash), /legacy|Ray 3\.2|Flash/i);
  assert.match(visibleDecisionText(lumaRay32), /5s|10s|540p|720p|1080p/i);
  assert.match(visibleDecisionText(lumaUni), /2K image generation|image edits|multi-reference guidance/i);
  assert.match(visibleDecisionText(lumaUniMax), /Higher-fidelity Uni-1 stills|precise image revisions|reference-led edits/i);
  assert.doesNotMatch(
    visibleDecisionText(lumaFlash),
    /higher-confidence finals|delivery-ready Luma variants|premium cinematic generation workflow/i,
    'Luma Ray 2 Flash should not revive old Ray 2 final-route positioning'
  );
  assert.doesNotMatch(
    visibleDecisionText(luma),
    /lower-cost iteration|draft speed|fast Luma drafts/i,
    'Luma Ray 2 should not cannibalize Flash draft-route positioning'
  );
  assert.doesNotMatch(visibleDecisionText(lumaRay32), /HDR export|EXR|video edit controls/i);
  assert.doesNotMatch(visibleDecisionText(lumaUni), /text-to-video|image-to-video|MP4|HDR|EXR|vs /i);
  assert.doesNotMatch(visibleDecisionText(lumaUniMax), /text-to-video|image-to-video|MP4|HDR|EXR|vs /i);
  assert.match(visibleDecisionText(happyHorse11), /native audio|lip-sync|reference-to-video|image-to-video/i);
  assert.match(visibleDecisionText(happyHorse), /legacy|video edit|Happy Horse 1\.1/i);
  assert.doesNotMatch(
    visibleDecisionText(happyHorse11),
    /silent storyboard|budget motion drafts|stylized social loops/i,
    'Happy Horse 1.1 should stay current audio/reference focused'
  );
  assert.doesNotMatch(
    visibleDecisionText(happyHorse),
    /silent storyboard|budget motion drafts|stylized social loops/i,
    'Happy Horse 1.0 should stay legacy video-edit focused'
  );
  assert.match(visibleDecisionText(hailuo), /budget motion|physics|silent|512P|768P/i);
  assert.doesNotMatch(
    visibleDecisionText(hailuo),
    /native audio|lip-sync|R2V references|seeds|negative prompts/i,
    'Hailuo 02 should stay silent budget-motion focused'
  );
  assert.match(visibleDecisionText(pika), /stylized|seeds|negative prompts|social loops|silent/i);
  assert.doesNotMatch(
    visibleDecisionText(pika),
    /native audio|lip-sync|physics-aware tests|R2V references/i,
    'Pika should stay stylized social-loop focused'
  );
  assert.match(visibleDecisionText(gptImage), /readable text|product stills|controlled edits/i);
  assert.doesNotMatch(
    visibleDecisionText(gptImage),
    /web grounding|wide aspect ratios|batch image variants|4K campaign stills/i,
    'GPT Image 2 should stay text/product/edit focused'
  );
  assert.match(visibleDecisionText(nano), /fast still drafts|reference edits|batch image variants/i);
  assert.doesNotMatch(
    visibleDecisionText(nano),
    /web grounding|typography-focused|4K campaign stills/i,
    'Nano Banana should stay fast batch-route focused'
  );
  assert.match(visibleDecisionText(nano2), /grounded image generation|wide aspect ratios|multi-reference edits/i);
  assert.doesNotMatch(
    visibleDecisionText(nano2),
    /typography-focused 4K campaign|OpenAI image generation model/i,
    'Nano Banana 2 should stay grounded image-route focused'
  );
  assert.match(visibleDecisionText(nanoPro), /4K campaign stills|typography-focused edits|multi-image references/i);
  assert.doesNotMatch(
    visibleDecisionText(nanoPro),
    /web grounding|cheap fast batches|fast still drafts/i,
    'Nano Banana Pro should stay pro campaign-route focused'
  );

  for (const locale of LOCALES) {
    const veo = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1'), locale });
    const veoFast = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1-fast'), locale });
    const veoLite = buildModelDecisionDataFromContent({ engine: getEngine('veo-3-1-lite'), locale });
    const localizedKling25 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-5-turbo'), locale });
    const localizedSeedanceMini = buildModelDecisionDataFromContent({ engine: getEngine('dreamina-seedance-2-0-mini'), locale });
    const localizedKling26 = buildModelDecisionDataFromContent({ engine: getEngine('kling-2-6-pro'), locale });
    const kling = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-pro'), locale });
    const klingStandard = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-standard'), locale });
    const kling4k = buildModelDecisionDataFromContent({ engine: getEngine('kling-3-4k'), locale });
    const seedream = buildModelDecisionDataFromContent({ engine: getEngine('seedream'), locale });
    const localizedSora = buildModelDecisionDataFromContent({ engine: getEngine('sora-2'), locale });
    const localizedSoraPro = buildModelDecisionDataFromContent({ engine: getEngine('sora-2-pro'), locale });
    const localizedWan25 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-5'), locale });
    const localizedWan26 = buildModelDecisionDataFromContent({ engine: getEngine('wan-2-6'), locale });
    const localizedLtx2 = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2'), locale });
    const localizedLtx2Fast = buildModelDecisionDataFromContent({ engine: getEngine('ltx-2-fast'), locale });
    const localizedLuma = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2'), locale });
    const localizedLumaFlash = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-2-flash'), locale });
    const localizedLumaRay32 = buildModelDecisionDataFromContent({ engine: getEngine('luma-ray-3-2'), locale });
    const localizedLumaUni = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1'), locale });
    const localizedLumaUniMax = buildModelDecisionDataFromContent({ engine: getEngine('luma-uni-1-max'), locale });
    const localizedHappyHorse11 = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-1'), locale });
    const localizedHappyHorse = buildModelDecisionDataFromContent({ engine: getEngine('happy-horse-1-0'), locale });
    const localizedHailuo = buildModelDecisionDataFromContent({ engine: getEngine('minimax-hailuo-02-text'), locale });
    const localizedPika = buildModelDecisionDataFromContent({ engine: getEngine('pika-text-to-video'), locale });
    const localizedGptImage = buildModelDecisionDataFromContent({ engine: getEngine('gpt-image-2'), locale });
    const localizedNano = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana'), locale });
    const localizedNano2 = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-2'), locale });
    const localizedNanoPro = buildModelDecisionDataFromContent({ engine: getEngine('nano-banana-pro'), locale });

    assert.ok(veo);
    assert.ok(veoFast);
    assert.ok(veoLite);
    assert.ok(localizedKling25);
    assert.ok(localizedSeedanceMini);
    assert.ok(localizedKling26);
    assert.ok(kling);
    assert.ok(klingStandard);
    assert.ok(kling4k);
    assert.ok(seedream);
    assert.ok(localizedSora);
    assert.ok(localizedSoraPro);
    assert.ok(localizedWan25);
    assert.ok(localizedWan26);
    assert.ok(localizedLtx2);
    assert.ok(localizedLtx2Fast);
    assert.ok(localizedLuma);
    assert.ok(localizedLumaFlash);
    assert.ok(localizedLumaRay32);
    assert.ok(localizedLumaUni);
    assert.ok(localizedLumaUniMax);
    assert.ok(localizedHappyHorse11);
    assert.ok(localizedHappyHorse);
    assert.ok(localizedHailuo);
    assert.ok(localizedPika);
    assert.ok(localizedGptImage);
    assert.ok(localizedNano);
    assert.ok(localizedNano2);
    assert.ok(localizedNanoPro);

    assert.match(visibleDecisionText(veo), /4K/i, `Veo 3.1 ${locale} copy should mention 4K`);
    assert.match(visibleDecisionText(veoFast), /4K/i, `Veo 3.1 Fast ${locale} copy should mention 4K`);
    assert.doesNotMatch(visibleDecisionText(veoLite), /4K/i, `Veo 3.1 Lite ${locale} copy should not claim 4K`);
    assert.doesNotMatch(
      visibleDecisionText(localizedSeedanceMini),
      /1080p|flagship|replaces Seedance 2\.0|replace Seedance 2\.0|remplace Seedance 2\.0|reemplaza Seedance 2\.0/i,
      `Seedance 2.0 Mini ${locale} copy should not claim final-route, 1080p, or replacement capabilities`
    );
    assert.match(
      visibleDecisionText(localizedSeedanceMini),
      /480p/i,
      `Seedance 2.0 Mini ${locale} copy should mention 480p`
    );
    assert.match(
      visibleDecisionText(localizedSeedanceMini),
      /720p/i,
      `Seedance 2.0 Mini ${locale} copy should mention 720p`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedKling25),
      /native audio|Audio on|Audio activ|Audio nativo|4K|Omni|voice IDs|Elements/i,
      `Kling 2.5 Turbo ${locale} copy should stay silent legacy draft focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedKling26),
      /4K|Omni|voice IDs|Elements|15s/i,
      `Kling 2.6 Pro ${locale} copy should not claim Kling 3 or unavailable routes`
    );
    assert.doesNotMatch(
      visibleDecisionText(kling),
      /4K|Omni|voice IDs|Elements/i,
      `Kling 3 Pro ${locale} copy should not claim unavailable routes`
    );
    assert.doesNotMatch(
      visibleDecisionText(klingStandard),
      /4K|Omni|voice IDs|Elements/i,
      `Kling 3 Standard ${locale} copy should not claim unavailable routes`
    );
    assert.doesNotMatch(
      visibleDecisionText(kling4k),
      /upscale|upscal/i,
      `Kling 3 4K ${locale} copy should frame native 4K without upscale language`
    );
    assert.doesNotMatch(
      visibleDecisionText(seedream),
      /direct video generation|generate videos|text-to-video|image-to-video/i,
      `Seedream ${locale} copy should not imply direct video generation`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedSora),
      /higher-resolution finals|Pro route/i,
      `Sora 2 ${locale} copy should stay 720p-focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedSoraPro),
      /longer AI videos|long-form/i,
      `Sora 2 Pro ${locale} copy should not claim longer or long-form output`
    );
    assert.doesNotMatch(
      localizedWan25.hero.subtitle,
      /15s|15 s|reference-to-video/i,
      `Wan 2.5 ${locale} hero should stay shorter audio-check focused`
    );
    assert.match(
      visibleDecisionText(localizedWan26),
      /15s|15 s|reference-to-video/i,
      `Wan 2.6 ${locale} copy should own the 15s/reference-video intent`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLtx2),
      /audio-to-video|retake|extend|vertical\/social|9:16/i,
      `LTX 2 ${locale} copy should not claim current LTX 2.3 production or format capabilities`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLtx2Fast),
      /audio-to-video|retake|extend|vertical\/social|9:16/i,
      `LTX 2 Fast ${locale} copy should not claim current LTX 2.3 fast capabilities`
    );
    assert.doesNotMatch(
    visibleDecisionText(localizedLuma),
      /audio native|audio natif|audio nativo|lower-cost iteration|iteración de menor costo|current default|route actuelle par défaut/i,
      `Luma Ray 2 ${locale} copy should stay legacy/edit-route focused without audio or Flash-current positioning`
    );
    assert.match(
      visibleDecisionText(localizedLuma),
      /Ray 3\.2|ancienne génération|generación anterior|legacy/i,
      `Luma Ray 2 ${locale} copy should route new Luma work toward Ray 3.2`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLumaFlash),
      /premium final|rendus finaux premium|finales premium|higher-confidence finals|current default|route actuelle par défaut/i,
      `Luma Ray 2 Flash ${locale} copy should stay legacy fast-route focused`
    );
    assert.match(
      visibleDecisionText(localizedLumaFlash),
      /Ray 3\.2|ancienne génération|generación anterior|legacy/i,
      `Luma Ray 2 Flash ${locale} copy should route new Luma work toward Ray 3.2`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLumaRay32),
      /HDR export|EXR|video edit controls/i,
      `Luma Ray 3.2 ${locale} copy should stay public Modify/Reframe focused`
    );
    assert.match(
      visibleDecisionText(localizedLumaRay32),
      /Modify|Reframe/i,
      `Luma Ray 3.2 ${locale} copy should emphasize Modify and Reframe`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLumaUni),
      /text-to-video|image-to-video|MP4|HDR|EXR|vs /i,
      `Luma Uni-1 ${locale} copy should stay image-only`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedLumaUniMax),
      /text-to-video|image-to-video|MP4|HDR|EXR|vs /i,
      `Luma Uni-1 Max ${locale} copy should stay image-only`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedHappyHorse11),
      /silent storyboard|storyboard silencieux|storyboard sin audio|budget motion drafts|brouillons mouvement économiques|borradores de movimiento económicos/i,
      `Happy Horse 1.1 ${locale} copy should not cannibalize Hailuo draft positioning`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedHappyHorse),
      /silent storyboard|storyboard silencieux|storyboard sin audio|budget motion drafts|brouillons mouvement économiques|borradores de movimiento económicos/i,
      `Happy Horse 1.0 ${locale} copy should not cannibalize Hailuo draft positioning`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedHailuo),
      /lip-sync|R2V references|références R2V|referencias R2V|seeds|negative prompts|prompts négatifs|prompts negativos/i,
      `Hailuo 02 ${locale} copy should stay budget silent-motion focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedPika),
      /native audio|audio natif|audio nativo|lip-sync|R2V references|références R2V|referencias R2V|physics-aware tests|tests physiques|pruebas físicas/i,
      `Pika ${locale} copy should stay stylized silent-loop focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedGptImage),
      /web grounding|grounding web|4K campaign stills|visuels campagne 4K|stills de campaña 4K|batch image variants|variantes en lot/i,
      `GPT Image 2 ${locale} copy should stay text/product/edit focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedNano),
      /web grounding|grounding web|typography-focused|typographie|tipografía|4K campaign stills|visuels campagne 4K|stills de campaña 4K/i,
      `Nano Banana ${locale} copy should stay fast batch-route focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedNano2),
      /typography-focused 4K campaign|retouches orientées typographie|ediciones enfocadas en tipografía|OpenAI image generation model|modèle image OpenAI|modelo de imagen OpenAI/i,
      `Nano Banana 2 ${locale} copy should stay grounded image-route focused`
    );
    assert.doesNotMatch(
      visibleDecisionText(localizedNanoPro),
      /web grounding|grounding web|cheap fast batches|fast still drafts|brouillons image rapides|borradores rápidos de imagen/i,
      `Nano Banana Pro ${locale} copy should stay pro campaign-route focused`
    );
  }
});

test('Seedance 2.0 Mini content JSON is localized and keeps Mini specs accurate', () => {
  const requiredPatterns = {
    en: /lower-cost|batch|value|video editing|extension/i,
    fr: /coût réduit|lots?|valeur|édition vidéo|prolongation/i,
    es: /menor costo|lotes?|valor|edición de video|extensión/i,
  } as const;

  for (const locale of LOCALES) {
    const rawContent = readFileSync(join(PROJECT_ROOT, 'content', 'models', locale, 'dreamina-seedance-2-0-mini.json'), 'utf8');
    const content = JSON.parse(rawContent) as {
      overview?: string;
      marketingName?: string;
      hero?: { badge?: string; ctaPrimary?: { href?: string }; secondaryLinks?: Array<{ href?: string }> };
      technicalOverview?: Array<{ label?: string; body?: string }>;
      custom?: {
        specSections?: Array<{ items?: string[] }>;
      };
      prompting?: unknown;
    };
    const prompting = parseModelPromptingContent(
      content.prompting,
      'dreamina-seedance-2-0-mini',
      locale,
      `content/models/${locale}/dreamina-seedance-2-0-mini.json#prompting`,
    );
    const customerText = collectCustomerFacingStrings(content, LOCALIZED_CONTENT_SKIP_KEYS).join(' ');
    const miniSpecsText = collectCustomerFacingStrings(
      {
        overview: content.overview,
        heroBadge: content.hero?.badge,
        technicalOverview: content.technicalOverview,
        specSections: content.custom?.specSections,
      },
      LOCALIZED_CONTENT_SKIP_KEYS
    ).join(' ');

    assert.equal(content.marketingName, 'Dreamina Seedance 2.0 Mini');
    assert.equal(content.hero?.ctaPrimary?.href, '/app?engine=seedance-2-0-mini');
    assert.ok(
      content.hero?.secondaryLinks?.some((link) => link.href === '/models/seedance-2-0'),
      `${locale} Mini content should cross-link to Seedance 2.0`
    );
    assert.ok(
      content.hero?.secondaryLinks?.some((link) => link.href === '/models/seedance-2-0-fast'),
      `${locale} Mini content should cross-link to Seedance 2.0 Fast`
    );
    assert.match(customerText, requiredPatterns[locale]);
    assert.match(customerText, /480p/i);
    assert.match(customerText, /720p/i);
    assert.match(customerText, /4-15|4 à 15|4 a 15/i);
    assert.match(customerText, /24fps|24 fps/i);
    assert.match(customerText, /Dreamina Seedance/i);
    assert.match(customerText, /ByteDance/i);
    assert.doesNotMatch(customerText, /BytePlus|ModelArk/i);
    assert.match(customerText, /dreamina-seedance-2-0-mini-260615/i);
    assert.match(customerText, /native audio|audio natif|audio nativo|lip-sync|lipsync/i);
    assert.deepEqual(
      prompting.tabs.map((tab) => tab.id),
      ['quick', 'structured', 'pro', 'storyboard']
    );
    assert.match(prompting.demo?.prompt ?? '', /crosswalk|passage piéton|cruce urbano/i);
    assert.doesNotMatch(
      rawContent,
      /coming soon|BytePlus API|API access|API pending|Bientôt|accès API|Próximamente|acceso API|before launch|after launch|après lancement|tras el lanzamiento/i
    );
    assert.doesNotMatch(
      customerText,
      /replaces Seedance 2\.0|replace Seedance 2\.0|remplace Seedance 2\.0|reemplaza Seedance 2\.0/i
    );
    assert.doesNotMatch(
      miniSpecsText,
      /1080p|flagship/i
    );
  }
});

test('existing Seedance content links to Mini only as a lower-cost batch value alternative', () => {
  const requiredMiniPositioning = {
    en: /lower-cost|batch|value/i,
    fr: /coût réduit|batch|valeur|lots?/i,
    es: /menor costo|batch|valor|lotes?/i,
  } as const;
  const requiredSeedancePositioning = {
    en: /final|polished|high-ceiling|production/i,
    fr: /final|polie|plafond|production/i,
    es: /final|pulida|mayor techo|producción/i,
  } as const;
  const requiredFastPositioning = {
    en: /faster draft|speed|draft/i,
    fr: /brouillon plus rapide|vitesse|brouillon/i,
    es: /borrador más rápido|velocidad|borrador/i,
  } as const;

  for (const locale of LOCALES) {
    const seedance = readModelContentJson(locale, 'seedance-2-0');
    const fast = readModelContentJson(locale, 'seedance-2-0-fast');
    const seedanceRaw = JSON.stringify(seedance);
    const fastRaw = JSON.stringify(fast);
    const seedanceText = collectCustomerFacingStrings(seedance, LOCALIZED_CONTENT_SKIP_KEYS).join(' ');
    const fastText = collectCustomerFacingStrings(fast, LOCALIZED_CONTENT_SKIP_KEYS).join(' ');
    const seedanceMiniStrings = collectCustomerFacingStrings(seedance, LOCALIZED_CONTENT_SKIP_KEYS).filter((value) =>
      /Mini/i.test(value)
    );
    const fastMiniStrings = collectCustomerFacingStrings(fast, LOCALIZED_CONTENT_SKIP_KEYS).filter((value) =>
      /Mini/i.test(value)
    );

    assert.equal(seedance.marketingName, 'Seedance 2.0');
    assert.equal(fast.marketingName, 'Seedance 2.0 Fast');
    assert.match(seedanceText, /Dreamina Seedance 2\.0/i);
    assert.match(fastText, /Dreamina Seedance 2\.0 Fast/i);
    assert.doesNotMatch(seedanceRaw, /\/models\/dreamina-seedance-2-0"/);
    assert.doesNotMatch(fastRaw, /\/models\/dreamina-seedance-2-0-fast"/);
    assert.match(seedanceRaw, /"href":"\/models\/dreamina-seedance-2-0-mini"/);
    assert.match(fastRaw, /"href":"\/models\/dreamina-seedance-2-0-mini"/);
    assert.ok(
      seedanceMiniStrings.some((value) => requiredMiniPositioning[locale].test(value)),
      `${locale} Seedance 2.0 Mini cross-link copy should position Mini as lower-cost/batch/value`
    );
    assert.ok(
      fastMiniStrings.some((value) => requiredMiniPositioning[locale].test(value)),
      `${locale} Seedance 2.0 Fast Mini cross-link copy should position Mini as lower-cost/batch/value`
    );
    assert.match(seedanceText, requiredSeedancePositioning[locale]);
    assert.match(fastText, requiredFastPositioning[locale]);
    for (const value of seedanceMiniStrings) {
      assert.doesNotMatch(
        value,
        /Mini.*(?:flagship|production)/i,
        `${locale} Seedance 2.0 should not frame Mini as production-tier in "${value}"`
      );
    }
    for (const value of fastMiniStrings) {
      assert.doesNotMatch(
        value,
        /Mini.*(?:faster draft|brouillon plus rapide|borrador más rápido|speed-first|vitesse|velocidad)/i,
        `${locale} Seedance 2.0 Fast should not frame Mini as the faster draft route in "${value}"`
      );
    }
  }
});

test('model schema payloads omit Product when no truthful offer is available', () => {
  for (const slug of MIGRATED_TEMPLATE_SLUGS) {
    const engine = getEngine(slug);
    const decision = buildModelDecisionDataFromContent({ engine, locale: 'en' });
    assert.ok(decision, `${slug}/en decision data should exist`);

    const schemas = buildModelSchemaPayloads({
      canonical: `https://maxvideoai.com/models/${slug}`,
      description: decision.meta.description,
      engine,
      heroPosterAbsolute: `https://maxvideoai.com/hero/${slug}.jpg`,
      heroTitle: decision.hero.title,
      inLanguage: 'en-US',
      localizedCanonical: `https://maxvideoai.com/models/${slug}`,
      localizedHomeUrl: 'https://maxvideoai.com/',
      localizedModelsUrl: 'https://maxvideoai.com/models',
      pageTitle: decision.meta.title,
      resolvedBreadcrumb: {
        home: 'Home',
        models: 'Models',
      },
    }) as Array<Record<string, unknown>>;

    const product = schemas.find((schema) => schema['@type'] === 'Product');

    assert.equal(product, undefined, `${slug} should not emit an ineligible Product schema`);
  }
});

test('new Luma model product schemas emit priced offers without synthetic ratings', () => {
  const expectedOfferPrices = [
    ['luma-ray-3-2', '0.65'],
    ['luma-uni-1', '0.06'],
    ['luma-uni-1-max', '0.14'],
  ] as const;

  for (const [slug, expectedPrice] of expectedOfferPrices) {
    const engine = getEngine(slug);
    const decision = buildModelDecisionDataFromContent({ engine, locale: 'fr' });
    assert.ok(decision, `${slug}/fr decision data should exist`);

    const schemas = buildModelSchemaPayloads({
      canonical: `https://maxvideoai.com/fr/modeles/${slug}`,
      description: decision.meta.description,
      engine,
      heroPosterAbsolute: `https://maxvideoai.com/hero/${slug}.jpg`,
      heroTitle: decision.hero.title,
      inLanguage: 'fr-FR',
      localizedCanonical: `https://maxvideoai.com/fr/modeles/${slug}`,
      localizedHomeUrl: 'https://maxvideoai.com/fr',
      localizedModelsUrl: 'https://maxvideoai.com/fr/modeles',
      pageTitle: decision.meta.title,
      pricingEngine: engine.engine,
      resolvedBreadcrumb: {
        home: 'Accueil',
        models: 'Modèles',
      },
    }) as Array<Record<string, unknown>>;

    const product = schemas.find((schema) => schema['@type'] === 'Product') as
      | (Record<string, unknown> & { offers?: Record<string, unknown> })
      | undefined;

    assert.ok(product, `${slug} should emit Product schema`);
    assert.ok(product.offers, `${slug} Product schema should emit an offer when pricing is available`);
    assert.equal(product.offers?.['@type'], 'Offer');
    assert.equal(product.offers?.priceCurrency, 'USD');
    assert.equal(product.offers?.price, expectedPrice);
    assert.ok(product.offers?.shippingDetails, `${slug} Product offer should include digital shipping details`);
    const returnPolicy = product.offers?.hasMerchantReturnPolicy as Record<string, unknown> | undefined;
    assert.ok(returnPolicy, `${slug} Product offer should include a return policy`);
    assert.equal(returnPolicy.returnPolicyCategory, 'https://schema.org/MerchantReturnNotPermitted');
    assert.ok(Array.isArray(returnPolicy.applicableCountry), `${slug} Product return policy should include applicableCountry`);
    assert.ok((returnPolicy.applicableCountry as string[]).includes('US'), `${slug} Product return policy should apply to US`);
    assert.ok(!('returnPolicyCountry' in returnPolicy), `${slug} digital Product return policy must not invent physical return destinations`);
    assert.ok(!('review' in product), `${slug} should not invent reviews`);
    assert.ok(!('aggregateRating' in product), `${slug} should not invent aggregate ratings`);
  }
});

test('executable legacy model schemas reuse authored prices without republishing them in the estimator', () => {
  const expectedOfferPrices = [
    ['luma-ray-2', '0.65'],
    ['luma-ray-2-flash', '0.26'],
  ] as const;

  for (const [slug, expectedPrice] of expectedOfferPrices) {
    const engine = getEngine(slug);
    const decision = buildModelDecisionDataFromContent({ engine, locale: 'en' });
    assert.ok(decision, `${slug}/en decision data should exist`);
    assert.equal(engine.surfaces.pricing.includeInEstimator, false, `${slug} should stay out of the estimator`);

    const schemas = buildModelSchemaPayloads({
      canonical: `https://maxvideoai.com/models/${slug}`,
      description: decision.meta.description,
      engine,
      heroPosterAbsolute: `https://maxvideoai.com/hero/${slug}.jpg`,
      heroTitle: decision.hero.title,
      inLanguage: 'en-US',
      localizedCanonical: `https://maxvideoai.com/models/${slug}`,
      localizedHomeUrl: 'https://maxvideoai.com/',
      localizedModelsUrl: 'https://maxvideoai.com/models',
      pageTitle: decision.meta.title,
      pricingEngine: engine.engine,
      resolvedBreadcrumb: {
        home: 'Home',
        models: 'Models',
      },
    }) as Array<Record<string, unknown>>;

    const product = schemas.find((schema) => schema['@type'] === 'Product') as
      | (Record<string, unknown> & { offers?: Record<string, unknown> })
      | undefined;

    assert.ok(product, `${slug} should emit Product schema from its authored price`);
    assert.equal(product.offers?.price, expectedPrice);
    assert.equal(product.offers?.priceCurrency, 'USD');
  }
});
