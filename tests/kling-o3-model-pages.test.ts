import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import type { ExampleGalleryVideo } from '../frontend/components/examples/examples-gallery-types.ts';
import { listFalEngines } from '../frontend/src/config/falEngines.ts';
import { MARKETING_MODEL_SLUGS, MARKETING_NAV_COMPARE, MARKETING_NAV_DROPDOWNS } from '../frontend/config/navigation.ts';
import { getPublishedComparisonSlugs } from '../frontend/lib/compare-hub/data.ts';
import {
  getExampleFamilyCurrentModelSlugs,
  getExampleFamilyDescriptor,
  getExampleFamilyModelSlugs,
  getExampleFamilyPrimaryModelSlug,
} from '../frontend/lib/model-families.ts';
import { buildModelDecisionDataFromContent } from './helpers/model-decision-content.ts';
import { PREFERRED_MEDIA } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-static-media.ts';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content.ts';
import { getModelPageTemplateConfig } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-template-registry.ts';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content.ts';
import { getModelExamplesUiCopy } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-ui-copy.ts';
import { buildModelExamplePreviewAlts, resolveModelExamplesRuntimePolicy } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-runtime-policy.ts';
import { buildModelExamplesViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-view-model.ts';

const ROOT = process.cwd();
const LOCALES = ['en', 'fr', 'es'] as const;
const KLING_O3_V2V_SLUGS = ['kling-o3-standard', 'kling-o3-pro'] as const;
const KLING_O3_MODEL_SLUGS = ['kling-o3-standard', 'kling-o3-pro', 'kling-o3-4k'] as const;
const KLING_O3_RENDER_PAIRS = {
  'kling-o3-standard': {
    hero: 'job_8836b967-bd47-49ed-8165-980611093802',
    demo: 'job_b19833a3-0c69-4738-b825-87964d165da5',
  },
  'kling-o3-pro': {
    hero: 'job_4975d7d3-7b53-480e-8d48-b88c4ce6902c',
    demo: 'job_683201ab-b96a-4f54-9bb4-2907f9d0dc27',
  },
  'kling-o3-4k': {
    hero: 'job_8af463de-b0e7-4b67-b791-b9687ca90a63',
    demo: 'job_80b9d956-88c7-467b-97e3-a7bb71aa9294',
  },
} as const;

function getEngine(slug: string) {
  const engine = listFalEngines().find((candidate) => candidate.id === slug || candidate.modelSlug === slug);
  assert.ok(engine, `Missing engine ${slug}`);
  return engine;
}

function readModelContent(locale: (typeof LOCALES)[number], slug: string) {
  const raw = readFileSync(join(ROOT, 'content', 'models', locale, `${slug}.json`), 'utf8');
  const document = JSON.parse(raw) as { examples?: unknown; prompting?: unknown };
  return {
    raw,
    text: JSON.stringify(document),
    examples: document.examples,
    prompting: parseModelPromptingContent(
      document.prompting,
      slug,
      locale,
      `content/models/${locale}/${slug}.json#prompting`,
    ),
  };
}

function hasInputField(engine: ReturnType<typeof getEngine>, fieldId: string) {
  const schema = engine.engine.inputSchema;
  return [...(schema?.required ?? []), ...(schema?.optional ?? [])].find((field) => field.id === fieldId);
}

test('Kling 3.0 Omni model prompt lab uses route-specific O3 prompt structures', () => {
  const expectedDemoSubjects = {
    'kling-o3-standard': /giant origami whale/i,
    'kling-o3-pro': /tiny lighthouse keeper/i,
    'kling-o3-4k': /handmade mechanical moon/i,
  } as const;

  for (const slug of KLING_O3_MODEL_SLUGS) {
    for (const locale of LOCALES) {
      const { prompting } = readModelContent(locale, slug);
      assert.deepEqual(prompting.tabs.map((tab) => tab.id), ['quick', 'structured', 'pro', 'storyboard']);
      assert.ok(prompting.globalPrinciples.length >= 4, `${slug}/${locale} should expose O3 principles`);
      assert.ok(prompting.engineWhy.length >= 4, `${slug}/${locale} should expose O3 engine notes`);
      assert.ok(prompting.demo, `${slug}/${locale} should expose an O3 demo`);
      assert.match(prompting.demo.prompt, expectedDemoSubjects[slug]);
      assert.equal(prompting.demo.presentationOverrides.audioChipMode, 'media');
      assert.ok(prompting.demo.presentationOverrides.modeLabel.trim().length > 0);
      assert.ok(prompting.demo.presentationOverrides.altContext.trim().length > 0);

      const tabCopy = prompting.tabs.map((tab) => tab.copy).join('\n');
      assert.match(tabCopy, /@Image1/);
      if (slug === 'kling-o3-4k') {
        assert.match(tabCopy, /4K/);
        assert.match(tabCopy, /omit @Video1|omettez @Video1|omite @Video1/);
      } else {
        assert.match(tabCopy, /@Video1/);
        assert.match(tabCopy, /keep_audio/);
      }
    }
  }
});

test('Kling 3.0 Omni model pages pin the rendered Camp Graph media pairs', () => {
  for (const slug of KLING_O3_MODEL_SLUGS) {
    assert.deepEqual(PREFERRED_MEDIA[slug], KLING_O3_RENDER_PAIRS[slug]);
  }

});

test('Kling O3 Pro Examples preserve the exact gallery section and current Camp Graph links', () => {
  const slug = 'kling-o3-pro';
  const pair = KLING_O3_RENDER_PAIRS[slug];
  const galleryVideos: ExampleGalleryVideo[] = [pair.hero, pair.demo].map((id, index) => ({
    id,
    href: `/video/${id}`,
    engineLabel: 'Kling 3.0 Omni Pro',
    engineIconId: 'kling',
    priceLabel: null,
    prompt: index === 0
      ? 'A cinematic storyboard reference sequence with native audio.'
      : 'A source video action edit guided by reference images.',
    aspectRatio: index === 0 ? '16:9' : '9:16',
    durationSec: 10,
    hasAudio: true,
    optimizedPosterUrl: `/kling-o3-pro-${index + 1}.webp`,
    recreateHref: `/app?engine=${slug}&recreate=${id}`,
  }));
  const content = parseModelExamplesContent(readModelContent('en', slug).examples, slug, 'en');
  const ui = getModelExamplesUiCopy('en');
  const policy = resolveModelExamplesRuntimePolicy({ modelSlug: slug, engineId: slug });
  const viewModel = buildModelExamplesViewModel({
    content,
    ui,
    locale: 'en',
    anchorId: 'text-to-video',
    modelName: 'Kling 3.0 Omni Pro',
    mode: 'video',
    audioMode: policy.audioMode,
    decisionAltMode: policy.decisionAltMode,
    galleryVideos,
    galleryPreviewAlts: buildModelExamplePreviewAlts({
      galleryVideos,
      locale: 'en',
      modelName: 'Kling 3.0 Omni Pro',
      mode: policy.previewAltMode,
      numberedExampleLabel: ui.numberedExampleLabel,
    }),
    fallbackPosters: new Map(),
    examplesLinkHref: { pathname: '/examples/[model]', params: { model: slug } },
    imageWorkspaceHref: `/app/image?engine=${slug}`,
  });

  assert.deepEqual(viewModel.section, {
    title: 'Kling 3.0 Omni Pro storyboard and V2V demos',
    intro: 'Review Pro examples for reference images, storyboard inputs, source-video V2V, and native audio. Use these clips to compare O3 reference guidance against Kling 3 start-frame workflows before choosing a production route.',
    defaultCtaLabel: 'Browse Kling reference examples ->',
    recreateLabel: null,
  });
  assert.deepEqual(viewModel.decision.items.map(({ id }) => id), [pair.hero, pair.demo]);
  assert.deepEqual(
    viewModel.decision.items.map(({ href }) => href),
    [`/video/${pair.hero}`, `/video/${pair.demo}`],
  );
  assert.ok(viewModel.decision.items.every(({ recreateLabel }) => recreateLabel === null));
  assert.ok(viewModel.defaultPresentation.items.every(({ recreateLabel }) => recreateLabel === null));
});

test('Kling 3.0 Omni model pages use the current decision-page template', () => {
  for (const slug of KLING_O3_MODEL_SLUGS) {
    const engine = getEngine(slug);
    const template = getModelPageTemplateConfig(slug);

    assert.ok(template, `${slug} should be registered in the model-page template registry`);
    assert.equal(template.slug, slug);

    for (const locale of LOCALES) {
      const decisionData = buildModelDecisionDataFromContent({ engine, locale });
      assert.ok(decisionData, `${slug}/${locale} should have localized decision-page copy`);
      assert.match(decisionData.hero.title, /Kling 3\.0 Omni/i);
      assert.ok(decisionData.pricing.scenarios.length >= 3, `${slug}/${locale} should expose modern pricing cards`);
      assert.ok(decisionData.decisionCards.length >= 3, `${slug}/${locale} should expose decision cards`);
    }
  }
});

test('Kling 3.0 Omni Standard and Pro model pages expose source-video V2V distinctly from references', () => {
  for (const slug of KLING_O3_V2V_SLUGS) {
    const engine = getEngine(slug);

    assert.ok(engine.modes.some((mode) => mode.mode === 'v2v'), `${slug} should expose v2v in the catalog`);
    assert.equal(engine.type, 'textImageReferenceVideoEdit');
    assert.ok(hasInputField(engine, 'video_url'), `${slug} should expose source video input`);
    assert.ok(hasInputField(engine, 'keep_audio'), `${slug} should expose keep_audio for v2v`);

    for (const locale of LOCALES) {
      const { text } = readModelContent(locale, slug);
      assert.match(text, /video-to-video|V2V/i, `${slug}/${locale} should mention the V2V workflow`);
      assert.match(text, /source video|source-video|vid[eé]o source|video fuente/i, `${slug}/${locale} should mention source video input`);
      assert.match(text, /@Video1/i, `${slug}/${locale} should tell users how to reference the source clip`);
      assert.match(text, /keep_audio|Keep source audio|conserver l.audio|mantener el audio/i, `${slug}/${locale} should mention keep-audio behavior`);
      assert.match(text, /@Image1/i, `${slug}/${locale} should keep the reference-image workflow visible`);
      assert.match(text, /Kling 3(?:\.0)? (?:Pro|Standard)|start[- ]frame/i, `${slug}/${locale} should contrast against Kling V3 start-frame routes`);
    }
  }
});

test('Kling 3.0 Omni 4K publishes fal Reference and Edit alongside native image workflows', () => {
  const engine = getEngine('kling-o3-4k');

  assert.deepEqual(
    engine.modes.map((mode) => mode.mode),
    ['t2v', 'i2v', 'ref2v', 'v2v']
  );
  assert.equal(engine.type, 'textImageReferenceVideoEdit');
  assert.ok(hasInputField(engine, 'video_url'));
  assert.equal(engine.modes.some(mode => mode.mode === 'extend'), false);
  assert.ok(hasInputField(engine, 'keep_audio'));
  assert.match(engine.seo.title, /video-to-video|V2V/i);
  assert.match(engine.seo.description, /video-to-video|V2V/i);

  for (const locale of LOCALES) {
    const { text } = readModelContent(locale, 'kling-o3-4k');
    assert.match(text, /4K/i, `kling-o3-4k/${locale} should keep native 4K positioning`);
    assert.match(text, /@Image1/i, `kling-o3-4k/${locale} should expose reference image anchors`);
    assert.match(text, /Reference/);
    assert.match(text, /Edit/);
    assert.match(text, /3–15/);
    assert.match(text, /720.*3840/);
    assert.match(text, /fal/);
    assert.doesNotMatch(text, /No V2V|Pas de V2V|Sin V2V|does not support source-video|ne supporte pas le source-video|No soporta source-video/i);
  }
});

test('Kling V3 model pages keep start-frame positioning instead of cannibalizing O3 V2V', () => {
  for (const slug of ['kling-3-standard', 'kling-3-pro', 'kling-3-4k']) {
    const engine = getEngine(slug);

    assert.ok(!engine.modes.some((mode) => mode.mode === 'ref2v' || mode.mode === 'v2v'), `${slug} should not expose O3 reference modes`);
    assert.equal(hasInputField(engine, 'video_url'), undefined);
    assert.equal(hasInputField(engine, 'keep_audio'), undefined);

    for (const locale of LOCALES) {
      const { text } = readModelContent(locale, slug);
      assert.match(text, /start[- ]frame|image-to-video|image.vid[eé]o|imagen a video/i, `${slug}/${locale} should own start-frame intent`);
      assert.doesNotMatch(text, /@Video1|keep_audio|source-video V2V|video-to-video source/i, `${slug}/${locale} should not claim O3 source-video V2V`);
    }
  }
});

test('Kling marketing family includes ready V4 while keeping current Turbo and the O3 family canonical', () => {
  const descriptor = getExampleFamilyDescriptor('kling-o3-pro');
  assert.ok(descriptor);
  assert.equal(descriptor.id, 'kling');
  assert.equal(descriptor.navLabel, 'Kling 3.0 Omni');
  assert.equal(descriptor.defaultModelSlug, 'kling-o3-pro');
  assert.equal(getExampleFamilyPrimaryModelSlug('kling'), 'kling-o3-pro');

  assert.deepEqual(getExampleFamilyCurrentModelSlugs('kling'), [
    'kling-v4-5-preview',
    'kling-v4',
    'kling-v4-flash',
    'kling-3-turbo-pro',
    'kling-3-turbo-standard',
    'kling-o3-pro',
    'kling-o3-standard',
    'kling-o3-4k',
    'kling-3-pro',
    'kling-3-standard',
    'kling-3-4k',
  ]);
  assert.deepEqual(getExampleFamilyModelSlugs('kling').slice(0, 11), [
    'kling-v4-5-preview',
    'kling-v4',
    'kling-v4-flash',
    'kling-3-turbo-pro',
    'kling-3-turbo-standard',
    'kling-o3-pro',
    'kling-o3-standard',
    'kling-o3-4k',
    'kling-3-pro',
    'kling-3-standard',
    'kling-3-4k',
  ]);

  const moreModels = MARKETING_NAV_DROPDOWNS.models?.sections?.find((section) => section.key === 'moreModels');
  assert.ok(moreModels?.items.some((item) => item.key === 'kling-3-turbo-pro'));
  assert.ok(MARKETING_MODEL_SLUGS.includes('kling-3-pro'));
  assert.ok(MARKETING_NAV_COMPARE.some((item) => item.key === 'kling-v4-vs-seedance-2-5'));
  assert.ok(getPublishedComparisonSlugs().includes('kling-3-pro-vs-seedance-2-5'));
});
