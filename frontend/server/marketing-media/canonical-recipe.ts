import { getFalEngineById } from '@/config/falEngines';
import type { QueryExecutor } from '@/lib/db';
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
    const matches = assets.filter(asset => asset.public_id === ref.assetId && asset.user_id === owner);
    const asset = matches[0];
    if (matches.length !== 1 || !validReferenceMediaUrl(asset.url) || new URL(asset.url).search) return null;
    const media = resolveSupportedReferenceMedia(asset.kind, asset.mime_type);
    if (!media || (ref.mediaKind && ref.mediaKind !== media.kind)) return null;
    const field = resolveActiveVideoInputField({ inputSchema, mode, type: media.kind,
      candidateFieldIds: candidates(ref.role, media.kind, mode) });
    if (!field || (ref.fieldId && ref.fieldId !== field.id)) return null;
    if (field.maxCount && inputs.filter(input => input.slotId === field.id).length >= field.maxCount) return null;
    inputs.push({ kind: media.kind, slotId: field.id, url: asset.url });
  }
  return { inputs };
}

const extraFields: Record<string, string> = {
  enablePromptExpansion: 'enable_prompt_expansion', promptExpansionMode: 'prompt_expansion_mode',
  outputFormat: 'output_format', personGeneration: 'person_generation', compressionQuality: 'compression_quality',
  promptAudioDirection: 'prompt_audio_direction', promptCameraDirection: 'prompt_camera_direction',
  safetyTolerance: 'safety_tolerance', editFace: 'edit_face', editPoseStrength: 'edit_pose_strength',
  editStrength: 'edit_strength', exrExport: 'exr_export', hdr: 'hdr',
};

/** Only lossless, self-contained recipes can enter the normal marketing manifest and copy process. */
export function canonicalRecipe(job: Fields, saved: Fields, assets: ReferenceAsset[]) {
  const metadata = recordedVideoSettings(saved, job.engine_id, job.prompt);
  if (!metadata?.core || !metadata.core.durationSec || metadata.core.durationSec !== job.duration_sec ||
    !metadata.core.resolution || (metadata.inputMode === 't2v' && !metadata.core.aspectRatio) ||
    !getFalEngineById(metadata.engineId)) return null;

  const source = { ...saved };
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
