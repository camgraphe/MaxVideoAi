import assert from 'node:assert/strict';
import test from 'node:test';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { getEngineSelectPromotionRank } from '../frontend/src/lib/engine-family-priority';
import { buildKlingV45FalRequest, getKlingV45ControlViolation } from '../frontend/src/lib/kling-v4-5-preview';
import { hasPickerLaunchBadge } from '../frontend/lib/model-picker-policy';
import { buildAssetFieldIdSet, type ReferenceAsset } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-assets';
import { coerceFormState, coerceFormStateForEngineChange } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-engine-helpers';
import { getLumaRay2GenerationContext, getStartRenderValidationMessage } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-generation-guards';
import { prepareGenerationInputs, workspaceKlingSubjectsActive } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-generation-inputs';
import { buildWorkspaceGeneratePayload } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-generation-payload';
import { resolveWorkspaceRequestParams } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-hydration';
import { summarizeWorkspaceInputSchema } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-input-schema';
import { klingTakeCopy, klingTakeInputError } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-kling-v45';
import { prepareWorkspaceModelCandidate, type WorkspaceModelSetup } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-model-candidate';
import { buildWorkspacePickerOptions } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-model-picker';
import { buildWorkspacePreflightRequest } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-preflight-request';
import { getWorkspaceReferenceUploadStatus } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-reference-fields';
import { resolveWorkspaceComposerFacts, resolveWorkspaceWorkflow } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-workflow-projection';

const id = 'kling-v4-5-preview';
const engine = getFalEngineById(id)!.engine;
const selectedEngineId = engine.id;
const old = getFalEngineById('kling-v4')!.engine;
const read = (params: string) => resolveWorkspaceRequestParams(new URLSearchParams(params), '/app').requestedWorkflow;
const prompt = 'A courier vaults a barrier. Cut to the crowd reacting. A whistle sounds.';
function frame(fieldId: string): ReferenceAsset {
  const url = 'https://example.test/' + fieldId + '.jpg';
  return { id: fieldId, fieldId, kind: 'image', assetId: fieldId, url, previewUrl: url, status: 'ready',
    type: 'image/jpeg', size: 1024, width: 1440, height: 900, name: fieldId + '.jpg' };
}
const opening = frame('image_url');
const end = frame('end_image_url');
function setup(inputAssets: WorkspaceModelSetup['inputAssets'] = {}): WorkspaceModelSetup {
  return { form: coerceFormState(engine, 't2v', null), prompt, negativePrompt: '', inputAssets,
    multiPromptEnabled: false, multiPromptScenes: [], klingElements: [], shotType: 'customize', cfgScale: null, voiceIdsInput: '' };
}
function project(current: WorkspaceModelSetup) {
  const workflow = resolveWorkspaceWorkflow({ engine, ...current });
  const composer = resolveWorkspaceComposerFacts({ engine, ...current, workflow });
  const summary = summarizeWorkspaceInputSchema({ selectedEngine: engine, ...workflow, uiLocale: 'fr' });
  const lumaContext = getLumaRay2GenerationContext({ selectedEngineId, submissionMode: workflow.submissionMode, form: current.form });
  const extraInputFields = [...summary.promotedFields, ...summary.secondaryFields];
  const error = getStartRenderValidationMessage({ ...composer, ...workflow, ...current, lumaContext,
    audioUnsupportedMessage: 'unsupported', promptLength: current.prompt.length, selectedEngineLabel: engine.label,
    trimmedPrompt: current.prompt.trim(), trimmedNegativePrompt: '', inputSchemaSummary: summary, extraInputFields });
  const prepared = prepareGenerationInputs({ ...workflow, ...current, ...composer, selectedEngineId,
    inputSchema: engine.inputSchema, inputSchemaSummary: summary, extraInputFields,
    primaryAssetFieldIds: buildAssetFieldIdSet(summary.assetFields, item => item.role === 'primary'),
    referenceAssetFieldIds: buildAssetFieldIdSet(summary.assetFields, item => item.role === 'reference'),
    frameAssetFieldIds: buildAssetFieldIdSet(summary.assetFields, item => item.role === 'frame'),
    genericImageFieldIds: new Set<string>(), referenceAudioFieldIds: new Set<string>() });
  return { workflow, composer, summary, lumaContext, error, prepared };
}

test('Kling 4.5 defaults to a 10 s Draft and a previous model’s HD and shot plan cannot select a direct final', () => {
  const current = setup();
  assert.equal(current.form.durationSec, 10);
  assert.equal(current.form.resolution, '480p');
  assert.equal(current.form.audio, true);
  current.form = { ...coerceFormState(old, 't2v', null), resolution: '1080p', audio: false };
  current.multiPromptEnabled = true;
  current.klingElements = [{ id: 'old', frontal: { ...opening, kind: 'image' }, references: [], video: null }];
  const next = prepareWorkspaceModelCandidate({ current, engine, currentEngine: old, returnToCreate: true, locale: 'en' });
  assert.equal(next.setup.form.resolution, '480p');
  assert.equal(next.setup.form.audio, true);
  assert.equal(next.setup.multiPromptEnabled, false);
  assert.deepEqual(next.setup.klingElements, []);
  assert.ok(next.setup.parkedCreateReferences?.some(ref => ref.role === 'subject'));
  assert.equal(next.workflow.submissionMode, 't2v');
  const options = buildWorkspacePickerOptions({ engines: [old, engine], current, locale: 'fr', memberTier: 'Member' });
  assert.match(options[id].summary!, /Draft 480p/);
  assert.equal(options[id].request?.resolution, '480p');
  const direct = buildWorkspacePickerOptions({ engines: [old, engine], current, locale: 'fr', memberTier: 'Member',
    overrides: { resolution: '1080p' } });
  assert.equal(direct[id].request?.resolution, '1080p', 'an explicit picker scenario overrides the Draft default');
  const manual = { ...next.setup.form, resolution: '1080p', extraInputValues: { shot_type: 'legacy' } };
  const again = coerceFormStateForEngineChange(engine, 'i2v', manual);
  assert.equal(again.resolution, '1080p');
  assert.deepEqual(again.extraInputValues, {});
});

test('the published launch is featured without changing the saved model', () => {
  assert.equal(hasPickerLaunchBadge(id), true);
  assert.ok(getEngineSelectPromotionRank(id) < getEngineSelectPromotionRank(old.id));
});

test('direct links accept exactly the two resolutions and never override a job or public media recall', () => {
  for (const resolution of ['480p', '1080p']) assert.equal(read('engine=' + id + '&resolution=' + resolution)?.resolution, resolution);
  for (const params of ['engine=' + id + '&resolution=720p', 'engine=kling-v4&resolution=480p',
    'engine=' + id + '&resolution=480p&from=recipe', 'engine=' + id + '&resolution=1080p&job=old']) {
    assert.equal(read(params)?.resolution, undefined);
  }
  for (const locale of ['en', 'fr', 'es']) {
    assert.match(klingTakeCopy(locale).draft, /480p.*(?:time left|heure limite|hora límite).*1080p/);
    assert.doesNotMatch(klingTakeCopy(locale).draft, /(?:7|14) (?:days|jours|días)/);
    assert.match(klingTakeCopy(locale).direct, /1080p/);
  }
});

for (const count of [0, 1, 2]) {
  const mode = count ? 'i2v' : 't2v';
  test('the workspace quote and generation agree for ' + count + ' frames, both formats and every duration', () => {
    const current = setup({ ...(count ? { image_url: [opening] } : {}), ...(count === 2 ? { end_image_url: [end] } : {}) });
    const assetIds = [opening, end].slice(0, count).map(asset => asset.assetId);
    for (const resolution of ['480p', '1080p']) for (let seconds = 3; seconds <= 45; seconds++) {
      current.form = { ...current.form, durationSec: seconds, durationOption: String(seconds), resolution, aspectRatio: 'auto' };
      const { composer, workflow, summary, lumaContext, error, prepared } = project(current);
      assert.equal(workflow.submissionMode, mode);
      assert.equal(workflow.supportsAudioToggle, false);
      assert.equal(composer.multiPromptActive, false);
      assert.equal(workspaceKlingSubjectsActive({ selectedEngineId, ...workflow }), false);
      assert.deepEqual(summary.assetFields.map(row => row.field.id), ['image_url', 'end_image_url']);
      assert.equal(summary.assetFields[0].required, count > 0);
      assert.equal(summary.assetFields[1].required, false);
      assert.equal(error, null);
      assert.ok(prepared.ok, prepared.ok ? undefined : prepared.message);
      const preflight = buildWorkspacePreflightRequest({ ...workflow, ...composer, ...current, selectedEngine: engine, memberTier: 'Member' });
      const { payload } = buildWorkspaceGeneratePayload({ ...workflow, ...composer, ...current, ...prepared,
        selectedEngineId, inputSchema: engine.inputSchema, trimmedPrompt: prompt, trimmedNegativePrompt: '',
        paymentMode: 'wallet', supportsNegativePrompt: false, localKey: 'fixture', batchId: 'batch', iterationIndex: 0,
        iterationCount: 1, friendlyMessage: 'Test', lumaContext });
      for (const body of [preflight, payload]) {
        assert.equal(getKlingV45ControlViolation(mode, body), null);
        assert.equal(body.mode, mode);
        assert.equal(body.audio, true);
        assert.equal(body.durationSec, seconds);
        assert.equal(body.resolution, resolution);
        assert.equal(body.aspectRatio, count ? undefined : 'auto');
        assert.equal(body.fps, undefined);
        assert.deepEqual((body.inputs ?? []).map(input => input.assetId), assetIds);
      }
      const output = buildKlingV45FalRequest(payload as Parameters<typeof buildKlingV45FalRequest>[0]).requestBody;
      assert.deepEqual(output, { duration: seconds, resolution, prompt, ...(count ? { start_image_url: opening.url } : { aspect_ratio: 'auto' }),
        ...(count === 2 ? { end_image_url: end.url } : {}) });
    }
  });
}

test('empty or oversized prompts, partial frames and unsupported durations are blocked before submission', () => {
  assert.match(project({ ...setup(), prompt: ' ' }).error!, /prompt/i);
  const mixed = 'a'.repeat(26_000) + 'ñ'.repeat(11_000);
  assert.equal(project({ ...setup(), prompt: mixed }).error, null);
  assert.equal(project({ ...setup(), prompt: mixed + 'a' }).error, klingTakeCopy().prompt);
  assert.equal(klingTakeInputError(10, mixed + 'a', 'es'), klingTakeCopy('es').prompt);
  assert.equal(project(setup({ end_image_url: [end] })).prepared.ok, false);
  assert.equal(project(setup({ image_url: [opening, end] })).prepared.ok, false);
  for (const durationSec of [2, 4.5, 46, Number.NaN]) {
    const current = setup();
    current.form.durationSec = durationSec;
    assert.equal(project(current).prepared.ok, false);
  }
  const inputAssets = { image_url: [opening], end_image_url: [{ ...end, status: 'uploading' as const }] };
  assert.equal(getWorkspaceReferenceUploadStatus({ engine, mode: 'i2v', inputAssets, klingElements: [], supportsKlingV3Controls: false }), 'uploading');
});
