import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MAGI_2_ID, MAGI_2_MODES, MAGI_2_RESOLUTION } from '../frontend/lib/magi-2';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { loadCustomerTariffQuoteState } from '../frontend/server/pricing/customer-tariff-store';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import type { QueryExecutor } from '../frontend/src/lib/db';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding';
import { buildSandAiPayload, getSandAiAdapter, SandAiError } from '../frontend/src/server/video-providers/sand-ai';
import { resolveVideoProviderRoutingPlan } from '../frontend/src/server/video-providers/router';
import type { ProviderSubmitInput } from '../frontend/src/server/video-providers/types';
import { parseModelDecisionContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';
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

test('MAGI-2 quotes the selected text, image, frame-pair and reference trials at cost on protected Preview', async (t) => {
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
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:00:00Z') });

  const executor: QueryExecutor = {
    async query<T>(sql: string): Promise<T[]> {
      assert.match(sql, /^SELECT /);
      return sql.includes('FROM app_customer_tariff_state') ? [{ revision: 1, active: true } as T] : [];
    },
  };
  const engine = getFalEngineById(MAGI_2_ID)!.engine;
  for (const [mode, durationSec, cents] of [['t2v', 4, 32], ['t2v', 8, 64], ['t2v', 21, 168], ['i2v', 12, 96], ['fl2v', 6, 48], ['ref2v', 30, 240]] as const) {
    const quote = await computeCanonicalBillingSnapshot({
      engine, mode, resolution: MAGI_2_RESOLUTION, aspectRatio: '16:9', durationSec, hasVideoInput: false,
    }, {
      pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
      loadCustomerTariffQuoteState: (selector) => loadCustomerTariffQuoteState(selector, executor),
    });
    assert.equal(quote.totalCents, cents);
    assert.equal(quote.vendorShareCents, cents);
  }

  const selector = { engineId: MAGI_2_ID, mode: 't2v', resolution: MAGI_2_RESOLUTION, durationSec: '4' };
  const assertNoTariff = async (selected: typeof selector) => {
    const state = await loadCustomerTariffQuoteState(selected, executor);
    assert.ok(state.status === 'loaded' && state.active);
    assert.deepEqual(state.versionedCells, []);
    assert.deepEqual(state.databaseCells, []);
  };
  await assertNoTariff({ ...selector, durationSec: '5' });
  await assertNoTariff({ ...selector, durationSec: '20' });
  await assertNoTariff({ ...selector, mode: 'i2v' });
  await assertNoTariff({ ...selector, durationSec: '12' });
  await assertNoTariff({ ...selector, mode: 'ref2v', durationSec: '29' });
  await assertNoTariff({ ...selector, mode: 'fl2v', durationSec: '5' });
  const cinema = { ...selector, mode: 'i2v', durationSec: '12' };
  const frames = { ...selector, mode: 'fl2v', durationSec: '6' };
  const santaCruz = { ...selector, durationSec: '21' };
  const references = { ...selector, mode: 'ref2v', durationSec: '30' };
  process.env.VERCEL_ENV = 'production';
  await assertNoTariff(selector);
  await assertNoTariff({ ...selector, durationSec: '8' });
  await assertNoTariff(santaCruz);
  await assertNoTariff(cinema);
  await assertNoTariff(frames);
  await assertNoTariff(references);
  process.env.VERCEL_ENV = 'preview';
  delete process.env.SAND_AI_PREVIEW_SMOKE_TARIFF;
  await assertNoTariff(santaCruz);
  await assertNoTariff(cinema);
  await assertNoTariff(frames);
  await assertNoTariff(references);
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

test('MAGI has exact-locale template copy, complete capability actions and distinct illustrated assets', () => {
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
    assert.deepEqual(capabilities.items.map(item => item.actions[0].mode), [...MAGI_2_MODES]);
    assert.deepEqual(capabilities.items.map(item => item.visual?.images.length), [1, 2, 2, 3, 2]);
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
