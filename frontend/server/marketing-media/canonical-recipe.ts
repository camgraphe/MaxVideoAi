import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { getFalEngineById } from '@/config/falEngines';
import type { QueryExecutor } from '@/lib/db';
import { readGeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { MAGI_2_ID } from '@/lib/magi-2';
import { resolveActiveVideoInputField, VIDEO_MEDIA_FIELD_CANDIDATES as fields } from '@/lib/video-input-schema';
import { normalizeGenerationRequest, stableJson } from '@/server/agent-api/generation-normalization';
import type { CanonicalGenerationRequest, CanonicalGenerationReference } from '@/server/agent-api/generation-types';
import { resolveSupportedReferenceMedia } from '@/server/agent-api/reference-media-policy';
import { validReferenceMediaUrl } from '@/server/asset-url-policy';
import { recordedVideoSettings } from '../recorded-video-settings';

type Fields = Record<string, unknown>;
export type ReferenceAsset = {
  id: string; user_id: string; public_id: string; url: string; kind: string; mime_type: string;
};

/** Admin only. Include this selection in both source fingerprints, including the final locked read. */
export async function readReferenceAssets(owner: unknown, references: unknown, db: QueryExecutor) {
  if (typeof owner !== 'string' || !owner || !Array.isArray(references) || !references.length || references.length > 64)
    return [];
  const ids = references.flatMap(ref => ref?.kind === 'asset' && typeof ref.assetId === 'string' ? [ref.assetId] : []);
  if (ids.length !== references.length) return [];
  return db.query<ReferenceAsset>(
    `SELECT id, user_id, public_id, url, kind, mime_type FROM media_assets
     WHERE user_id=$1 AND public_id=ANY($2::text[]) AND status='ready' AND deleted_at IS NULL
     ORDER BY public_id, id`, [owner, ids],
  );
}

function candidates(role: CanonicalGenerationReference['role'], kind: string, mode: string) {
  switch (role) {
    case 'first_frame':
      if (kind !== 'image') return [];
      if (mode === 'i2v') return ['start_image_url', 'image_url', 'first_frame_url'];
      if (mode === 'v2v') return ['start_image_url'];
      if (mode === 'a2v') return ['image_url'];
      return mode === 'fl2v' || mode === 'ref2v' ? fields.firstFrame : [];
    case 'last_frame':
      if (kind !== 'image') return [];
      if (mode === 'i2v') return ['end_image_url', 'last_frame_url'];
      return mode === 'fl2v' ? fields.lastFrame : [];
    case 'source':
      if (kind === 'image' && mode === 'i2v') return ['start_image_url', 'image_url', 'first_frame_url'];
      if (kind === 'video' && mode === 'v2v') return ['video_url'];
      if (kind === 'video' && mode === 'extend') return ['extension_source_videos', 'video_urls', 'video_url'];
      if (kind === 'audio' && mode === 'a2v') return fields.sourceAudio;
      return [];
    case 'reference':
      if (mode === 'i2v' && kind === 'audio') return ['target_audio_url'];
      if (mode === 'extend' && kind === 'video') return ['reference_video_urls'];
      if (mode === 'r2v') return kind === 'video' ? ['video_urls'] : [];
      if (mode !== 'ref2v' && mode !== 'v2v' && mode !== 'extend') return [];
      return kind === 'image' ? fields.referenceImage : kind === 'video' ? fields.referenceVideo : fields.referenceAudio;
    default: return [];
  }
}

function ownedAsset(assetId: string, assets: ReferenceAsset[], owner: unknown) {
  const matches = assets.filter(asset => asset.public_id === assetId && asset.user_id === owner);
  const asset = matches[0];
  if (matches.length !== 1 || !validReferenceMediaUrl(asset.url) || new URL(asset.url).search) return null;
  const media = resolveSupportedReferenceMedia(asset.kind, asset.mime_type);
  return media && { ...media, url: asset.url };
}

function recipeReferences(request: CanonicalGenerationRequest, assets: ReferenceAsset[], owner: unknown) {
  const { mode, references } = request;
  if (mode === 't2v') return references.length ? null : {};
  if (!references.length || mode === 'i2v_standard' || mode === 't2i' || mode === 'i2i') return null;
  const inputSchema = getFalEngineById(request.engineId)?.engine.inputSchema;
  const count = (role: CanonicalGenerationReference['role']) => references.filter(ref => ref.role === role).length;
  const starts = count('first_frame') + count('source');
  const alternatives = inputSchema?.constraints?.atLeastOneReferenceField;
  if (mode === 'fl2v' && (count('first_frame') !== 1 || count('last_frame') !== 1)) return null;
  if (mode === 'i2v' && starts !== 1 && !(starts === 0 && count('last_frame') === 1 &&
    Array.isArray(alternatives) && alternatives.includes('end_image_url'))) return null;
  if ((mode === 'v2v' || mode === 'a2v') && count('source') !== 1) return null;
  if (mode === 'extend' && (count('source') < 1 || count('source') > 3)) return null;
  const inputs: { kind: string; slotId: string; url: string }[] = [];
  for (const ref of references) {
    if (ref.kind !== 'asset') return null;
    const media = ownedAsset(ref.assetId, assets, owner);
    if (!media || (ref.mediaKind && ref.mediaKind !== media.kind)) return null;
    const field = resolveActiveVideoInputField({ inputSchema, mode, type: media.kind,
      candidateFieldIds: candidates(ref.role, media.kind, mode) });
    if (!field || (ref.fieldId && ref.fieldId !== field.id)) return null;
    if (field.maxCount && inputs.filter(input => input.slotId === field.id).length >= field.maxCount) return null;
    inputs.push({ kind: media.kind, slotId: field.id, url: media.url });
  }
  return { inputs };
}

// A native final sends only a Draft task to ModelArk. Its saved workspace inputs must
// independently describe a complete new generation, with no inherited provider state.
const inputImage = z.object({
  assetId: z.string().regex(/^ma_[a-zA-Z0-9_-]+$/), kind: z.literal('image'), slotId: z.literal('image_urls'),
  url: z.string(), name: z.string(), type: z.string(), size: z.number().int().positive(),
  width: z.number().int().positive(), height: z.number().int().positive(),
}).strict();
const finalControls = z.object({
  durationSec: z.number().int().min(4).max(30), audio: z.boolean(), resolution: z.literal('1080p'),
  aspectRatio: z.string(), fps: z.literal(24),
}).strict();
const seedanceFinal = z.object({
  schemaVersion: z.literal(1), surface: z.literal('video'), engineId: z.literal('seedance-2-5'),
  mode: z.literal('ref2v'), inputMode: z.literal('ref2v'), engineLabel: z.string(), outputCount: z.literal(1),
  prompt: z.string().min(1), negativePrompt: z.null(), settings: finalControls, references: z.array(z.never()).length(0),
  core: finalControls.extend({ durationOption: z.null(), iterationCount: z.literal(1), numFrames: z.null() }),
  advanced: z.object({
    cfgScale: z.null(), loop: z.null(), shotType: z.null(), seed: z.null(), cameraFixed: z.null(),
    safetyChecker: z.null(), voiceIds: z.null(), voiceControl: z.null(), multiPrompt: z.null(), extraInputValues: z.null(),
  }).strict(),
  refs: z.object({
    inputs: z.array(inputImage).length(2), referenceImages: z.array(z.string()).length(2),
    imageUrl: z.null(), audioUrl: z.null(), videoUrls: z.null(), elements: z.null(),
    firstFrameUrl: z.null(), lastFrameUrl: z.null(), endImageUrl: z.null(),
  }).strict(),
  seedanceWorkflow: z.object({
    step: z.literal('final'), draftJobId: z.string().min(1).max(255), mediaFacts: z.unknown(),
  }).strict(),
  meta: z.object({ memberTier: z.string().nullable() }).strict(),
  byteplusInputVideoDurationSec: z.literal(0), byteplusTransport: z.literal('modelark'),
  byteplusDurableOutput: z.object({ providerJobId: z.string().min(1), videoUrl: z.string(), videoMediaFacts: z.unknown() }),
}).strict();

/** Repeated under the publication lock, including the completed owner link and current library assets. */
export async function readSeedanceFinalBindings(job: Fields, saved: Fields, db: QueryExecutor, lock = false) {
  const parsed = seedanceFinal.safeParse(saved);
  if (!parsed.success || job.engine_id !== parsed.data.engineId || job.provider !== 'byteplus_modelark') return null;
  const { seedanceWorkflow, core, advanced, refs } = parsed.data;
  const links = await db.query<{ draft_job_id: string }>(
    `SELECT d.draft_job_id FROM seedance_draft_links d
     JOIN app_jobs j ON j.job_id=d.draft_job_id AND j.user_id=d.user_id AND j.provider_job_id=d.provider_task_id
     WHERE d.user_id=$1 AND d.draft_job_id=$2 AND d.final_job_id=$3
       AND d.draft_state='ready' AND d.final_state='completed'
       AND j.engine_id='seedance-2-5' AND j.provider='byteplus_modelark' AND j.status='completed'
       AND j.prompt=$4 AND j.settings_snapshot->>'prompt'=$4 AND j.settings_snapshot->>'inputMode'='ref2v'
       AND j.settings_snapshot #>> '{seedanceWorkflow,step}'='draft'
       AND j.settings_snapshot->'negativePrompt'='null'::jsonb
       AND j.settings_snapshot->'core'=$5::jsonb
       AND j.settings_snapshot->'advanced'=$6::jsonb AND j.settings_snapshot->'refs'=$7::jsonb
       AND j.settings_snapshot #> '{seedanceWorkflow,mediaFacts}'=$8::jsonb
     ${lock ? 'FOR SHARE OF d' : ''}`,
    [job.user_id, seedanceWorkflow.draftJobId, job.job_id, job.prompt, JSON.stringify({ ...core, resolution: '480p', fps: null }),
      JSON.stringify(advanced), JSON.stringify(refs), JSON.stringify(seedanceWorkflow.mediaFacts)],
  );
  if (links.length !== 1 || links[0].draft_job_id !== seedanceWorkflow.draftJobId) return null;
  const selected = refs.inputs.map(({ assetId }) => ({ kind: 'asset', assetId }));
  return { verifiedSeedanceDraftId: links[0].draft_job_id, referenceAssets: await readReferenceAssets(job.user_id, selected, db) };
}

function seedanceFinalRecipe(job: Fields, saved: Fields, assets: ReferenceAsset[], verifiedDraftId?: string): Fields | null {
  const parsed = seedanceFinal.safeParse(saved);
  if (!parsed.success) return null;
  const { engineId, inputMode, schemaVersion, surface, prompt, settings, core, refs, seedanceWorkflow, byteplusDurableOutput: output } = parsed.data;
  const engine = getFalEngineById(engineId)?.engine;
  if (!verifiedDraftId || verifiedDraftId !== seedanceWorkflow.draftJobId || job.engine_id !== engineId ||
    job.provider !== 'byteplus_modelark' || job.provider_job_id !== output.providerJobId ||
    job.video_url !== output.videoUrl || !readGeneratedVideoFacts(output.videoMediaFacts, output.videoUrl) ||
    prompt !== job.prompt || !prompt.trim() || core.durationSec !== job.duration_sec ||
    core.aspectRatio !== job.aspect_ratio || core.audio !== job.has_audio ||
    !engine?.aspectRatios.some(ratio => ratio === core.aspectRatio) ||
    !resolveActiveVideoInputField({ inputSchema: engine.inputSchema, mode: inputMode, type: 'image', candidateFieldIds: ['image_urls'] }) ||
    !isDeepStrictEqual(core, { ...settings, durationOption: null, iterationCount: 1, numFrames: null })) return null;

  const { inputs, referenceImages } = refs;
  if (assets.length !== inputs.length || new Set(referenceImages).size !== inputs.length ||
    !isDeepStrictEqual(seedanceWorkflow.mediaFacts, {
      schemaVersion, mode: inputMode, aspectRatio: core.aspectRatio, durationSec: core.durationSec, durationOption: core.durationOption,
      hasVideoInput: false, inputVideoDurationSec: 0, attachments: inputs,
      trustedMediaReferences: inputs.map(({ kind, url, slotId, width, height }) =>
        ({ kind, url, fieldId: slotId, width, height, durationSec: null })),
    })) return null;
  for (const [index, input] of inputs.entries()) {
    const media = ownedAsset(input.assetId, assets, job.user_id);
    if (!media || media.kind !== input.kind || media.canonicalMime !== input.type ||
      media.url !== input.url || media.url !== referenceImages[index]) return null;
  }
  return { schemaVersion, surface, engineId, inputMode, prompt, core,
    refs: { referenceImages, inputs: inputs.map(({ kind, slotId, url }) => ({ kind, slotId, url })) } };
}

const extraFields: Record<string, string> = {
  enablePromptExpansion: 'enable_prompt_expansion', promptExpansionMode: 'prompt_expansion_mode',
  outputFormat: 'output_format', personGeneration: 'person_generation', compressionQuality: 'compression_quality',
  promptAudioDirection: 'prompt_audio_direction', promptCameraDirection: 'prompt_camera_direction',
  safetyTolerance: 'safety_tolerance', editFace: 'edit_face', editPoseStrength: 'edit_pose_strength',
  editStrength: 'edit_strength', exrExport: 'exr_export', hdr: 'hdr',
};

/** Only lossless, self-contained recipes can enter the normal marketing manifest and copy process. */
export function canonicalRecipe(job: Fields, saved: Fields, assets: ReferenceAsset[], verifiedSeedanceDraftId?: string) {
  if (job.engine_id === 'seedance-2-5' && 'seedanceWorkflow' in saved)
    return seedanceFinalRecipe(job, saved, assets, verifiedSeedanceDraftId);
  const metadata = recordedVideoSettings(saved, job.engine_id, job.prompt);
  if (!metadata?.core || !metadata.core.durationSec || metadata.core.durationSec !== job.duration_sec ||
    !metadata.core.resolution || (metadata.inputMode === 't2v' && !metadata.core.aspectRatio) ||
    !getFalEngineById(metadata.engineId)) return null;

  const source = { ...saved };
  if ('sandAiOutput' in source) {
    const output = z.object({ taskId: z.string().min(1), videoUrl: z.string(), facts: z.unknown() }).strict().safeParse(source.sandAiOutput);
    if (metadata.engineId !== MAGI_2_ID || job.provider !== 'sand_ai_direct' || !output.success ||
      output.data.taskId !== job.provider_job_id || output.data.videoUrl !== job.video_url ||
      !readGeneratedVideoFacts(output.data.facts, output.data.videoUrl)) return null;
    delete source.sandAiOutput;
  }
  delete source.byteplusTransport;
  delete source.falQueueReceiptRequired;
  delete source.providerVideoCopy;
  delete source.byteplusStorageCopy;
  let request: CanonicalGenerationRequest;
  try {
    request = normalizeGenerationRequest(source);
  } catch {
    return null;
  }
  // Reject changed defaults, reordering and dependent operations instead of approximating their inputs.
  if (stableJson(request) !== stableJson(source) || request.operation || request.sourceJobId ||
    request.sourceOutputId || request.elements || request.subjects || request.seedanceWorkflow ||
    request.orderedImageReferences || request.orderedMediaReferences) return null;
  const refs = recipeReferences(request, assets, job.user_id);
  if (!refs) return null;
  const advanced: Fields = {};
  const extra: Fields = {};
  const result: Fields = { ...metadata, refs };
  for (const [key, value] of Object.entries(request.settings)) {
    if (Object.hasOwn(metadata.core, key)) continue;
    if (key === 'negativePrompt' && typeof value === 'string') result.negativePrompt = value;
    else if (['seed', 'cfgScale'].includes(key) && typeof value === 'number') advanced[key] = value;
    else if (['cameraFixed', 'safetyChecker', 'loop'].includes(key) && typeof value === 'boolean') advanced[key] = value;
    else if (key === 'multiPrompt' && Array.isArray(value)) {
      advanced.multiPrompt = value.map(scene => ({ prompt: scene.prompt, duration: scene.durationSec }));
    } else if (Object.hasOwn(extraFields, key) && (typeof value === 'boolean' || typeof value === 'number' ||
      (typeof value === 'string' && !/^(?:https?:|blob:|data:|file:)/i.test(value)))) extra[extraFields[key]] = value;
    else return null;
  }
  if (Object.keys(extra).length) advanced.extraInputValues = extra;
  if (Object.keys(advanced).length) result.advanced = advanced;
  return result;
}
