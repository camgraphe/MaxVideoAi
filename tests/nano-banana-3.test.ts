import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import type { ManualTariffCell } from '@maxvideoai/pricing';
import sharp from '../frontend/node_modules/sharp';

import tariffDocument from '../frontend/config/customer-tariffs.json';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { GoogleVertexImageClient } from '../frontend/src/server/images/google-vertex-image-client';
import { buildGoogleVertexImagePayload } from '../frontend/src/server/images/google-vertex-image-payload';
import { resolveImageGenerationRequestContext } from '../frontend/src/server/images/image-generation-request-context';
import { getImageEditorialPreset } from '../frontend/lib/image/editorial-presets';
import { listNanoBanana3EditorialImages } from '../frontend/lib/nano-banana-3-editorial-images';
import { getNanoBanana3EditorialReference, matchesNanoBanana3EditorialReference } from '../frontend/src/server/images/nano-banana-3-reference';
import { buildModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-data';
import { modelSocialImage } from '../frontend/lib/seo/social-preview-images';
import { parseModelDecisionContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { listModelEditorialImages } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-editorial-images';
import { buildCinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';

const engineId = 'nano-banana-3';
const modelId = 'gemini-nano-banana-3';

test('registers Nano Banana 3 as its own Vertex engine for generation and editing', () => {
  const entry = getFalEngineById(engineId);
  assert.ok(entry);
  assert.deepEqual(entry.engine.providerMeta, { provider: 'google_vertex_image', modelSlug: modelId });
  assert.deepEqual(entry.modes.map(({ mode }) => mode), ['t2i', 'i2i']);
  assert.notEqual(entry.defaultFalModelId, getFalEngineById('nano-banana-2-1')?.defaultFalModelId);
  assert.throws(() => resolveImageGenerationRequestContext({
    engineId, mode: 't2i', prompt: 'A blue ceramic bowl', numImages: 2,
  }), /one image/i);
});

test('encodes an edit with ordered references and native PNG transparency', () => {
  const payload = buildGoogleVertexImagePayload({
    modelId, prompt: 'Isolate the object.', imageSize: '2k', aspectRatio: '4:5',
    thinkingLevel: 'minimal', background: 'transparent',
    referenceImages: [
      { mimeType: 'image/jpeg', data: 'Zmlyc3Q=' },
      { mimeType: 'image/png', data: 'c2Vjb25k' },
    ],
  });
  assert.deepEqual(payload.generationConfig, {
    responseModalities: ['TEXT', 'IMAGE'],
    candidateCount: 1,
    maxOutputTokens: 65536,
    thinkingConfig: { thinkingLevel: 'MINIMAL', includeThoughts: false },
    imageConfig: {
      aspectRatio: '4:5', imageSize: '2K', background: 'TRANSPARENT',
      imageOutputOptions: { mimeType: 'image/png' },
    },
  });
  assert.deepEqual(payload.contents[0]?.parts.map(part => part.inlineData?.data), [undefined, 'Zmlyc3Q=', 'c2Vjb25k']);
});

test('a raw output format or size cannot override the advertised raster scenario', () => {
  const request = { engineId, mode: 't2i' as const, prompt: 'A blue ceramic bowl' };
  assert.throws(() => resolveImageGenerationRequestContext({
    ...request, background: 'transparent', outputFormat: 'jpeg',
  }), /PNG/i);
  assert.throws(() => resolveImageGenerationRequestContext({
    ...request, resolution: '4k', imageSize: '1K',
  } as typeof request), /imageSize/i);
});

test('uses the global Vertex endpoint and does not retry an uncertain accepted POST', async () => {
  const calls: string[] = [];
  const client = new GoogleVertexImageClient({
    projectId: 'test-project',
    location: 'europe-west4',
    apiBaseUrl: 'https://vertex.invalid',
    serviceAccount: { client_email: 'test@example.invalid', private_key: 'unused' },
    getAccessTokenFn: async () => 'test',
    retryDelayMs: 0,
    fetchFn: async url => {
      calls.push(String(url));
      return new Response('upstream disconnected', { status: 503 });
    },
  });
  await assert.rejects(client.generateContent(modelId, buildGoogleVertexImagePayload({
    modelId, prompt: 'One product image.',
  })), { submissionState: 'uncertain' });
  assert.deepEqual(calls, [
    'https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/google/models/gemini-nano-banana-3:generateContent',
  ]);
});

test('cinematic proofs and templates retain the exact prompts and ordered source originals', async () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const content = JSON.parse(await readFile(`content/models/${locale}/${engineId}.json`, 'utf8'));
    parseModelDecisionContent(content.decision, engineId, locale);
    const decision = buildModelDecisionData({ engine: getFalEngineById(engineId)!, locale, decisionContent: content.decision });
    assert.equal(decision?.pricing.providerSource?.href, 'https://cloud.google.com/model-garden/pricing#nano-banana');
    assert.equal(modelSocialImage(engineId, locale), '/og/2026-11-27/models/nano-banana-3.jpg');
    const examples = parseModelExamplesContent(content.examples, engineId, locale);
    const cinematic = buildCinematicPresentation(parseModelCinematicContent(content.cinematic, engineId),
      examples, listModelEditorialImages(engineId, locale, examples.editorialImages), locale);
    assert.equal(cinematic?.hero?.id, 'le-geste-a-distance');
    assert.equal(cinematic?.content.mobileCopyFirst, true);
    assert.equal(cinematic?.imageBriefs, undefined);
    assert.ok(cinematic);
    const galleryItems = cinematic.imageGallery?.items ?? [];
    assert.deepEqual(galleryItems.map(item => item.image.id),
      ['portrait-de-presse', 'menu-betterave', 'couverture-lune', 'danse-verticale']);
    for (const item of galleryItems) {
      assert.equal(item.href, `/app/image?engine=${engineId}&example=${item.image.id}&lang=${locale}`);
    }
    const panels = cinematic.examples.panels;
    assert.deepEqual(panels.map(panel => panel.id), ['png', 'affiche', 'composition', 'texte']);
    assert.equal(panels[2].layout, 'references');
    assert.deepEqual(panels[2].assetIds, ['pli-packshot', 'pli-decor', 'pli-en-situation']);
    assert.deepEqual(panels[3].assetIds, ['ligne-de-crete']);
    const visualIds = [cinematic.hero!.id, ...galleryItems.map(item => item.image.id),
      ...panels.flatMap(panel => panel.assetIds)];
    const originalHashes = visualIds.map(id => cinematic.assets.find(asset => asset.id === id)!.original.sha256);
    assert.equal(new Set(originalHashes).size, originalHashes.length);
    assert.ok(!cinematic.assets.some(asset => asset.id === 'atlas-des-ombres'));

    const repeatedGallery = structuredClone(content.examples);
    repeatedGallery.cinematic.imageGallery.items[0].recipeId = 'ligne-de-crete';
    const build = (rawExamples: unknown) => buildCinematicPresentation(parseModelCinematicContent(content.cinematic, engineId),
      parseModelExamplesContent(rawExamples, engineId, locale), cinematic.assets, locale);
    assert.throws(() => build(repeatedGallery), /one placement/);
    const swappedReferences = structuredClone(content.examples);
    const [product, decor, final] = swappedReferences.cinematic.panels[2].assetIds;
    swappedReferences.cinematic.panels[2].assetIds = [decor, product, final];
    assert.throws(() => build(swappedReferences), /ordered reference/);
    assert.equal(cinematic?.examples.panels[0]?.layout, 'cutout');
    assert.ok(cinematic?.examples.panels[0]?.downloadLabel);
    assert.equal(cinematic.examples.panels[0]?.source?.href,
      'https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images');
    assert.equal(cinematic?.content.providerCapabilities?.items.length, 4);
    assert.equal(content.faqs.length, 6);
  }
  const images = listNanoBanana3EditorialImages(engineId);
  const hero = images.find(image => image.id === 'le-geste-a-distance')!;
  const preset = getImageEditorialPreset(engineId, hero.id);
  assert.ok(preset);
  assert.equal(preset.snapshot.prompt, hero.prompt);
  assert.deepEqual(preset.snapshot.core, hero.settings);
  assert.deepEqual(preset.snapshot.refs.imageUrls, []);
  assert.equal(getNanoBanana3EditorialReference(`https://maxvideoai.com${hero.original.url}`), undefined);
  assert.equal(matchesNanoBanana3EditorialReference(Buffer.from('different source'), hero.original), false);
  const composition = getImageEditorialPreset(engineId, 'pli-en-situation');
  assert.ok(composition);
  assert.equal(composition.quoteInput.referenceImageCount, 2);
  const sources = ['pli-packshot', 'pli-decor'].map(id => images.find(image => image.id === id)!.original);
  assert.deepEqual(composition.snapshot.refs.imageUrls, sources.map(source => `https://maxvideoai.com${source.url}`));
  for (const source of sources) {
    assert.deepEqual(getNanoBanana3EditorialReference(`https://maxvideoai.com${source.url}`), source);
    assert.equal(getNanoBanana3EditorialReference(`https://untrusted.invalid${source.url}`), undefined);
    assert.equal(getNanoBanana3EditorialReference(`https://maxvideoai.com${source.url}?variant=other`), undefined);
  }
  for (const image of images) {
    assert.equal(createHash('sha256').update(image.prompt).digest('hex'), image.provenance.promptSha256);
    for (const file of [image.original, image.display]) {
      const bytes = await readFile(join('frontend/public', file.url));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
      const raster = sharp(bytes);
      const { width, height, hasAlpha } = await raster.metadata();
      assert.deepEqual([width, height], [file.width, file.height]);
      if (image.alphaVerified) {
        assert.equal(hasAlpha, true);
        const alpha = (await raster.stats()).channels[3]!;
        assert.deepEqual([alpha.min, alpha.max], [0, 255]);
      }
    }
  }
});

test('uses dedicated exact size prices with no billing fallback', async () => {
  const engine = getFalEngineById(engineId)?.engine;
  assert.ok(engine);
  const pricingPolicy = { loadOverrides: async () => ({ status: 'loaded' as const, rules: [] }) };
  const versionedCells = tariffDocument.cells as ManualTariffCell[];
  const loadCustomerTariffState = async () => ({
    status: 'loaded' as const, active: true, revision: 1, versionedCells, databaseCells: [],
  });
  for (const [resolution, price] of [['1k', 6], ['2k', 9], ['4k', 19]] as const) {
    for (const mode of ['t2i', 'i2i'] as const) {
      const request = { modelId: engineId, durationSec: 1, mode, resolution, referenceImageCount: mode === 'i2i' ? 14 : 0 };
      const scenario = resolvePublicModelScenario(request);
      assert.ok(scenario);
      const quote = await computeCanonicalBillingSnapshot({ ...scenario.context, engine }, { pricingPolicy, loadCustomerTariffState });
      assert.equal(quote.totalCents, price);
      assert.match(String(quote.meta?.customerTariffCellId), /^nano3-/);
      assert.equal(quote.meta?.providerCostIncomplete, true);
    }
  }
  await assert.rejects(computeCanonicalBillingSnapshot({
    engine, durationSec: 1, mode: 't2i', resolution: '1k',
  }, {
    pricingPolicy,
    loadCustomerTariffState: async () => ({
      ...await loadCustomerTariffState(),
      versionedCells: versionedCells.filter(cell => cell.selector.engineId !== engineId),
    }),
  }), /No active manual tariff.*nano-banana-3/i);
  await assert.rejects(computeCanonicalBillingSnapshot({
    engine, durationSec: 1, mode: 't2i', resolution: '1k',
  }, {
    pricingPolicy,
    loadCustomerTariffState: async () => ({ ...await loadCustomerTariffState(), active: false }),
  }), /active.*Nano Banana 3/i);
});
