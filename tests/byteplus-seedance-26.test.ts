import assert from 'node:assert/strict';
import test from 'node:test';
import { getSeedanceReferenceValidationMessage } from '../frontend/lib/seedance-failure-messages';
import { videoWorkflowNotices } from '../frontend/lib/video-workflow-capabilities';
import { normalizeBytePlusOptions } from '../frontend/app/api/generate/_lib/request-options-byteplus';
import { submitBytePlusGenerateTask } from '../frontend/app/api/generate/_lib/byteplus-submission';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { isEngineModeQuoteReady } from '../frontend/lib/engine-mode-availability';
import { SEEDANCE_26_MODES } from '../frontend/lib/seedance-model-variants';
import { resolveAgentGenerationModeExecutability } from '../frontend/src/server/agent-runtime/model-executability';
import { ENV } from '../frontend/src/lib/env';
import {
  buildBytePlusSeedancePayload,
  BytePlusModelArkClient,
  getBytePlusArkConfig,
  getBytePlusSeedanceAllowedModes,
  isBytePlusSeedanceAdminOnly,
  isBytePlusSeedanceSubmissionEnabled,
  requireBytePlusSeedanceProfile,
  resolveBytePlusSeedanceModelId,
  resolveBytePlusTransport,
  shouldRouteSeedanceEngineToBytePlus,
} from '../frontend/src/server/video-providers/byteplus-modelark';
import { applyBytePlusSeedanceRuntimeOptions, requiresBytePlusSeedanceEarlyGate } from '../frontend/src/server/video-providers/byteplus-modelark-profile-policy';
import { buildSeedance25DraftRequest, buildSeedance25FinalRequest } from '../frontend/src/server/video-providers/byteplus-modelark-draft';
import { estimateBytePlusBillableTokens, expectedBytePlusTokens } from '../frontend/server/byteplus-accounting';
import { getBytePlusVideoListRate } from '../frontend/server/byteplus-list-tariff';
import { bytePlusNormalListCost } from '../frontend/server/byteplus-normal-cost';
import { runBytePlusPoll } from '../frontend/server/byteplus-poll';
import { allowGenerationPoll } from './helpers/generation-poll-claim';

const variants = [
  {
    engineId: 'seedance-2-6', modelId: 'dreamina-seedance-2-6-261215', prefix: 'SEEDANCE_2_6',
    rates: [['720p', 0.0117, 0.007], ['1080p', 0.0128, 0.0077], ['4k', 0.0052, 0.0032]],
  },
  {
    engineId: 'seedance-2-6-flash', modelId: 'dreamina-seedance-2-6-flash-261215', prefix: 'SEEDANCE_2_6_FLASH',
    rates: [['720p', 0.0047, 0.0028], ['1080p', 0.0042, 0.0025]],
  },
] as const;

for (const { engineId, modelId, prefix, rates } of variants) {
  const prompt = 'A bronze leaf turns in the wind.';
  const request = { modelId, prompt, durationSec: 4, resolution: '720p', ratio: '16:9', generateAudio: true };

  test(engineId + ' requires independent direct-provider activation and cannot fall back to Fal', (t) => {
    const before = { ...ENV };
    t.after(() => { Object.assign(ENV, before); });
    const sibling = variants.find(entry => entry.engineId !== engineId)!;
    Object.assign(ENV, {
      SEEDANCE_2_5_PROVIDER: 'byteplus_modelark', SEEDANCE_2_5_BYTEPLUS_ENABLED: 'true',
      [sibling.prefix + '_PROVIDER']: 'byteplus_modelark', [sibling.prefix + '_BYTEPLUS_ENABLED']: 'true',
      [prefix + '_BYTEPLUS_ENABLED']: 'false', [prefix + '_PROVIDER']: 'disabled',
      [prefix + '_BYTEPLUS_ADMIN_ONLY']: undefined,
      [prefix + '_BYTEPLUS_MODES']: 't2v,i2v,ref2v,v2v,extend',
    });
    assert.equal(isBytePlusSeedanceSubmissionEnabled(engineId), false);
    assert.equal(requiresBytePlusSeedanceEarlyGate(engineId), true);
    assert.equal(shouldRouteSeedanceEngineToBytePlus(engineId), true);
    assert.equal(isBytePlusSeedanceAdminOnly(engineId), true);
    assert.deepEqual(getBytePlusSeedanceAllowedModes(engineId), ['t2v', 'i2v', 'ref2v', 'v2v', 'extend']);
    Object.assign(ENV, { [prefix + '_BYTEPLUS_MODES']: 'v2v,extend' });
    assert.deepEqual(getBytePlusSeedanceAllowedModes(engineId), ['v2v', 'extend']);
    Object.assign(ENV, { [prefix + '_BYTEPLUS_ENABLED']: 'true' });
    assert.equal(isBytePlusSeedanceSubmissionEnabled(engineId), false);
    Object.assign(ENV, { [prefix + '_PROVIDER']: 'byteplus_modelark' });
    assert.equal(isBytePlusSeedanceSubmissionEnabled(engineId), true);
    const profile = requireBytePlusSeedanceProfile(engineId);
    assert.deepEqual(profile.resolutions, rates.map(([resolution]) => resolution));
    assert.deepEqual(profile.aspectRatios, ['16:9', '9:16']);
    assert.deepEqual(profile.durationOptions, Array.from({ length: 27 }, (_, i) => i + 4));
    assert.equal(profile.framesPerSecond, 24);
    assert.equal(resolveBytePlusSeedanceModelId(engineId, getBytePlusArkConfig()), modelId);
    assert.throws(() => resolveBytePlusSeedanceModelId(engineId, {
      ...getBytePlusArkConfig(), [profile.modelConfigKey]: sibling.modelId,
    }));
  });

  test(engineId + ' keeps Studio, MCP and mobile private through the admin-only trial and honors mode restrictions', t => {
    const before = { ...ENV };
    t.after(() => { Object.assign(ENV, before); });
    const entry = listFalEngines().find(model => model.id === engineId)!;
    // The complete app projection includes UI mode caps. Reconstitute these
    // from the authored entry only for the variant outside this release stage.
    const engine = getBaseEngines().find(model => model.id === engineId) ?? {
      ...entry.engine, modeCaps: Object.fromEntries(entry.modes.map(item => [item.mode, item.ui])),
    };
    const trial = { bytePlusEnabled: true, bytePlusApiKey: 'fixture-only', falApiKey: 'never-use-fal' };
    const check = (mode: typeof SEEDANCE_26_MODES[number]) =>
      resolveAgentGenerationModeExecutability(engine, mode, trial);
    Object.assign(ENV, {
      [prefix + '_PROVIDER']: 'byteplus_modelark', [prefix + '_BYTEPLUS_ENABLED']: 'true',
      [prefix + '_BYTEPLUS_ADMIN_ONLY']: 'true', [prefix + '_BYTEPLUS_MODES']: SEEDANCE_26_MODES.join(','),
    });
    const configured = applyBytePlusSeedanceRuntimeOptions(engine);
    assert.deepEqual(configured.modes, [...SEEDANCE_26_MODES]);
    assert.deepEqual(configured.resolutions, rates.map(([resolution]) => resolution));
    assert.equal(configured.modeCaps?.v2v?.durationPolicy, 'source_video');
    assert.equal(configured.modeCaps?.extend?.aspectRatio, undefined);
    const optional = configured.inputSchema!.optional!;
    assert.equal(optional.find(item => item.id === 'extension_source_videos')?.maxCount, 1);
    const standard = engineId === 'seedance-2-6';
    assert.equal(optional.find(item => item.id === 'video_urls')?.maxCount, standard ? 10 : 5);
    assert.equal(optional.find(item => item.id === 'audio_urls')?.maxCount, standard ? 10 : 5);
    assert.equal(optional.find(item => item.id === 'image_urls')?.maxCount, standard ? 30 : 10);
    assert.equal(optional.find(item => item.id === 'aspect_ratio')?.modes?.includes('i2v'), !standard);
    assert.equal(configured.inputSchema?.constraints?.ownedAssetModes?.includes('i2v'), standard);
    assert.deepEqual(configured.modeCaps?.i2v?.aspectRatio, standard ? undefined : ['16:9', '9:16']);
    assert.deepEqual(optional.find(item => item.id === 'image_urls')?.modes, ['ref2v', 'v2v']);
    assert.deepEqual(optional.find(item => item.id === 'end_image_url')?.modes, ['i2v']);
    assert.equal(optional.find(item => item.id === 'duration')?.values?.includes('auto'), false);
    for (const mode of SEEDANCE_26_MODES) {
      const freeOfMedia = mode === 't2v' || (!standard && mode === 'i2v');
      assert.equal(isEngineModeQuoteReady(configured, mode, undefined), freeOfMedia);
      assert.equal(isEngineModeQuoteReady(configured, mode, { ok: false }), freeOfMedia);
      assert.equal(isEngineModeQuoteReady(configured, mode, { ok: true }), true);
      assert.deepEqual(check(mode), { executable: false, reason: 'provider_admin_only' });
    }
    Object.assign(ENV, { [prefix + '_BYTEPLUS_ADMIN_ONLY']: 'false', [prefix + '_BYTEPLUS_MODES']: 'i2v,extend' });
    const limited = applyBytePlusSeedanceRuntimeOptions(engine);
    assert.deepEqual(limited.modes, ['i2v', 'extend']);
    assert.ok(limited.inputSchema?.optional?.every(field => !['video_urls', 'image_urls', 'audio_urls', 'video_url'].includes(field.id)));
    for (const mode of SEEDANCE_26_MODES) {
      assert.equal(check(mode).executable, mode === 'i2v' || mode === 'extend', mode);
    }
    assert.equal(resolveAgentGenerationModeExecutability(engine, 'extend', { ...trial, bytePlusApiKey: undefined }).executable, false);
    Object.assign(ENV, { [prefix + '_BYTEPLUS_ENABLED']: 'false' });
    assert.equal(check('extend').executable, false);
  });

  test(engineId + ' uses only the qualified request subset even if passed broader capabilities', () => {
    const initial = 'https://media.example.test/first.png';
    const last = 'https://media.example.test/last.png';
    const imageRequest = buildBytePlusSeedancePayload({ ...request, mode: 'i2v', imageUrl: initial, endImageUrl: last,
      ratio: '9:16', resolution: '1080p', durationSec: 30, generateAudio: false });
    assert.deepEqual(imageRequest.content, [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: initial }, role: 'first_frame' },
      { type: 'image_url', image_url: { url: last }, role: 'last_frame' },
    ]);
    assert.equal(imageRequest.duration, 30);
    const standard = engineId === 'seedance-2-6';
    assert.equal(imageRequest.ratio, standard ? 'adaptive' : '9:16');
    assert.equal(buildBytePlusSeedancePayload({ ...request, mode: 'i2v', imageUrl: initial }).ratio,
      standard ? 'adaptive' : '16:9');
    assert.equal(imageRequest.omni_reference_task_type, undefined);
    const audioOnly = buildBytePlusSeedancePayload({ ...request, mode: 'ref2v', referenceAudioUrls: ['https://media.example.test/a.wav'] });
    assert.equal(audioOnly.omni_reference_task_type, standard ? 'reference' : undefined);
    assert.equal(audioOnly.ratio, '16:9');
    for (const [field, count, ext] of [
      ['referenceImageUrls', standard ? 30 : 10, 'png'],
      ['referenceVideoUrls', standard ? 10 : 5, 'mp4'],
      ['referenceAudioUrls', standard ? 10 : 5, 'wav'],
    ] as const) {
      const urls = Array.from({ length: count }, (_, i) => 'https://media.example.test/' + i + '.' + ext);
      const full = buildBytePlusSeedancePayload({ ...request, mode: 'ref2v', [field]: urls });
      assert.equal(full.content.length, count + 1);
      assert.throws(() => buildBytePlusSeedancePayload({ ...request, mode: 'ref2v',
        [field]: [...urls, 'https://media.example.test/extra.' + ext] }), /reference limit/);
    }
    assert.equal(imageRequest.generate_audio, false);
    const invalid: Partial<Parameters<typeof buildBytePlusSeedancePayload>[0]>[] = [
      { resolution: '480p', allowedResolutions: ['480p'] },
      { durationSec: 3 }, { durationSec: 31, allowedDurationOptions: [31] }, { durationSec: 4.5 },
      { durationOption: 'auto' }, { ratio: 'auto' }, { ratio: '4:3', allowedAspectRatios: ['4:3'] },
      { mode: 'ref2v', allowedModes: ['t2v'], referenceImageUrls: [initial] },
      { mode: 'ref2v' }, { mode: 'v2v' }, { mode: 'extend' },
      { mode: 'ref2v', imageUrl: initial, referenceImageUrls: [initial] },
      { mode: 'i2v', imageUrl: initial, referenceImageUrls: [last] },
      { mode: 'extend', referenceVideoUrls: ['a.mp4', 'b.mp4'] },
      { mode: 'extend', referenceVideoUrls: ['a.mp4'], referenceAudioUrls: ['a.mp3'] },
      { mode: 'v2v', referenceVideoUrls: ['a.mp4', 'a.mp4'] },
      { transport: 'las' }, { outputFormat: 'mov' }, { mode: 'i2v' },
      { referenceAudioUrls: ['https://media.example.test/example.wav'] }, { seed: 1 }, { cameraFixed: true },
    ];
    if (engineId === 'seedance-2-6-flash') invalid.push({ resolution: '4k', allowedResolutions: ['4k'] });
    for (const options of invalid) assert.throws(() => buildBytePlusSeedancePayload({ ...request, ...options }), JSON.stringify(options));
    assert.throws(() => buildSeedance25DraftRequest({ ...request, resolution: '480p' }));
    assert.throws(() => buildSeedance25FinalRequest({ modelId, draftProviderTaskId: 'draft-id' }));
    const options = { engineId, durationSec: 4, requestedResolution: '720p', aspectRatio: '16:9' };
    assert.equal(normalizeBytePlusOptions(options).ok, true);
    for (const workflowStep of ['draft', 'final'] as const) {
      const invalid = normalizeBytePlusOptions({ ...options, workflowStep });
      assert.equal(invalid.ok, false);
      if (!invalid.ok) assert.match(String(invalid.body.message), /Draft and final workflows/);
    }
    assert.equal(normalizeBytePlusOptions({ ...options, mode: 'v2v' }).ok, true);
    assert.equal(normalizeBytePlusOptions({ ...options, durationOption: 'auto' }).ok, false);
    assert.equal(normalizeBytePlusOptions({ ...options, requestedResolution: '480p' }).ok, false);
    assert.equal(normalizeBytePlusOptions({ ...options, requestedResolution: 'auto' }).ok, false);
    assert.equal(normalizeBytePlusOptions({ ...options, aspectRatio: 'auto' }).ok, false);
  });

  test(engineId + ' uses dated ModelArk LIST per 1,000 tokens and the published 5s input plateau without contract discounts', () => {
    const profile = requireBytePlusSeedanceProfile(engineId).pricingProfileKey;
    for (const [resolution, noVideo, withVideo] of rates) {
      assert.equal(buildBytePlusSeedancePayload({ ...request, resolution }).resolution, resolution);
      for (const [billingInputType, rate] of [['no_video_input', noVideo], ['video_input', withVideo]] as const) {
        const list = getBytePlusVideoListRate({ profile, resolution, billingInputType });
        assert.equal(list.unitPriceUsdPer1kTokens, rate);
        assert.equal(list.source.checkedAt, '2026-12-18');
        assert.equal(list.promotion, null);
        assert.equal(list.effectiveUnitPriceUsdPer1kTokens, null);
        assert.equal(bytePlusNormalListCost({ engineId, resolution, billingInputType, videoTokens: 100_000 })?.amountUsd,
          Number((rate * 100).toFixed(6)));
        const estimate = estimateBytePlusBillableTokens({ engineId, resolution, durationSec: 5, aspectRatio: '16:9',
          billingInputType, inputVideoDurationSec: 4 });
        assert.equal(estimate?.tokenCount, billingInputType === 'video_input' ?
          ({ '720p': 194_400, '1080p': 437_400, '4k': 1_749_600 })[resolution] :
          ({ '720p': 108_000, '1080p': 243_000, '4k': 972_000 })[resolution]);
      }
    }
    assert.throws(() => getBytePlusVideoListRate({ profile, resolution: '480p', billingInputType: 'no_video_input' }));
    assert.throws(() => expectedBytePlusTokens({ engine_id: engineId, duration_sec: 5,
      settings_snapshot: { core: { resolution: '480p' } } }));
    if (engineId === 'seedance-2-6-flash') {
      assert.throws(() => getBytePlusVideoListRate({ profile, resolution: '4k', billingInputType: 'no_video_input' }));
    }
  });

  test(engineId + ' estimates only verified input runtime and keeps source warnings localized', () => {
    const core = { resolution:'720p', aspectRatio:'16:9' };
    const tokens = (settings: Record<string, unknown>) => expectedBytePlusTokens({
      engine_id:engineId, duration_sec:5, settings_snapshot:{core, ...settings},
    });
    assert.equal(tokens({inputMode:'t2v'}),108_000);
    assert.equal(tokens({inputMode:'ref2v',refs:{referenceImages:['a.jpg']}}),108_000);
    for (const inputMode of ['v2v','extend','ref2v']) {
      const job = {inputMode, refs:{videoUrls:['filmed.mp4']}};
      assert.equal(tokens({...job,byteplusInputVideoDurationSec:7.25}),264_600);
      assert.throws(() => tokens(job));
      assert.throws(() => tokens({...job,byteplusInputVideoDurationSec:1.75}));
      assert.equal(videoWorkflowNotices(engineId,inputMode,'fr')[0]?.code,'seedance_recognizable_people');
    }
    assert.match(getSeedanceReferenceValidationMessage({engineId,locale:'fr',field:'video_urls',
      error:'MEDIA_COMBINED_DURATION_EXCEEDED', durationSec:32}) ?? '', /30 secondes/);
  });

  for (const mode of ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'] as const) {
    test(engineId + ' submits and polls a simulated ' + mode + ' task and records its LIST cost', async (t) => {
      const before = { ...ENV };
      t.after(() => { Object.assign(ENV, before); });
      Object.assign(ENV, {
        BYTEPLUS_ARK_ENABLED: 'true', [prefix + '_BYTEPLUS_ENABLED']: 'true',
        [prefix + '_PROVIDER']: 'byteplus_modelark', [prefix + '_BYTEPLUS_MODES']: mode,
      });
      const initialImageUrl = mode === 'i2v' ? 'https://media.example.test/first.png' : null;
      const endImageUrl = mode === 'i2v' ? 'https://media.example.test/last.png' : null;
      const aspectRatio = mode === 'i2v' ? '9:16' : '16:9';
      const source = mode === 'v2v' || mode === 'extend';
      const videoUrls = source || mode === 'ref2v' ? ['https://media.example.test/clip.mp4'] : [];
      const normalizedReferenceImages = mode === 'ref2v' ? ['https://media.example.test/look.jpg'] : [];
      const audioUrls = mode === 'ref2v' ? ['https://media.example.test/rhythm.wav'] : [];
      const text = mode === 'v2v' ? 'Edit Video 1 according to this instruction: ' + prompt
        : mode === 'extend' ? 'Extend or continue Video 1 according to this instruction: ' + prompt : prompt;
      const content = [
        { type: 'text', text },
        ...normalizedReferenceImages.map(url => ({ type: 'image_url', image_url: { url }, role: 'reference_image' })),
        ...videoUrls.map(url => ({ type: 'video_url', video_url: { url }, role: 'reference_video' })),
        ...audioUrls.map(url => ({ type: 'audio_url', audio_url: { url }, role: 'reference_audio' })),
        ...(mode === 'i2v' ? [
          { type: 'image_url', image_url: { url: initialImageUrl }, role: 'first_frame' },
          { type: 'image_url', image_url: { url: endImageUrl }, role: 'last_frame' },
        ] : []),
      ];
      const baseUrl = 'https://ark.example.test/api/v3';
      const tasks = baseUrl + '/contents/generations/tasks';
      const taskId = 'cgt-test-26';
      const calls: string[] = [];
      t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
        calls.push(init.method + ' ' + url);
        if (init.method === 'POST') {
          assert.deepEqual(JSON.parse(String(init.body)), {
            model: modelId, content, resolution: '720p',
            ratio: source || (mode === 'i2v' && engineId === 'seedance-2-6') ? 'adaptive' : aspectRatio,
            ...(engineId !== 'seedance-2-6' || mode === 't2v' || mode === 'i2v' ? {} : {
              omni_reference_task_type: mode === 'ref2v' ? 'reference' : mode === 'v2v' ? 'edit' : 'extend',
            }),
            duration: mode === 'v2v' ? -1 : 4, generate_audio: true, watermark: false,
          });
          return Response.json({ id: taskId });
        }
        return Response.json({ id: taskId, status: 'succeeded', content: { video_url: 'https://provider.example.test/output.mp4' },
          ...(mode === 't2v' ? { usage: { completion_tokens: 90_000, total_tokens: 92_000 } } : {}) });
      });
      const client = new BytePlusModelArkClient({ apiKey: 'offline-only', baseUrl });
      const transport = resolveBytePlusTransport(engineId, mode);
      assert.equal(transport, 'modelark');
      let persisted: unknown[] = [];
      const task = await submitBytePlusGenerateTask({
        jobId: 'job-test-26', userId: 'user-test', engineId, engineLabel: engineId, prompt, durationSec: 4, mode,
        initialImageUrl, endImageUrl, normalizedReferenceImages, videoUrls, audioUrls,
        resolvedAudioUrl: null, effectiveResolution: '720p', aspectRatio, audioEnabled: true, placeholderThumb: '',
        pricing: { currency: 'USD', totalCents: 0, subtotalBeforeDiscountCents: 0, addons: [],
          base: { seconds: 4, rate: 0, amountCents: 0 }, margin: { amountCents: 0 } },
        paymentStatus: 'paid_wallet', paymentMode: 'wallet', pendingReceipt: null, walletChargeReserved: false,
        batchId: null, groupId: null, iterationIndex: 0, iterationCount: 1, renderIds: null, heroRenderId: null, localKey: null,
        deps: {
          getBytePlusModelArkClientFn: (selected) => { assert.equal(selected, 'modelark'); return client; },
          queryFn: async (_sql, params) => { persisted = params ?? []; return []; },
        },
      });
      assert.equal(task.ok, true);
      assert.equal(task.body.status, 'queued');
      assert.deepEqual(persisted.slice(4), ['byteplus_modelark', taskId, 'modelark']);
      // Accepted jobs must remain recoverable after new submissions have been disabled.
      Object.assign(ENV, { [prefix + '_BYTEPLUS_ENABLED']: 'false' });
      const job = {
        engine_id: engineId, job_id: 'job-test-26', user_id: 'user-test', provider_job_id: persisted[5],
        settings_snapshot: { byteplusTransport: persisted[6], inputMode: mode, core: { resolution: '720p', aspectRatio },
          byteplusInputVideoDurationSec: videoUrls.length ? 4 : undefined,
          refs: { imageUrl: initialImageUrl, endImageUrl, videoUrls, referenceImages: normalizedReferenceImages, audioUrls } },
        duration_sec: 4, has_audio: true, status: 'queued', thumb_url: 'https://cdn.example.test/thumb.jpg',
        created_at: '2026-12-17T00:00:00Z', updated_at: '2026-12-17T00:00:00Z',
      };
      let cost: Record<string, unknown> = {};
      let projectedDimensions: unknown;
      let checkpoints = 0;
      const response = await runBytePlusPoll({ deps: {
        claimPollFn: allowGenerationPoll, nowFn: () => Date.parse('2026-12-17T00:00:30Z'),
        getBytePlusModelArkClientFn: (selected) => { assert.equal(selected, 'modelark'); return client; },
        queryFn: async <T>(sql: string, params?: unknown[]) => {
          if (sql.includes('FROM app_jobs')) return [job] as T[];
          if (sql.includes("SET status = 'processing'") && sql.includes('byteplusDurableOutput')) {
            checkpoints++;
            assert.equal(params?.[2], 'https://cdn.example.test/output.mp4');
            return [{ job_id:job.job_id }] as T[];
          }
          if (sql.includes("SET status = 'completed'")) {
            cost = JSON.parse(String(params?.[3]));
            return [{ job_id: job.job_id }] as T[];
          }
          return [];
        },
        ensureFastStartVideoFn: async (args) => {
          const url = 'https://cdn.example.test/output.mp4';
          args.onVideoMediaFacts?.({ source:'probe', version:1, probe:'ffprobe',
            original:{url,sha256:'a'.repeat(64),sizeBytes:20000}, durationSec:4.08, videoDurationSec:4.042,
            audioDurationSec:4.08, hasAudio:true, containerDurationSec:4.08 }, {width:1280,height:720});
          return url;
        },
        ensureJobThumbnailFn: async () => null,
        upsertLegacyJobOutputsFn: async row => {
          projectedDimensions = [row.video_width, row.video_height, row.duration_sec];
        },
        generateAndPersistJobPreviewVideoFn: async () => null,
        generateAndPersistJobKeyframesFn: async () => null,
        applyBytePlusTrialOutcomeSafelyFn: async () => undefined,
        recordBytePlusPollEventFn: async () => undefined,
      } });
      assert.equal((await response.json()).updates, 1);
      assert.deepEqual(calls, ['POST ' + tasks, 'GET ' + tasks + '/' + taskId]);
      assert.equal(checkpoints, mode === 'v2v' ? 2 : 0);
      assert.deepEqual(projectedDimensions, [1280,720,4.08]);
      assert.equal(cost.model, modelId);
      assert.equal(cost.byteplus_billing_input_type, videoUrls.length ? 'video_input' : 'no_video_input');
      if (mode === 't2v') {
        assert.equal(cost.provider_tokens, 90_000);
        assert.equal(cost.total_tokens, 92_000);
        assert.equal(cost.provider_cost_status, 'list_estimate_from_provider_usage');
        assert.equal(cost.provider_cost_usd_list, engineId === 'seedance-2-6' ? 1.053 : 0.423);
      } else if (mode === 'i2v') {
        assert.equal(cost.input_type, 'first_last_frame');
        assert.equal(cost.provider_tokens, 86_400);
        assert.equal(cost.provider_cost_status, 'list_estimate_from_dimensions');
        assert.equal(cost.provider_cost_usd_list, engineId === 'seedance-2-6' ? 1.01088 : 0.40608);
      } else {
        assert.equal(cost.input_type, { ref2v: 'reference_generation', v2v: 'video_edit', extend: 'video_extension' }[mode]);
        assert.equal(cost.provider_tokens, 172_800);
        assert.equal(cost.provider_cost_usd_list, engineId === 'seedance-2-6' ? 1.2096 : 0.48384);
      }
      assert.equal(cost.provider_cost_usd_effective, null);
      assert.equal(cost.provider_cost_usd_observed, null);
      assert.equal(cost.provider_list_rate_source, 'https://console.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing');
    });
  }
}
