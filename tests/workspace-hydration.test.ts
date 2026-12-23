import assert from 'node:assert/strict';
import test from 'node:test';

import type { EngineCaps } from '../frontend/types/engines';
import { serializePendingRenders, type LocalRender } from '../frontend/app/(core)/(workspace)/app/_lib/render-persistence';
import {
  buildInitialWorkspaceFormState,
  buildPendingRenderHydrationState,
  parseStoredMultiPromptScenes,
  resolveWorkspaceRequestParams,
} from '../frontend/app/(core)/(workspace)/app/_lib/workspace-hydration';
import type { StoredFormState } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-form-state';
import { parseStoredForm } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-form-state';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { coerceFormState } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-engine-helpers';

function makeEngine(id: string, overrides: Partial<EngineCaps> = {}): EngineCaps {
  return {
    id,
    label: id,
    provider: 'test',
    status: 'live',
    latencyTier: 'standard',
    modes: ['t2v'],
    maxDurationSec: 12,
    resolutions: ['720p', '1080p'],
    aspectRatios: ['16:9', '1:1'],
    fps: [24, 30],
    audio: true,
    upscale4k: false,
    extend: false,
    motionControls: false,
    keyframes: false,
    params: {},
    inputLimits: {},
    updatedAt: '2026-05-06T00:00:00.000Z',
    ttlSec: 60,
    availability: 'available',
    ...overrides,
  } as EngineCaps;
}

test('workspace request params normalize aliases and preserve redirect target', () => {
  const params = new URLSearchParams('engine=pika-image-to-video&mode=i2v&job=%20job_123%20&from=vid_1');
  const result = resolveWorkspaceRequestParams(params, '/app');

  assert.equal(result.fromVideoId, 'vid_1');
  assert.equal(result.requestedJobId, 'job_123');
  assert.equal(result.resolvedRequestedEngineId, 'pika-text-to-video');
  assert.equal(result.requestedEngineToken, 'pikatexttovideo');
  assert.equal(result.requestedMode, 'i2v');
  assert.equal(result.loginRedirectTarget, '/app?engine=pika-image-to-video&mode=i2v&job=+job_123+&from=vid_1');
});
test('refresh restores explicit video operations instead of the model default', () => {
  for (const { engine } of listFalEngines()) for (const operation of Object.values(engine.operationCaps ?? {})) {
    if (!operation) continue;
    const stored = { ...coerceFormState(engine, operation.mode, null), operation: operation.operation,
      extraInputValues: { keep_audio: false } };
    const result = buildInitialWorkspaceFormState({ engines: [engine],
      storedFormRaw: parseStoredForm(JSON.stringify(stored)), effectiveRequestedEngineId: null,
      effectiveRequestedEngineToken: '', effectiveRequestedMode: null });
    assert.equal(result.form?.operation, operation.operation, `${engine.id}/${operation.operation}`);
    assert.deepEqual(result.form?.extraInputValues, { keep_audio: false });
  }
});

test('engineId model links retain an explicit model through guest request parsing and form hydration', () => {
  const request = resolveWorkspaceRequestParams(new URLSearchParams('engineId=seedance-2-5'), '/app');
  assert.equal(request.requestedEngineId, 'seedance-2-5');
  assert.equal(request.resolvedRequestedEngineId, 'seedance-2-5');
  assert.equal(request.loginRedirectTarget, '/app?engineId=seedance-2-5');
  const state = buildInitialWorkspaceFormState({
    engines: [makeEngine('wan-3-prime'), makeEngine('seedance-2-5')],
    storedFormRaw: null,
    effectiveRequestedEngineId: request.resolvedRequestedEngineId,
    effectiveRequestedEngineToken: request.requestedEngineToken,
    effectiveRequestedMode: request.requestedMode,
  });
  assert.equal(state.form?.engineId, 'seedance-2-5', 'the explicit model wins over the default engine');
});

test('workflow requests retain the gallery token independently of incidental query parameters', () => {
  const first = resolveWorkspaceRequestParams(new URLSearchParams('engine=wan-3&mode=extend&media=one'), '/app');
  const reordered = resolveWorkspaceRequestParams(new URLSearchParams('media=one&mode=EXTEND&engine=wan-3&panel=recent'), '/app');
  assert.deepEqual(first.requestedWorkflow, { engineToken: 'wan3', mode: 'extend', mediaToken: 'one' });
  assert.deepEqual(reordered.requestedWorkflow, first.requestedWorkflow);
  for (const query of ['mode=extend', 'engine=wan-3', 'engine=wan-3&mode=invalid']) {
    assert.equal(resolveWorkspaceRequestParams(new URLSearchParams(query), '/app').requestedWorkflow, null);
  }
});

test('engine retains priority over engineId, while a blank engine permits the alias', () => {
  const canonical = resolveWorkspaceRequestParams(new URLSearchParams('engine=wan-3&engineId=seedance-2-5'), '/app');
  assert.equal(canonical.requestedEngineId, 'wan-3');
  const alias = resolveWorkspaceRequestParams(new URLSearchParams('engine=%20&engineId=pika-image-to-video'), '/app');
  assert.equal(alias.requestedEngineId, 'pika-image-to-video');
  assert.equal(alias.resolvedRequestedEngineId, 'pika-text-to-video');
});

test('stored multi-prompt scenes are sanitized with stable fallback', () => {
  const scenes = parseStoredMultiPromptScenes(
    JSON.stringify([
      { prompt: 'Opening shot', duration: 4.6 },
      { id: 'scene_existing', prompt: '', duration: 0 },
    ]),
    (prefix) => `${prefix}_generated`,
    () => ({ id: 'fallback', prompt: '', duration: 5 })
  );

  assert.deepEqual(scenes, [{ id: 'scene_generated', prompt: 'Opening shot', duration: 5 }]);
  assert.deepEqual(
    parseStoredMultiPromptScenes('not json', () => 'unused', () => ({ id: 'fallback', prompt: '', duration: 5 })),
    [{ id: 'fallback', prompt: '', duration: 5 }]
  );
});

test('initial workspace form applies requested engine while preserving stored draft metadata', () => {
  const stored: StoredFormState = {
    engineId: 'seedance-2-0',
    mode: 't2v',
    durationSec: 9,
    resolution: '1080p',
    aspectRatio: '1:1',
    fps: 30,
    iterations: 2,
    audio: false,
    extraInputValues: { camera: 'locked' },
  };
  const result = buildInitialWorkspaceFormState({
    engines: [
      makeEngine('seedance-2-0'),
      makeEngine('kling-3-pro', { modes: ['i2v', 't2v'], providerMeta: { modelSlug: 'kling-3-pro' } }),
    ],
    storedFormRaw: stored,
    effectiveRequestedEngineId: 'kling-3-pro',
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: 'i2v',
  });

  assert.equal(result.preserveStoredDraft, true);
  assert.equal(result.hasStoredForm, true);
  assert.equal(result.form?.engineId, 'kling-3-pro');
  assert.equal(result.form?.mode, 'i2v');
  assert.equal(result.form?.durationSec, 9);
  assert.equal(result.formToPersist?.engineId, 'kling-3-pro');
  assert.deepEqual(result.debugEngineOverride, {
    from: 'seedance-2-0',
    to: 'kling-3-pro',
    preserveStoredDraft: true,
  });
});

test('requested Seedance 2.5 starts with its audio default instead of the previous engine choice', () => {
  const stored: StoredFormState = {
    engineId: 'seedance-2-0',
    mode: 't2v',
    durationSec: 9,
    resolution: '720p',
    aspectRatio: '16:9',
    fps: 24,
    iterations: 1,
    audio: false,
    extraInputValues: {},
  };
  const seedance25 = makeEngine('seedance-2-5', {
    inputSchema: {
      required: [],
      optional: [
        {
          id: 'generate_audio',
          type: 'boolean',
          label: 'Audio',
          default: true,
        },
      ],
    },
  });

  const result = buildInitialWorkspaceFormState({
    engines: [makeEngine('seedance-2-0'), seedance25],
    storedFormRaw: stored,
    effectiveRequestedEngineId: 'seedance-2-5',
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: 't2v',
  });

  assert.equal(result.form?.engineId, 'seedance-2-5');
  assert.equal(result.form?.audio, true);
});

test('initial workspace form defaults Luma Ray 3.2 engine requests to modify video', () => {
  const stored: StoredFormState = {
    engineId: 'seedance-2-0',
    mode: 't2v',
    durationSec: 5,
    resolution: '720p',
    aspectRatio: '16:9',
    fps: 24,
    iterations: 1,
    audio: false,
    extraInputValues: {},
  };
  const ray32 = makeEngine('luma-ray-3-2', {
    modes: ['t2v', 'i2v', 'v2v', 'reframe'],
    audio: false,
  });

  const implicitResult = buildInitialWorkspaceFormState({
    engines: [makeEngine('seedance-2-0'), ray32],
    storedFormRaw: stored,
    effectiveRequestedEngineId: 'luma-ray-3-2',
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: null,
  });

  assert.equal(implicitResult.form?.engineId, 'luma-ray-3-2');
  assert.equal(implicitResult.form?.mode, 'v2v');

  const explicitResult = buildInitialWorkspaceFormState({
    engines: [makeEngine('seedance-2-0'), ray32],
    storedFormRaw: stored,
    effectiveRequestedEngineId: 'luma-ray-3-2',
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: 't2v',
  });

  assert.equal(explicitResult.form?.mode, 't2v');
});

test('pending render hydration derives active group and batch hero state', () => {
  const render: LocalRender = {
    localKey: 'local_1',
    batchId: 'batch_1',
    iterationIndex: 0,
    iterationCount: 2,
    id: 'job_1',
    jobId: 'job_1',
    engineId: 'seedance-2-0',
    engineLabel: 'Seedance 2.0',
    createdAt: '2026-05-06T00:00:00.000Z',
    aspectRatio: '16:9',
    durationSec: 5,
    prompt: 'Test',
    progress: 40,
    message: 'Pending',
    status: 'pending',
    startedAt: 1,
    minReadyAt: 1,
    groupId: 'group_1',
  };
  const state = buildPendingRenderHydrationState(serializePendingRenders([render]));

  assert.equal(state.pendingRenders.length, 1);
  assert.deepEqual(state.batchHeroes, { batch_1: 'local_1' });
  assert.equal(state.activeBatchId, 'batch_1');
  assert.equal(state.activeGroupId, 'group_1');
  assert.equal(typeof state.serialized, 'string');
});

test('archived engine in a saved draft or incoming link is preserved until explicit model choice', () => {
  const engines = [makeEngine('seedance-2-5')];
  for (const requested of [null, 'sora-2-pro']) {
    const result = buildInitialWorkspaceFormState({
      engines,
      storedFormRaw: { engineId: 'sora-2', mode: 't2v', durationSec: 8 } as StoredFormState,
      effectiveRequestedEngineId: requested,
      effectiveRequestedEngineToken: requested ? 'sora2pro' : '',
      effectiveRequestedMode: null,
    });
    assert.equal(result.form?.engineId, requested ?? 'sora-2');
  }
});

test('saved Seedance 1.5 settings keep their recorded model instead of silently choosing Mini or Fast', () => {
  const result = buildInitialWorkspaceFormState({
    engines: [makeEngine('seedance-2-0-mini'), makeEngine('seedance-2-0-fast')],
    storedFormRaw: { engineId: 'seedance-1-5-pro', mode: 't2v', durationSec: 8 } as StoredFormState,
    effectiveRequestedEngineId: null,
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: null,
  });
  assert.equal(result.form?.engineId, 'seedance-1-5-pro');
});


test('a fresh workspace uses the server Starter model before the gallery feed arrives', () => {
  const result = buildInitialWorkspaceFormState({
    engines: [makeEngine('seedance-2-5'), makeEngine('wan-3-prime')],
    storedFormRaw: null,
    effectiveRequestedEngineId: null,
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: null,
    preferredDefaultEngineId: 'wan-3-prime',
  });
  assert.equal(result.form?.engineId, 'wan-3-prime');
  assert.equal(result.hasStoredForm, false, 'an initial preference is not a restored draft');
  assert.equal(result.preserveStoredDraft, false);
});

test('a Starter default never overrides stored forms or explicit models and falls back when the preferred model is absent', () => {
  const defaults = {
    engines: [makeEngine('seedance-2-5'), makeEngine('wan-3-prime')],
    storedFormRaw: null,
    effectiveRequestedEngineId: null,
    effectiveRequestedEngineToken: '',
    effectiveRequestedMode: null,
    preferredDefaultEngineId: 'wan-3-prime',
  };
  const stored = buildInitialWorkspaceFormState({
    ...defaults, storedFormRaw: { engineId: 'seedance-2-5', mode: 't2v', durationSec: 7 } as StoredFormState,
  });
  assert.equal(stored.form?.engineId, 'seedance-2-5');
  assert.equal(stored.form?.durationSec, 7);
  assert.equal(stored.hasStoredForm, true);
  assert.equal(buildInitialWorkspaceFormState({ ...defaults, effectiveRequestedEngineId: 'seedance-2-5' }).form?.engineId, 'seedance-2-5');
  assert.equal(buildInitialWorkspaceFormState({ ...defaults, preferredDefaultEngineId: 'missing-engine' }).form?.engineId, 'seedance-2-5');
});

test('fresh Kling 4.5 links start at the advertised 10 s Draft price before and after the catalogue loads', () => {
  const engineId = 'kling-v4-5-preview';
  const engine = listFalEngines().find(entry => entry.engine.id === engineId)!.engine;
  const defaults = coerceFormState(engine, 't2v', null);
  assert.equal(defaults.durationSec, 10);
  assert.equal(defaults.resolution, '480p');
  for (const mode of ['t2v', 'i2v'] as const) {
    const request = {
      effectiveRequestedEngineId: engineId, effectiveRequestedEngineToken: engineId, effectiveRequestedMode: mode,
    };
    for (const engines of [[], [engine]]) {
      const initial = buildInitialWorkspaceFormState({ ...request, engines, storedFormRaw: null });
      assert.equal(initial.form?.mode, mode);
      assert.equal(initial.form?.durationSec, defaults.durationSec);
      assert.equal(Number(initial.form?.durationOption), defaults.durationSec);
      assert.equal(initial.form?.resolution, defaults.resolution);
      assert.equal(initial.form?.audio, true);
      assert.deepEqual(initial.formToPersist, initial.form);
    }
    const restored = buildInitialWorkspaceFormState({
      ...request, engines: [engine],
      storedFormRaw: { ...defaults, mode, durationSec: 16, durationOption: '16', resolution: '1080p' },
    });
    assert.equal(restored.form?.durationSec, 16);
    assert.equal(restored.form?.resolution, '1080p');
  }
});
