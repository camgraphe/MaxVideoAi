import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { useWorkspaceCreateFailure } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceCreateFailure';
import { applyGenerationPollToRender, projectGenerationPollStatus } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-generation-polling';
import { applyPolledJobStatusToRender, convertJobToLocalRender } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-render-status';
import { serializePendingRenders, type LocalRender } from '../frontend/app/(core)/(workspace)/app/_lib/render-persistence';

import { getWorkspaceGenerationDisplay } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-failure-messages';
import type { VideoGroup } from '../frontend/types/video-groups';
import type { PreflightResponse } from '../frontend/types/engines';
import {
  createRecoveryCopy, readCreateFailure, readReviewQuote, recoveryPreview, recoveryReason,
} from '../frontend/app/(core)/(workspace)/app/_lib/workspace-create-recovery';

const launch: LocalRender = {
  localKey: 'local_a', batchId: 'a', iterationIndex: 0, iterationCount: 1,
  id: 'job_a', jobId: 'job_a', engineId: 'wan-3', engineLabel: 'Wan 3',
  createdAt: '2026-01-01T00:00:00Z', aspectRatio: '16:9', durationSec: 5,
  prompt: 'A paper boat', progress: 4, message: '', status: 'pending',
  paymentStatus: 'paid_wallet', startedAt: 10, minReadyAt: 10,
};
const failure = { status: 'failed', paymentStatus: 'refunded_wallet', failureCode: 'missing_image_reference' } as const;

test('both status readers retain the verified reason for the open Create session only', () => {
  const projection = projectGenerationPollStatus({status:failure, target:launch, jobId:'job_a', localKey:'local_a', now:100});
  const quick = applyGenerationPollToRender(launch, projection);
  const later = applyPolledJobStatusToRender(launch, failure);
  assert.equal(quick.failureCode, failure.failureCode);
  assert.equal(later.failureCode, failure.failureCode);
  assert.equal(applyPolledJobStatusToRender({...launch,status:'completed'}, failure).failureCode, undefined);
  assert.equal(applyPolledJobStatusToRender(launch, {...failure,status:'pending'}).failureCode, undefined);
  assert.doesNotMatch(serializePendingRenders([{...later,status:'pending'}]) ?? '', /missing_image_reference/);
});

test('a terminal result delivered by the feed uses the stored diagnostic and never infers it from prose', () => {
  const job = { ...launch, status:'failed', message:'PRIVATE_PROVIDER_DETAIL',
    settingsSnapshot:{providerFailure:{failureCode:'generation_service_error'}} };
  const fromFeed = (data: unknown) => convertJobToLocalRender(data as Parameters<typeof convertJobToLocalRender>[0]);
  assert.equal(fromFeed(job).failureCode, 'generation_service_error');
  assert.equal(fromFeed({...job,settingsSnapshot:null}).failureCode ?? null, null);
});

test('only an identified failed single take started here can open a review', () => {
  const row = { ...launch, ...failure };
  const check = (patch: Partial<LocalRender>) => readCreateFailure(launch.localKey, { ...row, ...patch });
  assert.deepEqual(check({}), { jobId:'job_a', code:'missing_image_reference', settled:true });
  assert.equal(readCreateFailure(null, row), null);
  for (const patch of [
    {localKey:'history'}, {jobId:undefined}, {jobId:launch.localKey}, {jobId:'other'},
    {status:'pending'}, {status:'completed'}, {iterationCount:2}, {videoUrl:'/video'},
    {readyVideoUrl:'/ready'}, {outputPreparationState:'manual_review'}, {outputPreparationState:'active'},
  ] as Partial<LocalRender>[]) assert.equal(check(patch), null, JSON.stringify(patch));
  for (const paymentStatus of ['paid_wallet','pending_payment','platform',undefined]) {
    const unresolved = check({paymentStatus});
    assert.equal(unresolved?.settled, false);
    assert.equal(Boolean(unresolved?.paidWallet), paymentStatus === 'paid_wallet');
  }
});

test('only the current single refused job gets the short explanation, without changing history', () => {
  const active = { jobId: 'job_a', code: 'content_policy_violation', settled: true };
  const group: VideoGroup = {
    id: 'group', layout: 'x1', provider: 'test', createdAt: launch.createdAt,
    items: [{ id: 'take', jobId: 'job_a', aspect: '16:9', url: '' }],
    status: 'error', errorMsg: 'Original explanation',
  };
  const preview = recoveryPreview(group, active, 'fr');
  assert.match(preview!.errorMsg!, /contrôles de sécurité/);
  assert.equal(group.errorMsg, 'Original explanation');
  assert.equal(recoveryPreview(group, null, 'fr'), group);
  assert.equal(recoveryPreview(group, { ...active, code: 'missing_image_reference' }, 'fr'), group);
  for (const other of [
    { ...group, items: [{ ...group.items[0], jobId: 'job_b' }] },
    { ...group, items: [] },
    { ...group, items: [...group.items, { ...group.items[0], jobId: 'job_b' }] },
    { ...group, layout: 'x2' as const },
    { ...group, status: 'ready' as const },
  ]) assert.equal(recoveryPreview(other, active, 'fr'), other);
});

test('Create shows only typed, public reasons in FR, ES and EN', () => {
  for (const locale of ['en','fr','es']) {
    const copy = createRecoveryCopy(locale);
    const unknown = recoveryReason('PRIVATE_PROVIDER_DETAIL',locale);
    assert.equal(unknown,copy.unknown);
    assert.equal(recoveryReason(null,locale),unknown);
    assert.notEqual(recoveryReason('generation_service_error',locale),unknown);
    assert.notEqual(recoveryReason('missing_image_reference',locale),unknown);
    assert.doesNotMatch(unknown,/PRIVATE_PROVIDER_DETAIL/);
  }
});


const safety = 'This request was blocked by safety checks. PRIVATE_PROVIDER_DETAIL';
const words = { messages: { seedanceCopyrightBlocked: 'Copyright', seedanceCopyrightBlockedRefunded: 'Copyright refunded' } };
for (const locale of ['fr', 'en', 'es']) {
  for (const failureCode of [null, 'PRIVATE_PROVIDER_CODE']) {
    test(`keep a more specific public reason when available, ${locale}, ${failureCode}`, () => {
      for (const [message, code] of [
        ['The prompt was blocked by safety checks. PRIVATE_PROVIDER_DETAIL', 'prompt_blocked'],
        ['A reference image was blocked by safety checks. PRIVATE_PROVIDER_DETAIL', 'reference_image_blocked'],
        ['Seedance blocked this request. PRIVATE_PROVIDER_DETAIL', 'seedance_content_blocked'],
        ['A generated image was blocked by safety checks.', 'output_image_blocked'],
        ['This reference link cannot be used. PRIVATE_PROVIDER_DETAIL', 'reference_link_unsupported'],
        ['The content could not be processed because it contained material flagged by a content checker.', 'content_policy_violation'],
      ]) {
        const display = getWorkspaceGenerationDisplay({ status: 'failed', message, failureCode }, words, { locale });
        assert.equal(display.failureCode, code);
        assert.equal(display.message, recoveryReason(code, locale));
        assert.doesNotMatch(JSON.stringify(display), /PRIVATE_PROVIDER/);
      }
    });
    test(`unrecognized details are never a recovery reason, ${locale}, ${failureCode}`, () => {
      const status = { status: 'failed', message: 'PRIVATE_PROVIDER_DETAIL', failureCode };
      const display = getWorkspaceGenerationDisplay(status, words, { locale });
      assert.equal(display.failureCode, null);
      assert.equal(recoveryReason(display.failureCode, locale), createRecoveryCopy(locale).unknown);
      assert.doesNotMatch(JSON.stringify(display), /PRIVATE_PROVIDER/);
    });
  }
  for (const paymentStatus of ['paid_wallet', 'refunded_wallet']) for (const failureCode of [null, 'PRIVATE_PROVIDER_CODE']) {
    test(`one public refusal in preview and recovery, ${locale}, ${paymentStatus}, ${failureCode}`, () => {
      const status = { status: 'failed' as const, paymentStatus, failureCode, message: safety };
      const display = getWorkspaceGenerationDisplay(status, words, { locale });
      const localized = { ...status, ...display };
      const expected = recoveryReason('content_policy_violation', locale);
      assert.notEqual(expected, createRecoveryCopy(locale).unknown);
      assert.ok(display.message?.startsWith(expected));
      assert.equal(display.message === expected, paymentStatus !== 'refunded_wallet');
      const projection = projectGenerationPollStatus({ status: localized, target: launch,
        jobId: launch.jobId!, localKey: launch.localKey, now: 100 });
      const feed = { ...launch, ...localized, settingsSnapshot: { providerFailure: { failureCode } } };
      for (const row of [
        applyGenerationPollToRender(launch, projection),
        applyPolledJobStatusToRender(launch, localized),
        convertJobToLocalRender(feed as unknown as Parameters<typeof convertJobToLocalRender>[0]),
      ]) {
        const failed = readCreateFailure(launch.localKey, row)!;
        assert.equal(recoveryReason(failed.code, locale), expected);
        assert.equal(failed.settled, paymentStatus === 'refunded_wallet');
        assert.doesNotMatch(JSON.stringify(failed), /PRIVATE_PROVIDER|safety checks/);
        assert.doesNotMatch(serializePendingRenders([{ ...row, status: 'pending' }]) ?? '', /content_policy_violation|PRIVATE_PROVIDER_DETAIL/);
      }
    });
  }
}

test('recovery uses public categories only and respects more specific evidence', () => {
  const localize = (message: string, failureCode?: string) =>
    getWorkspaceGenerationDisplay({ status: 'failed', message, failureCode }, words, { locale: 'fr' });
  assert.equal(localize(safety, 'generation_service_error').failureCode, 'generation_service_error');
  assert.equal(localize(safety, 'missing_image_reference').failureCode, 'missing_image_reference');
  assert.equal(localize('Safety service unavailable').failureCode, 'generation_service_error');
  assert.equal(localize('PRIVATE_PROVIDER_DETAIL').failureCode ?? null, null);
  assert.doesNotMatch(localize('PRIVATE_PROVIDER_DETAIL').message ?? '', /PRIVATE_PROVIDER_DETAIL/);
  assert.equal(getWorkspaceGenerationDisplay({ status: 'pending', message: safety }, words).failureCode ?? null, null);
  assert.equal(localize('This request was blocked by safety checks.').failureCode, 'content_policy_violation');
  assert.equal(recoveryReason(localize(safety).failureCode ?? null, 'es'), recoveryReason('content_policy_violation', 'es'));
});

const quote = {
  ok:true, total:84, currency:'USD', ttlSec:120, pricing:{
    totalCents:84, currency:'USD', meta:{pricingMode:'manual_tariff',customerTariffRevision:12},
  },
};
test('review prices match the submitted snapshot, quantity, currency and freshness constraints', () => {
  const check = (patch: object, count = 1) => readReviewQuote({ ...quote, ...patch } as PreflightResponse,count);
  assert.deepEqual(check({}),{ cents:84,currency:'USD',windowMs:60000 });
  assert.deepEqual(check({ttlSec:3},2),{ cents:168,currency:'USD',windowMs:3000 });
  assert.equal(check({ttlSec:undefined})?.windowMs,60000);
  for (const patch of [
    {ok:false}, {ok:'invalid'}, {error:{code:'NO_QUOTE'}}, {currency:'EUR'}, {currency:undefined},
    {pricing:null}, {total:83}, {total:-1}, {total:NaN}, {ttlSec:0}, {ttlSec:Infinity},
    {pricing:{...quote.pricing,meta:{pricingMode:'manual_tariff'}}},
    {pricing:{...quote.pricing,meta:{pricingMode:'manual_tariff',customerTariffRevision:-1}}},
    {currency:'XYZ',pricing:{...quote.pricing,currency:'XYZ'}},
  ]) assert.equal(check(patch),null,JSON.stringify(patch));
  for (const count of [0,1.5,5,NaN]) assert.equal(check({},count),null);
});

// Synthetic editor lifetime only. No application bootstrap, storage or backend.
test('identity changes and overlapping jobs do not revive another draft’s failure', async () => {
  const dom = new JSDOM('<main></main>', { url: 'http://localhost/app' });
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  }
  const root = createRoot(dom.window.document.querySelector('main')!);
  let state!: ReturnType<typeof useWorkspaceCreateFailure>;
  let cleared = 0;
  const clearPreview = () => { cleared++; };
  function Editor({ owner, renders }: { owner: string | null; renders: LocalRender[] }) {
    state = useWorkspaceCreateFailure(owner, renders, clearPreview);
    return null;
  }
  function update(renders: LocalRender[], owner: string | null = 'alpha') {
    act(() => root.render(createElement(Editor, { owner, renders })));
  }
  const failed = { ...launch, ...failure };
  const second = { ...launch, id:'local_b', localKey:'local_b', jobId:undefined };
  const group = { ...second, id:'local_c', localKey:'local_c', iterationCount:2 };
  const current = () => state.failure;
  try {
    update([failed]);
    assert.equal(current(), null);
    act(() => state.onRenderStarted(launch));
    update([{ ...failed, failureCode: null }]);
    assert.equal(current()?.code, null);
    const display = getWorkspaceGenerationDisplay({ status: 'failed', message: safety }, words, { locale: 'fr' });
    update([{ ...failed, failureCode: display.failureCode }]);
    assert.equal(current()?.code, 'content_policy_violation');
    update([failed]);
    assert.equal(current()?.code, 'missing_image_reference');
    assert.equal(current()?.jobId, 'job_a');
    update([]); // gallery card expired
    assert.equal(current()?.code, failure.failureCode);
    act(() => state.onRenderStarted(second));
    update([failed, second]);
    assert.equal(state.submitting, true);
    update([failed]); // request refused before acceptance
    assert.equal(current()?.jobId, 'job_a');
    assert.equal(state.submitting, false);
    act(() => state.onRenderStarted(group));
    update([group,failed]);
    assert.equal(state.submitting, true);
    update([{ ...group, id:'job_c', jobId:'job_c' }, failed]);
    assert.equal(current(), null);
    update([{ ...group, id:'job_c', jobId:'job_c', ...failure }, failed]);
    assert.equal(current(), null);
    act(() => state.onRenderStarted(second));
    update([{...second,id:'job_b',jobId:'job_b',...failure,paymentStatus:'paid_wallet'},failed]);
    assert.equal(current()?.settled, false);
    assert.equal(current()?.paidWallet, true);
    // Losing the charge evidence must also clear refund-specific copy without enabling a retry.
    update([{...second,id:'job_b',jobId:'job_b',...failure,paymentStatus:'platform'},failed]);
    assert.equal(current()?.paidWallet, undefined);
    assert.equal(current()?.settled, false);
    update([{...second,id:'job_b',jobId:'job_b',...failure},failed]);
    assert.equal(current()?.settled, true);
    update([failed], 'beta');
    assert.equal(current(), null);
    update([failed], null);
    update([failed]);
    assert.equal(current(), null);
    assert.equal(cleared, 4);
  } finally {
    act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test('media rejected before reservation supplies a server-owned wallet disposition only for standard new wallet requests', async context => {
  const { executeVideoGeneration } = await import('../frontend/src/server/video-generation/execute-video-generation');
  const { getFalEngineById } = await import('../frontend/src/config/falEngines');
  const { buildGenerateRequestOptions } = await import('../frontend/app/api/generate/_lib/request-options');
  const { ENV } = await import('../frontend/src/lib/env');
  const previous = ENV.SEEDANCE_2_5_EDIT_TRANSPORT;
  ENV.SEEDANCE_2_5_EDIT_TRANSPORT = 'modelark';
  context.after(() => { ENV.SEEDANCE_2_5_EDIT_TRANSPORT = previous; });
  const engine = getFalEngineById('seedance-2-5')!.engine;
  const body = { engineId: engine.id, mode: 'v2v', prompt: 'A test boat.', durationSec: 5, resolution: '1080p',
    aspectRatio: '16:9', audio: false, iterationCount: 1, extraInputValues: {},
    inputs: [{name:'local.mp4',type:'video/mp4',size:1000,kind:'video',slotId:'video_url',url:'http://127.0.0.1:1/local.mp4'}] };
  const options = buildGenerateRequestOptions({body, engine, mode:'v2v', isBytePlusV1a:true});
  assert.equal(options.ok,true,JSON.stringify(options.ok ? null : options.body));
  if (!options.ok) return;
  let submissions=0;
  const execute=(reservation:'reserve'|'already_reserved')=>executeVideoGeneration({
    req:new Request('http://localhost/api/generate'), body, userId:'local-owner',localKey:null,
    requestStartedAt:Date.now(), metricState:{},logMetric:()=>{},
    routeContext:{engine,isBytePlusV1a:true,jobId:'local-job',mode:'v2v',payment:{mode:'wallet'},providerKey:'byteplus_modelark'},
    requestOptions:options.options,walletReservation:reservation,trustedResolvedReferences:[],
    adapters:{ submitBytePlusGenerateTask:()=>{submissions++; throw Error('Unexpected provider dispatch');} },
  } as never);
  for (const reservation of ['reserve','already_reserved'] as const) {
    const response=await execute(reservation);
    assert.equal(response.status,422,JSON.stringify(response.body));
    assert.equal(response.rejectedBeforeWalletReservation,reservation==='reserve'?true:undefined);
  }
  assert.equal(submissions,0);
});
