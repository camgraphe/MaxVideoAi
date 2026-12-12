import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MAGI_2_ID, MAGI_2_MODES, MAGI_2_RESOLUTION } from '../frontend/lib/magi-2';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { loadCustomerTariffQuoteState } from '../frontend/server/pricing/customer-tariff-store';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { magi2CustomerTariffs } from '../frontend/config/magi-2-customer-tariffs';
import { customerEngineCatalogEntry } from '../frontend/src/lib/customer-engine-catalog';
import { quotePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import type { QueryExecutor } from '../frontend/src/lib/db';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding';
import { buildSandAiPayload, getSandAiAdapter, SandAiError } from '../frontend/src/server/video-providers/sand-ai';
import { resolveVideoProviderRoutingPlan } from '../frontend/src/server/video-providers/router';
import type { ProviderSubmitInput } from '../frontend/src/server/video-providers/types';
import { parseModelDecisionContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';
import { buildCinematicPresentation, type CinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { buildModelPromptingViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-view-model';
import { buildCinematicCapabilities } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-capabilities';
import { getCinematicIllustration } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-illustrations';
import magiIllustration from '../frontend/config/model-cinematic-magi-illustration.json';

const base: ProviderSubmitInput = {
  publicJobId: 'offline-job', engineId: MAGI_2_ID, mode: 't2v', prompt: 'A rain-soaked shipyard at dusk.',
  durationSec: 30, aspectRatio: '21:9', audioEnabled: false,
};
const image = 'https://test.example/start.webp?sig=signed';
const end = 'https://test.example/end.webp';
const video = 'https://test.example/source.mp4';
const audio = 'https://test.example/bell.wav';
const leadingId = '9007199254740991';
const secondId = '9007199254740992';

test('MAGI-2 uses the reviewed customer prices for all 135 selectors, even with the historical preview flag', async (t) => {
  const keys = ['NODE_ENV', 'VERCEL_ENV', 'SAND_AI_PREVIEW_SMOKE_TARIFF'];
  const originalValues = keys.map((key) => process.env[key]);
  t.after(() => {
    keys.forEach((key, index) => {
      const value = originalValues[index];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });

  process.env.NODE_ENV = 'production';
  process.env.VERCEL_ENV = 'preview';
  process.env.SAND_AI_PREVIEW_SMOKE_TARIFF = '1';
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T12:00:00Z') });

  const executor: QueryExecutor = {
    async query<T>(sql: string): Promise<T[]> {
      assert.match(sql, /^SELECT /);
      return sql.includes('FROM app_customer_tariff_state') ? [{ revision: 1, active: true } as T] : [];
    },
  };
  const engine = getFalEngineById(MAGI_2_ID)!.engine;
  assert.equal(new Set(magi2CustomerTariffs.map(cell => cell.id)).size, 135);
  const publicEngine = customerEngineCatalogEntry(engine);
  assert.equal(publicEngine.provider, 'MAGI');
  assert.doesNotMatch(JSON.stringify(publicEngine), /sand[. _-]?ai|providerMeta|perSecondCents|vendorShare|marginPercent/i);
  const settings = { resolution: MAGI_2_RESOLUTION, aspectRatio: '16:9', engine };
  const quote = (mode: typeof MAGI_2_MODES[number], durationSec: number) => computeCanonicalBillingSnapshot({
    ...settings, mode, durationSec, audio: true, hasVideoInput: mode === 'v2v',
  }, {
    pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
    loadCustomerTariffQuoteState: selector => loadCustomerTariffQuoteState(selector, executor),
  });
  const expected = [52, 64, 77, 90, 103, 116, 128, 141, 154, 167, 180, 192, 205, 218, 231, 244, 256, 269, 282, 295, 308, 320, 333, 346, 359, 372, 384];
  for (const mode of MAGI_2_MODES) {
    for (const [index, cents] of expected.entries()) {
      const seconds = 4 + index;
      const snapshot = await quote(mode, seconds);
      assert.equal(snapshot.totalCents, cents, mode + ' ' + seconds);
      assert.equal(snapshot.vendorShareCents, seconds * 8);
    }
  }
  process.env.VERCEL_ENV = 'production';
  delete process.env.SAND_AI_PREVIEW_SMOKE_TARIFF;
  assert.equal((await quote('t2v', 12)).totalCents, 154);
  for (const [seconds, cents] of [[4, 52], [5, 64], [12, 154], [30, 384]]) {
    for (const audio of [true, false]) {
      const current = await quotePublicModelScenario({
        modelId: MAGI_2_ID, mode: 't2v', resolution: MAGI_2_RESOLUTION, aspectRatio: '16:9', durationSec: seconds, audio,
      }, scenario => computeCanonicalBillingSnapshot(scenario.context, {
        pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
        loadCustomerTariffQuoteState: selector => loadCustomerTariffQuoteState(selector, executor),
      }));
      assert.equal(current.status, 'exact');
      assert.equal(current.amountCents, cents);
    }
  }
  for (const durationSec of ['3', '4.5', '31']) {
    const state = await loadCustomerTariffQuoteState({ engineId: MAGI_2_ID, mode: 't2v',
      resolution: MAGI_2_RESOLUTION, durationSec }, executor);
    assert.ok(state.status === 'loaded' && state.active);
    assert.deepEqual(state.versionedCells, []);
  }
});

test('Sand AI accepts whole output seconds and keeps first and last frames separate from references', () => {
  const request = buildSandAiPayload({ ...base, mode: 'fl2v', imageUrl: image, endImageUrl: end, seed: 4294967295, prompt: '' });
  assert.equal(request.duration, 30);
  assert.equal(request.ratio, '21:9');
  assert.equal(request.resolution, '1080p');
  assert.equal(request.generate_audio, false);
  assert.equal(request.seed, 4294967295);
  assert.deepEqual(request.content, [
    { type: 'image_url', role: 'first_frame', image_url: { url: image } },
    { type: 'image_url', role: 'last_frame', image_url: { url: end } },
  ]);
  assert.throws(() => buildSandAiPayload({ ...base, mode: 'fl2v', imageUrl: image, endImageUrl: end, referenceAudioUrls: [audio] }), SandAiError);
  for (const durationSec of [3, 5.5, 31, -1]) assert.throws(() => buildSandAiPayload({ ...base, durationSec }), SandAiError);
  assert.throws(() => buildSandAiPayload({ ...base, resolution: '4k' }), SandAiError);
});

test('references have explicit roles and source-video edits require their source', () => {
  const request = buildSandAiPayload({ ...base, mode: 'v2v', referenceImageUrls: [image], referenceVideoUrls: [video], referenceAudioUrls: [audio] });
  assert.deepEqual(request.content.slice(1).map(item => item.type === 'text' ? null : item.role),
    ['reference_image', 'reference_video', 'reference_audio']);
  assert.throws(() => buildSandAiPayload({ ...base, mode: 'v2v', referenceImageUrls: [image] }), SandAiError);
  assert.throws(() => buildSandAiPayload({ ...base, mode: 'ref2v', referenceImageUrls: Array(11).fill(image) }), SandAiError);
  assert.throws(() => buildSandAiPayload({ ...base, mode: 'ref2v', referenceVideoUrls: ['http://test.example/video.mp4'] }), SandAiError);
});

test('a live routing plan requires both the Sand AI release switch and its credential, without fallback', () => {
  const request = { engineId: MAGI_2_ID, mode: 't2v', isAdmin: false };
  assert.equal(resolveVideoProviderRoutingPlan({ ...request, env: { SAND_AI_ENABLED: '0', SAND_API_KEY: 'test' } }).kind, 'sand_ai_unavailable');
  assert.equal(resolveVideoProviderRoutingPlan({ ...request, env: { SAND_AI_ENABLED: '1', SAND_API_KEY: '' } }).kind, 'sand_ai_unavailable');
  const env = { SAND_AI_ENABLED: '1', SAND_API_KEY: 'test' };
  assert.deepEqual(resolveVideoProviderRoutingPlan({ ...request, env }), { kind: 'sand_ai_primary', primaryProvider: 'sand_ai_direct' });
  assert.equal(resolveVideoProviderRoutingPlan({ ...request, mode: 'extend', env }).kind, 'sand_ai_unavailable');
});

test('a lost creation reply attempts exactly one POST, and a known ID remains usable as a string', async () => {
  let calls = 0;
  const adapter = getSandAiAdapter('fixture', async (url, init) => {
    calls += 1;
    assert.equal(new URL(String(url)).host, 'api.sand.ai');
    assert.equal(init?.method, 'POST');
    assert.equal(init?.redirect, 'error');
    throw new Error('simulated lost response');
  });
  await assert.rejects(() => adapter.submit(base), (error) => error instanceof SandAiError && error.uncertain);
  assert.equal(calls, 1);

  const withAcceptedId = getSandAiAdapter('fixture', async () =>
    Response.json({ details: { generation_id: leadingId } }, { status: 503 }));
  const accepted = await withAcceptedId.submit(base);
  assert.equal(accepted.providerJobId, leadingId);
});

test('polling preserves accepted identity and treats a successful task with no link as unresolved delivery', async () => {
  const adapter = getSandAiAdapter('fixture', async (url, init) => {
    assert.equal(init?.method, 'GET');
    assert.ok(String(url).endsWith('/' + leadingId));
    return Response.json({ id: leadingId, status: 'succeeded', content: {} });
  });
  const result = await adapter.poll({ providerJobId: leadingId, engineId: MAGI_2_ID });
  assert.equal(result.status, 'completed');
  assert.equal(result.videoUrl, null);
  const mismatch = getSandAiAdapter('fixture', async () => Response.json({ id: secondId, status: 'running' }));
  await assert.rejects(() => mismatch.poll({ providerJobId: leadingId, engineId: MAGI_2_ID }), /MAGI_STATUS_ID_MISMATCH/);
});

test('MAGI groups first and last frames in one panel while covering every mode in each locale', () => {
  const locales = ['en', 'fr', 'es'] as const;
  const illustrationDigests = new Set([magiIllustration.original.sha256,
    createHash('sha256').update(readFileSync('frontend/public'+magiIllustration.familyCover.url)).digest('hex')]);
  for (const [id, scene] of Object.entries(magiIllustration.scenes)) {
    assert.equal(scene.url, `/assets/models/magi-2/${id}.webp`);
    const bytes = readFileSync('frontend/public'+scene.url);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), scene.sha256);
    assert.ok(!illustrationDigests.has(scene.sha256), id);
    illustrationDigests.add(scene.sha256);
  }
  for (const locale of locales) {
    const content = JSON.parse(readFileSync(`content/models/${locale}/magi-2.json`, 'utf8'));
    const decision = parseModelDecisionContent(content.decision, MAGI_2_ID, locale);
    const examples = parseModelExamplesContent(content.examples, MAGI_2_ID, locale);
    const cinematic = parseModelCinematicContent(content.cinematic, MAGI_2_ID);
    const prompting = parseModelPromptingContent(content.prompting, MAGI_2_ID, locale);
    const capabilities = buildCinematicCapabilities(cinematic?.capabilities, MAGI_2_ID, locale)!;
    assert.deepEqual(capabilities.items.map(item => item.id), ['create', 'frames', 'references', 'modify']);
    assert.deepEqual(capabilities.items.map(item => item.actions.map(action => action.mode)),
      [['t2v'], ['fl2v', 'i2v'], ['ref2v'], ['v2v']]);
    assert.deepEqual(capabilities.items.map(item => item.visual?.images.length), [1, 2, 3, 2]);
    assert.ok(capabilities.items.every(item => item.visual?.illustration?.credit && !item.visual.video && !item.demonstration));
    assert.deepEqual(capabilities.items.find(item => item.id === 'frames')?.visual?.images,
      [magiIllustration.scenes['magi-frames-greenhouse-start'].url, magiIllustration.scenes['magi-frames-greenhouse-end'].url]);
    assert.ok(capabilities.items.find(item => item.id === 'modify')?.visual?.reveal);
    const workshop = getCinematicIllustration(MAGI_2_ID, prompting.demo!.illustration!.id);
    const family = getExampleModelLanding(locale, 'magi');
    assert.ok(family?.cover?.alt);
    const urls = [family.cover.src, content.seo.image, workshop.url, ...capabilities.items.flatMap(item => item.visual!.images)];
    assert.equal(new Set(urls).size, urls.length);
    assert.equal(decision.hero.secondaryCta.href.split('/').at(-1), 'magi');
    assert.equal(examples.fallbackItems, null);
  }
});

test('MAGI workshop keeps its verified prompt and shot notes together, with an illustrated fallback', () => {
  const prompts = new Set<string>();
  const titles = new Set<string>();
  for (const locale of ['en', 'fr', 'es'] as const) {
    const raw = JSON.parse(readFileSync(`content/models/${locale}/magi-2.json`, 'utf8'));
    const examples = parseModelExamplesContent(raw.examples, MAGI_2_ID, locale);
    const content = parseModelPromptingContent(raw.prompting, MAGI_2_ID, locale);
    const presentation = buildCinematicPresentation(parseModelCinematicContent(raw.cinematic, MAGI_2_ID), examples, [], locale)!;
    const review = content.reviewedFilm!;
    prompts.add(review.prompt);
    titles.add(review.title);
    assert.equal(review.recipe.factors.length, 4);
    assert.doesNotMatch(JSON.stringify([raw, getExampleModelLanding(locale, 'magi')]), /ImageGen|illustration éditoriale|ilustración editorial|editorial illustration/i);
    assert.equal(presentation.promptFilm, undefined);
    assert.equal(new Set(raw.faqs.map((item: { question: string }) => item.question)).size, 6);
    const citations = [content.section.guide, presentation.content.providerCapabilities?.source, ...presentation.content.scorecard!.citations];
    assert.equal(new Set(citations.map(link => new URL(link!.href).hostname)).size, 3);
    assert.doesNotMatch(JSON.stringify([raw, getExampleModelLanding(locale, 'magi')]),
      /sand[. _-]?ai|\bark\b|\b1[.,]6\s*[x×]|\$0\.08/i);
    const poster = { url: '/test/atelier.webp', width: 1280, height: 720, sha256: 'a'.repeat(64) };
    const film = {
      id: 'atelier', engineId: MAGI_2_ID, prompt: review.prompt, original: poster, display: poster,
      video: { src: '/test/atelier.mp4', poster: poster.url, width: 1920, height: 1080, durationSeconds: 12.24, audio: true },
      chapters: [{ seconds: 0, imageUrl: '/test/first.webp', timeLabel: '0 s' }],
    };
    const view = (promptFilm?: CinematicPresentation['promptFilm']) => buildModelPromptingViewModel({
      content, locale, cinematic: { ...presentation, promptFilm }, engineId: MAGI_2_ID, modelSlug: MAGI_2_ID,
      appGenerationEnabled: true, imageAnchorId: 'prompting', isVideoEngine: true, isImageEngine: false,
      supportsNativeAudio: true, demoMedia: null, demoPromptSource: 'editorial', defaultDemoPromptSource: 'editorial',
      defaultDemoPresentation: { audioBadgeLabel: '', altContext: '' }, referenceWorkflows: [],
    });
    const paired = view(film);
    assert.equal(paired.promptFilm?.title, review.title);
    assert.equal(paired.promptFilm?.chapters?.[0].caption, review.recipe.factors[0].title);
    assert.deepEqual(paired.recipe, review.recipe);
    for (const input of [undefined, { ...film, prompt: 'A different film' }, { ...film, engineId: 'other' }]) {
      const fallback = view(input);
      assert.equal(fallback.promptFilm, undefined);
      assert.ok(fallback.demo?.illustration?.credit);
      assert.deepEqual(fallback.recipe, content.recipe);
    }
  }
  assert.equal(prompts.size, 1);
  assert.equal(titles.size, 3);
});
