import { isKlingV45PromptWithinLimit } from './kling-v4-5-preview-controls';
import { z } from 'zod';
import type { GeneratePayload } from '@/lib/fal-types';
import {
  KLING_V45_ASPECT_RATIOS, KLING_V45_ENDPOINTS, KLING_V45_RESOLUTIONS,
} from '@/config/fal-engines/kling-v4-5-preview';

export const KLING_V45_FINAL_ENDPOINT = 'kling/v4.5-preview/draft-to-video';
export { isKlingV45EngineId, isKlingV45PromptWithinLimit } from './kling-v4-5-preview-controls';

const promptMessage = 'Use up to 52,000 English characters or 22,000 other characters, weighted for mixed text.';
const common = {
  duration: z.number().int().min(3).max(45),
  resolution: z.enum(KLING_V45_RESOLUTIONS),
  prompt: z.string().trim().min(1).refine(isKlingV45PromptWithinLimit, promptMessage),
};
const original = z.string().trim().min(1);
const schemas = {
  t2v: z.object({ ...common, aspect_ratio: z.enum(KLING_V45_ASPECT_RATIOS).optional() }).strict(),
  i2v: z.object({ ...common, start_image_url: original, end_image_url: original.optional() }).strict(),
};
type Mode = keyof typeof schemas;
const integer = (value: unknown) => typeof value === 'string' && /^\d+$/u.test(value) ? Number(value) : value;
const present = (value: unknown) => value !== undefined && value !== null && value !== '';

/** Must run before duration rounding, resolution fallback and field filtering. */
export function getKlingV45ControlViolation(mode: string, body: Record<string, unknown>): string | null {
  if (!Object.hasOwn(schemas, mode)) return 'Choose text-to-video or image-to-video.';
  for (const field of [
    'seed', 'fps', 'cfgScale', 'cfg_scale', 'voiceIds', 'shotType', 'shot_type', 'cameraFixed',
    'numFrames', 'audioUrl', 'audio_url', 'generate_audio', 'generateAudio', 'safetyChecker', 'enable_safety_checker',
    'videoUrl', 'video_url', 'video_urls', 'multiPrompt', 'multi_prompt', 'negativePrompt', 'negative_prompt',
    'draft', 'draft_id', 'draftId', 'draftJobId', 'trustedKlingV45Draft', 'trustedKlingV45Final', 'klingDraft', 'klingDraftOrigin', 'klingDraftExpiresAt', 'draft_expires_at', 'workflowStep',
    'operation', 'seedanceWorkflow', 'sourceJobId', 'sourceOutputId', 'reference_image_urls', 'image_urls',
    'start_image_url', 'end_image_url', 'aspect_ratio', 'elements', 'referenceImages', 'reference_images',
  ]) {
    if (present(body[field])) return `Kling 4.5 Preview does not support ${field}.`;
  }
  if (body.extraInputValues != null && (typeof body.extraInputValues !== 'object'
    || Array.isArray(body.extraInputValues) || Object.keys(body.extraInputValues).length)) return 'Unsupported additional controls.';
  if ((body.audio != null && body.audio !== true) || body.hasVideoInput || body.loop || body.voiceControl || body.seedLocked) {
    return 'Kling 4.5 Preview generates native audio and accepts only text or frames.';
  }
  if (body.resolution !== undefined && !common.resolution.safeParse(body.resolution).success) return 'Choose 480p Draft or 1080p.';
  const duration = integer(body.durationSec ?? body.duration ?? body.durationOption ?? 10);
  if (!common.duration.safeParse(duration).success || body.durationSec === null || body.duration === null
    || [body.duration, body.durationOption].some(value => value != null && integer(value) !== duration)) {
    return 'Choose one duration from 3 to 45 whole seconds.';
  }
  if (present(body.aspectRatio) && (mode !== 't2v' || !KLING_V45_ASPECT_RATIOS.some(r => r === body.aspectRatio))) {
    return 'Choose a supported text-to-video aspect ratio. Image framing follows the first frame.';
  }
  if (mode === 't2v' && [body.imageUrl, body.image_url, body.endImageUrl].some(present)) return 'Frames require image-to-video.';
  if (body.prompt !== undefined && !common.prompt.safeParse(body.prompt).success) return 'Enter a prompt. ' + promptMessage;
  return null;
}

export function getKlingV45ConstraintViolation(mode: string, input: Record<string, unknown>): { field: string; message: string } | null {
  if (!Object.hasOwn(schemas, mode)) return { field: 'mode', message: 'Unsupported Kling 4.5 Preview mode.' };
  const parsed = schemas[mode as Mode].safeParse({ ...input, duration: integer(input.duration) });
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const field = issue.code === 'unrecognized_keys' ? issue.keys[0] : issue.path.join('.') || 'input';
  return { field, message: `Kling 4.5 Preview ${field}: ${issue.message}` };
}

export function buildKlingV45FalRequest(payload: GeneratePayload): { model: string; requestBody: Record<string, unknown> } {
  const mode = payload.mode ?? 't2v';
  const final = payload.trustedKlingV45Final;
  if (final) {
    if (payload.engineId !== 'kling-v4-5-preview' || payload.resolution !== '1080p' || final.mode !== mode
      || final.durationSec !== payload.durationSec || !final.draftId || !final.draftJobId
      || !Number.isSafeInteger(final.expiresAt) || final.expiresAt <= Date.now()) {
      throw new Error('Invalid or expired Kling 4.5 draft.');
    }
    return { model: KLING_V45_FINAL_ENDPOINT, requestBody: { draft_id: final.draftId } };
  }
  const error = getKlingV45ControlViolation(mode, payload);
  if (error) throw new Error(error);
  const frames = new Map<string, string>();
  for (const item of payload.inputs ?? []) {
    const field = item.slotId === 'image_url' ? 'start_image_url' : item.slotId;
    if (item.kind !== 'image' || !field || !['start_image_url', 'end_image_url'].includes(field)
      || frames.has(field) || !item.url?.trim() || item.dataUrl) throw new Error('Unsupported or duplicate Kling 4.5 frame.');
    frames.set(field, item.url.trim());
  }
  for (const [field, url] of [['start_image_url', payload.imageUrl], ['end_image_url', payload.endImageUrl]] as const) {
    if (!url?.trim()) continue;
    if (frames.has(field) && frames.get(field) !== url.trim()) throw new Error('Kling 4.5 frame mismatch.');
    frames.set(field, url.trim());
  }
  const requestBody = {
    prompt: payload.prompt.trim(),
    duration: integer(payload.durationOption ?? payload.durationSec ?? 10),
    resolution: payload.resolution ?? '480p',
    ...(mode === 't2v' ? { aspect_ratio: payload.aspectRatio ?? '16:9' } : {}),
    ...Object.fromEntries(frames),
  };
  const violation = getKlingV45ConstraintViolation(mode, requestBody);
  if (violation) throw new Error(violation.message);
  return { model: KLING_V45_ENDPOINTS[mode as Mode], requestBody };
}
