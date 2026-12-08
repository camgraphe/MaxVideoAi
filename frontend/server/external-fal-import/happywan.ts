import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { GenerateAttachment } from '@/lib/fal-types';
import { buildHappyWanFalRequest } from '@/lib/happywan-fal-request';
import {
  HAPPYWAN_ENGINE_IDS, HAPPYWAN_MAX_REFERENCES, HAPPYWAN_MODES, HAPPYWAN_PROMPT_MAX_CHARS,
  HAPPYWAN_PROVIDER_ASPECT_RATIOS, HAPPYWAN_REFERENCE_LIMITS, HAPPYWAN_RESOLUTIONS, isHappyWanEngineId,
} from '@/lib/happywan';
import type { ExternalReferenceProof } from './reference-copies';

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const assetId = z.string().regex(/^ma_[a-f0-9]{32}$/);
const url = z.string().url().refine(value => {
  const parsed = new URL(value);
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.hash;
});
const providerInput = z.object({
  prompt: z.string().min(1).max(HAPPYWAN_PROMPT_MAX_CHARS),
  resolution: z.enum(HAPPYWAN_RESOLUTIONS), audio: z.boolean(), duration: z.number().int().optional(),
  aspect_ratio: z.enum(HAPPYWAN_PROVIDER_ASPECT_RATIOS).optional(),
  start_image_url: url.optional(), end_image_url: url.optional(), video_url: url.optional(),
  reference_image_urls: z.array(url).max(HAPPYWAN_REFERENCE_LIMITS.image).optional(),
  reference_video_urls: z.array(url).max(HAPPYWAN_REFERENCE_LIMITS.video).optional(),
  reference_audio_urls: z.array(url).max(HAPPYWAN_REFERENCE_LIMITS.audio).optional(),
}).strict();
const schema = z.object({
  schemaVersion: z.literal(1), ownerUserId: z.string().uuid(), engineId: z.enum(HAPPYWAN_ENGINE_IDS),
  mode: z.enum(HAPPYWAN_MODES), endpoint: z.string(), providerRequestId: z.string().uuid(),
  providerInput, videoAssetId: assetId, videoSha256: sha, evidenceSha256: sha,
  references: z.array(z.object({
    slotId: z.string(), kind: z.enum(['image', 'video', 'audio']), providerUrl: url, assetId, sha256: sha,
    storedRepresentation: z.object({ transform: z.literal('canonical-png-normalization-v1'), sha256: sha }).strict().optional(),
  }).strict()).max(HAPPYWAN_MAX_REFERENCES),
}).strict();

export type HappyWanExternalFalImport = z.infer<typeof schema>;

export function isHappyWanExternalFalImport(input: { engineId: string }): input is HappyWanExternalFalImport {
  return isHappyWanEngineId(input.engineId);
}

function happyWanReferenceSlots(input: HappyWanExternalFalImport['providerInput']) {
  const slots: Pick<HappyWanExternalFalImport['references'][number], 'slotId' | 'kind' | 'providerUrl'>[] = [];
  if (input.start_image_url) slots.push({ slotId: 'start_image_url', kind: 'image', providerUrl: input.start_image_url });
  if (input.end_image_url) slots.push({ slotId: 'end_image_url', kind: 'image', providerUrl: input.end_image_url });
  if (input.video_url) slots.push({ slotId: 'video_url', kind: 'video', providerUrl: input.video_url });
  for (const kind of ['image', 'video', 'audio'] as const) {
    const field = `reference_${kind}_urls` as const;
    input[field]?.forEach((providerUrl, index) => slots.push({ slotId: `${field}.${index}`, kind, providerUrl }));
  }
  return slots;
}

const inputSlotId = (slot: string) => slot.replace(/\.\d+$/u, '');

export function parseHappyWanExternalFalImport(value: unknown): HappyWanExternalFalImport {
  const parsed = schema.parse(value);
  const input = parsed.providerInput;
  const refs = happyWanReferenceSlots(input);
  const canonical = buildHappyWanFalRequest({
    engineId: parsed.engineId, mode: parsed.mode, prompt: input.prompt, durationSec: input.duration,
    resolution: input.resolution, aspectRatio: input.aspect_ratio, audio: input.audio,
    inputs: refs.map(ref => ({ slotId: inputSlotId(ref.slotId), kind: ref.kind, url: ref.providerUrl,
      name: ref.slotId, type: `${ref.kind}/*`, size: 0 })),
  });
  if (parsed.endpoint !== canonical.model) throw new Error('IMPORT_ENDPOINT_MODE_MISMATCH');
  // Fal I2V defaults to adaptive when the field is omitted. Keep the recorded body intact.
  const comparableInput = parsed.mode === 'i2v' && input.aspect_ratio === undefined
    ? { ...input, aspect_ratio: 'adaptive' }
    : input;
  if (!isDeepStrictEqual(canonical.requestBody, comparableInput)) throw new Error('IMPORT_INPUT_NOT_CANONICAL');
  const mappings = parsed.references.map(({ slotId, kind, providerUrl }) => ({ slotId, kind, providerUrl }));
  if (!isDeepStrictEqual(mappings, refs)) throw new Error('IMPORT_REFERENCE_MAPPING_MISMATCH');
  if (parsed.references.some(ref => ref.kind !== 'image' && ref.storedRepresentation)) throw new Error('IMPORT_REFERENCE_TRANSFORM_KIND');
  return parsed;
}

type OwnedAsset = {
  public_id: string; url: string; mime_type: string | null; size_bytes: number | string | null;
  width: number | null; height: number | null;
};

/** The retained Fal request stays exact. Reuse resolves every position to the owner's durable copy. */
export function happyWanImportSettings(
  input: HappyWanExternalFalImport, assets: readonly OwnedAsset[], proofs: readonly ExternalReferenceProof[],
) {
  const provider = input.providerInput;
  const inputAssets: GenerateAttachment[] = input.references.map((ref, index) => {
    const asset = assets.find(candidate => candidate.public_id === ref.assetId)!;
    const measured = proofs[index];
    return { slotId: inputSlotId(ref.slotId), kind: ref.kind, url: asset.url, assetId: asset.public_id,
      name: ref.slotId, type: asset.mime_type ?? `${ref.kind}/*`, size: Number(asset.size_bytes),
      width: measured?.width ?? asset.width, height: measured?.height ?? asset.height,
      ...(measured?.durationSec === undefined ? {} : { durationSec: measured.durationSec }) };
  });
  const firstFrameUrl = inputAssets.find(asset => asset.slotId === 'start_image_url')?.url ?? null;
  const lastFrameUrl = inputAssets.find(asset => asset.slotId === 'end_image_url')?.url ?? null;
  const urls = (slots: string[]) => inputAssets.flatMap(asset => asset.url && slots.includes(asset.slotId ?? '') ? [asset.url] : []);
  const videoUrls = urls(['video_url', 'reference_video_urls']);
  const aspectRatio = provider.aspect_ratio ?? (input.mode === 'i2v' ? 'adaptive' : null);
  return {
    prompt: provider.prompt, negativePrompt: null,
    core: { durationSec: provider.duration ?? null, durationOption: provider.duration === undefined ? null : String(provider.duration),
      resolution: provider.resolution, aspectRatio: aspectRatio === 'adaptive' ? 'auto' : aspectRatio,
      audio: provider.audio, fps: null, iterationCount: 1, numFrames: null },
    advanced: { seed: null, extraInputValues: null },
    refs: { inputs: inputAssets, imageUrl: firstFrameUrl, firstFrameUrl, lastFrameUrl, endImageUrl: lastFrameUrl,
      referenceImages: urls(['reference_image_urls']), videoUrls: videoUrls.length ? videoUrls : null },
  };
}
