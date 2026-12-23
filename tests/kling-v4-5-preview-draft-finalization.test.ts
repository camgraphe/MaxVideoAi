import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { projectRoutedVideoSettings } from '../frontend/src/server/generations/routed-video-client-fields';
import type { Job } from '../frontend/types/jobs';
import { deserializePendingRenders, serializePendingRenders } from '../frontend/app/(core)/(workspace)/app/_lib/render-persistence';
import { prepareLocalGenerationRender } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-local-generation-render';
import { getRendersNeedingStatusRefresh } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-render-status';
import { indexKlingDraftTakes, projectKlingFinalRender } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-kling-drafts';
import { readKlingDraftQuote, reviewSubmissionError } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-kling-draft-quote';

const id = 'kling-v4-5-preview';
const engine = getFalEngineById(id)!.engine;
const take: Job = {
  jobId: 'job_draft', engineId: id, engineLabel: engine.label, surface: 'video', prompt: 'A cyclist turns. Cut to the cheering crowd.',
  status: 'completed', durationSec: 18, createdAt: new Date().toISOString(), aspectRatio: '9:16',
  videoUrl: '/take.mp4', settingsSnapshot: { core: { resolution: '480p' } },
};
const pricing = { totalCents: 523, currency: 'EUR', meta: { pricingMode: 'manual_tariff' as const, customerTariffRevision: 914 } };
const ready = {
  ok: true, status: 'ready', draftJobId: take.jobId, mode: 'i2v', durationSec: 18,
  expiresAt: new Date(Date.now() + 60_000).toISOString(), totalCents: pricing.totalCents, currency: pricing.currency, pricing,
};

test('only account-owned, completed 480p Kling 4.5 videos invite a status check', () => {
  const view = (job: Job) => indexKlingDraftTakes('owner', [job], [], null, null).resolve(take.jobId);
  assert.equal(view(take)?.jobId, take.jobId);
  const imported = { ...take, jobId: 'job_external_fal_123' };
  const imports = indexKlingDraftTakes('owner', [imported], [], null, null);
  assert.equal(imports.resolve(imported.jobId, imported), null);
  assert.equal(imports.isKling45(imported.jobId), true);
  assert.equal(indexKlingDraftTakes('owner', [], [], null, null).resolve(take.jobId, take)?.jobId, take.jobId);
  const hidden: Partial<Job>[] = [
    { jobId: 'another' }, { engineId: 'kling-v4' }, { curated: true }, { surface: 'audio' }, { status: 'failed' },
    { status: 'pending' }, { status: undefined }, { readAccessOwnerId: 'other' }, { videoUrl: undefined },
    { outputPreparationState: 'manual_review' }, { settingsSnapshot: null },
    { settingsSnapshot: { core: { resolution: '1080p' } } },
    { settingsSnapshot: { core: { resolution: '480p' }, meta: { derived: true } } },
  ];
  for (const patch of hidden) assert.equal(view({ ...take, ...patch }), null, JSON.stringify(patch));
});

test('only the normalized 480p deadline crosses the routed-video client projection', () => {
  const raw = {
    core: { resolution: '480p' }, klingDraftExpiresAt: ready.expiresAt,
    klingDraft: { id: 'private-id' }, vendorReceipt: 'private-id', providerTaskId: 'private-id',
  };
  const settingsSnapshot = projectRoutedVideoSettings(id, raw);
  assert.deepEqual(settingsSnapshot, { core: raw.core, klingDraftExpiresAt: ready.expiresAt });
  const index = indexKlingDraftTakes('owner', [{ ...take, settingsSnapshot }], [], null, null);
  assert.equal(index.resolve(take.jobId)?.expiresAt, ready.expiresAt);
  assert.equal(projectRoutedVideoSettings('kling-v4', raw)?.klingDraftExpiresAt, undefined);
  assert.equal(projectRoutedVideoSettings(id, { ...raw, core: { resolution: '1080p' } })?.klingDraftExpiresAt, undefined);
  assert.equal(projectRoutedVideoSettings(id, { ...raw, klingDraftExpiresAt: 'private-id' })?.klingDraftExpiresAt, undefined);
});

test('a pending local draft keeps its submitted resolution through reload and the final enters regular polling separately', () => {
  const { initialRender } = prepareLocalGenerationRender({
    selectedEngine: engine, batchId: 'original', iterationCount: 1, iterationIndex: 0,
    form: { resolution: '480p', aspectRatio: '9:16' }, submissionMode: 'i2v',
    effectiveDurationSec: take.durationSec, effectivePrompt: take.prompt, formatTakeLabel: () => '',
  });
  const persisted = serializePendingRenders([{ ...initialRender, jobId: take.jobId, id: take.jobId }]);
  const [restored] = deserializePendingRenders(persisted);
  assert.equal(restored.requestedResolution, '480p');
  assert.equal(indexKlingDraftTakes('owner', [], [restored], null, null).resolve(take.jobId), null);
  const source = { ...restored, videoUrl: take.videoUrl, status: 'completed' as const };
  const draft = indexKlingDraftTakes('owner', [], [source], null, null).resolve(take.jobId);
  const review = readKlingDraftQuote(ready, take.jobId);
  assert.ok(draft && review.status === 'ready');
  const { render, detail } = projectKlingFinalRender(draft, engine, review.quote, {
    ok: true, jobId: 'job_final', status: 'pending', progress: 10, paymentStatus: 'paid_wallet',
    pricing, thumbUrl: null, videoUrl: null,
  });
  assert.equal(render.requestedResolution, '1080p');
  assert.equal(render.durationSec, 18);
  assert.equal(render.aspectRatio, '9:16');
  assert.equal(render.prompt, take.prompt);
  assert.equal(detail.jobId, 'job_final');
  assert.equal(detail.currency, pricing.currency);
  assert.equal(detail.finalPriceCents, pricing.totalCents);
  assert.deepEqual(getRendersNeedingStatusRefresh([render, source]), [render]);
  assert.equal(indexKlingDraftTakes('owner', [], [{ ...render, status: 'completed', videoUrl: '/final.mp4' }], null, null)
    .resolve('job_final'), null);
});

test('a price is confirmable only for this draft, same amount and currency, current revision and deadline', () => {
  const read = (input: unknown) => readKlingDraftQuote(input, take.jobId).status;
  assert.equal(read(ready), 'ready');
  const invalid = [
    { draftJobId: 'someone_else' }, { mode: 'edit' }, { durationSec: 2 }, { durationSec: 3.2 }, { durationSec: 46 },
    { expiresAt: 'tomorrow' }, { expiresAt: '2099-12-01' }, { totalCents: 1 }, { currency: 'USD' },
    { pricing: { ...pricing, meta: undefined } }, { pricing: { ...pricing, meta: { ...pricing.meta, workflowStep: 'draft' } } },
    { pricing: { ...pricing, totalCents: 0 }, totalCents: 0 }, { pricing: { ...pricing, totalCents: 11.5 }, totalCents: 11.5 },
  ];
  for (const patch of invalid) assert.equal(read({ ...ready, ...patch }), 'temporary');
  assert.equal(read({ ...ready, expiresAt: new Date(Date.now() - 1).toISOString() }), 'expired');
  assert.equal(read({ ok: true, status: 'submitted', jobId: 'job_final' }), 'submitted');
  assert.equal(read({ ok: true, status: 'submitted', jobId: take.jobId }), 'temporary');
  for (const [error, state] of Object.entries({
    DRAFT_EXPIRED: 'expired', DRAFT_UNAVAILABLE: 'unavailable', DRAFT_TEMPORARILY_UNAVAILABLE: 'temporary', AUTH_REQUIRED: 'auth',
  })) assert.equal(read({ ok: false, error }), state);
  assert.equal(reviewSubmissionError({ status: 402 }).status, 'insufficient');
  assert.equal(reviewSubmissionError({ status: 409 }).status, 'changed');
  assert.equal(reviewSubmissionError({ status: 409, error: 'DRAFT_UNAVAILABLE' }).status, 'changed');
  assert.equal(reviewSubmissionError({ status: 503, error: 'DRAFT_TEMPORARILY_UNAVAILABLE' }).status, 'temporary');
  assert.equal(reviewSubmissionError({ status: 409, error: 'DRAFT_EXPIRED' }).status, 'expired');
  assert.equal(reviewSubmissionError(new Error()).status, 'uncertain');
});

test('the signed-in Create shell owns the actions, deferred modal, and per-take quote', () => {
  const read = (path: string) => readFileSync('frontend/' + path, 'utf8');
  const root = 'app/(core)/(workspace)/app/_components/';
  const readyView = read(root + 'WorkspaceAppReadyView.tsx');
  const runtime = read(root + 'WorkspaceRuntimeModals.tsx');
  assert.match(readyView, /<KlingDraftContext.Provider value=\{klingDrafts.commands\}/);
  assert.match(readyView, /<KlingDraftActions preview=\{displayCompositeGroup\}/);
  assert.match(runtime, /import\('\.\/KlingDraftReviewModal\.client'\)/);
  assert.match(read('components/GroupedJobCard.tsx'), /<KlingDraftActions card=\{group\}/);
  assert.match(read('components/library/MediaActionPanel.client.tsx'), /<KlingDraftActions jobId=\{jobId\}/);
  assert.doesNotMatch(read('components/library/KlingDraftActions.client.tsx'), /authFetch|runGenerate|\/api\/|access_token/);
});
