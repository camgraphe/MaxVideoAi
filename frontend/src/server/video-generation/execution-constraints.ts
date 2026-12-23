import { getKlingV45ConstraintViolation } from '@/lib/kling-v4-5-preview';
import { isSeedance25EngineId, isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { getKlingV4FlashConstraintViolation } from '@/lib/kling-v4-flash';
import { validateH3MiddleFrame, orderedH3References } from '@/lib/h3-reference-controls';
import {
  isKlingMultiPromptEngine,
  isKlingOmniEngine,
  KLING_MULTI_PROMPT_SCENE_MAX_CHARS,
  KLING_PROVIDER_PROMPT_MAX_CHARS,
  normalizeKlingOmniPromptReferences,
} from '@/lib/kling-provider-limits';
import {
  MINIMAX_H3_ASPECT_RATIOS,
  MINIMAX_H3_FIXED_ASPECT_RATIOS,
  MINIMAX_H3_PROMPT_EXPANSION_MODES,
  MINIMAX_H3_RESOLUTIONS,
} from '@/config/fal-engines/minimax-h3';
import { isMinimaxH3EngineId } from '@/lib/minimax-h3';
import type { EngineModeDurationCaps, Mode } from '@/types/engines';
import { isKling3TurboEngineId } from '@/lib/kling-3-turbo';
import { getFlux3MaxConstraintViolation, isFlux3MaxEngineId } from '@/lib/flux-3-max';

const MINIMAX_H3_MODES = ['t2v', 'i2v', 'ref2v'] as const;

export type VideoExecutionValidationResult =
  | { ok: true }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        field?: string;
        allowed?: Array<string | number>;
        value?: unknown;
      };
    };

export function normalizeVideoDurationOption(value: unknown): number | string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/\d/u.test(trimmed)) return trimmed;
  const numeric = Number(trimmed.replace(/[^\d.]/gu, ''));
  return Number.isFinite(numeric) ? Math.round(numeric) : trimmed;
}

export function isVideoDurationSupported(
  value: unknown,
  caps: EngineModeDurationCaps,
  maxDurationSec?: number,
): boolean {
  const normalized = normalizeVideoDurationOption(value);
  if (normalized === undefined) return false;
  if (
    typeof normalized === 'number'
    && typeof maxDurationSec === 'number'
    && normalized > maxDurationSec
  ) {
    return false;
  }
  if ('options' in caps) {
    return caps.options.some((option) => normalizeVideoDurationOption(option) === normalized);
  }
  return typeof normalized === 'number' && normalized >= caps.min;
}

function minimaxH3Error(
  field: string,
  message: string,
  allowed?: Array<string | number>,
  value?: unknown,
): VideoExecutionValidationResult {
  return {
    ok: false,
    error: {
      code: 'ENGINE_CONSTRAINT',
      field,
      message,
      ...(allowed ? { allowed } : {}),
      ...(value !== undefined ? { value } : {}),
    },
  };
}

function minimaxH3StrictInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/u.test(value.trim())) return Number(value.trim());
  return null;
}

function minimaxH3UrlList(payload: Record<string, unknown>, field: string): string[] | null {
  const raw = payload[field];
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  if (raw.some((value) => typeof value !== 'string' || !value.trim())) return null;
  return Array.from(new Set(raw.map((value) => (value as string).trim())));
}

function validateMinimaxH3Constraints(params: {
  normalizedMode: Mode;
  payload: Record<string, unknown>;
}): VideoExecutionValidationResult {
  const { normalizedMode, payload } = params;
  if (!MINIMAX_H3_MODES.includes(normalizedMode as (typeof MINIMAX_H3_MODES)[number])) {
    return minimaxH3Error('mode', 'MiniMax H3 supports text, image, and reference video modes only.', [...MINIMAX_H3_MODES], normalizedMode);
  }

  const prompt = typeof payload.prompt === 'string' ? payload.prompt : '';
  if (!prompt.trim()) return minimaxH3Error('prompt', 'Prompt is required for MiniMax H3.');
  if (prompt.length > 50_000) {
    return minimaxH3Error('prompt', 'MiniMax H3 prompts must be at most 50000 characters.', [50_000], prompt.length);
  }

  const duration = minimaxH3StrictInteger(payload.duration ?? payload.duration_seconds);
  if (duration === null || duration < 5 || duration > 15) {
    return minimaxH3Error('duration', 'MiniMax H3 duration must be an integer from 5 through 15 seconds.', [5, 15], payload.duration ?? payload.duration_seconds);
  }

  const resolution = typeof payload.resolution === 'string' ? payload.resolution.trim() : '';
  if (!MINIMAX_H3_RESOLUTIONS.includes(resolution as (typeof MINIMAX_H3_RESOLUTIONS)[number])) {
    return minimaxH3Error('resolution', 'MiniMax H3 resolution must be 480P, 768P, 2K, or 4K.', [...MINIMAX_H3_RESOLUTIONS], resolution);
  }

  if (payload.seed !== undefined && !Number.isSafeInteger(payload.seed)) {
    return minimaxH3Error('seed', 'MiniMax H3 seed must be an integer.');
  }
  if (payload.prompt_expansion_mode !== undefined && payload.prompt_expansion_mode !== null
    && !(MINIMAX_H3_PROMPT_EXPANSION_MODES as readonly unknown[]).includes(payload.prompt_expansion_mode)) {
    return minimaxH3Error('prompt_expansion_mode', 'MiniMax H3 prompt expansion mode is unsupported.', [...MINIMAX_H3_PROMPT_EXPANSION_MODES]);
  }
  if (payload.target_audio_url !== undefined && payload.target_audio_url !== null) {
    if (normalizedMode === 'ref2v') {
      return minimaxH3Error('target_audio_url', 'MiniMax H3 soundtrack input is available in text and image modes only.');
    }
    if (typeof payload.target_audio_url !== 'string' || !payload.target_audio_url.trim()) {
      return minimaxH3Error('target_audio_url', 'MiniMax H3 soundtrack must be one non-empty URL.');
    }
  }

  for (const field of ['generate_audio', 'audio'] as const) {
    if (field in payload) return minimaxH3Error(field, `MiniMax H3 generates native audio and does not accept ${field}.`);
  }
  for (const field of ['image_urls', 'video_urls', 'audio_urls'] as const) {
    if (field in payload) return minimaxH3Error(field, `MiniMax H3 requires its reference_* provider field names.`);
  }

  if (normalizedMode === 'i2v') {
    if ('aspect_ratio' in payload) {
      return minimaxH3Error('aspect_ratio', 'MiniMax H3 image-to-video follows the source image and does not accept aspect_ratio.');
    }
    for (const field of ['image_url', 'end_image_url'] as const) {
      if (payload[field] !== undefined && payload[field] !== null
        && (typeof payload[field] !== 'string' || !payload[field].trim())) {
        return minimaxH3Error(field, `MiniMax H3 ${field} must be one non-empty URL.`);
      }
    }
    if (!payload.image_url && !payload.end_image_url) {
      return minimaxH3Error('image_url', 'MiniMax H3 image-to-video requires a start image, an end image, or both.');
    }
    return { ok: true };
  }

  const aspectRatio = typeof payload.aspect_ratio === 'string' ? payload.aspect_ratio.trim() : '';
  const aspectRatios: readonly string[] = normalizedMode === 't2v'
    ? MINIMAX_H3_FIXED_ASPECT_RATIOS
    : [...MINIMAX_H3_ASPECT_RATIOS, 'adaptive'];
  if (!aspectRatios.includes(aspectRatio)) {
    return minimaxH3Error('aspect_ratio', 'MiniMax H3 aspect ratio is unsupported.', [...aspectRatios], aspectRatio);
  }
  if (normalizedMode === 't2v') return { ok: true };

  const referenceImageUrls = minimaxH3UrlList(payload, 'reference_image_urls');
  const referenceVideoUrls = minimaxH3UrlList(payload, 'reference_video_urls');
  const referenceAudioUrls = minimaxH3UrlList(payload, 'reference_audio_urls');
  if (!referenceImageUrls) return minimaxH3Error('reference_image_urls', 'MiniMax H3 reference images must be a URL array.');
  if (!referenceVideoUrls) return minimaxH3Error('reference_video_urls', 'MiniMax H3 reference videos must be a URL array.');
  if (!referenceAudioUrls) return minimaxH3Error('reference_audio_urls', 'MiniMax H3 reference audio must be a URL array.');
  if (referenceImageUrls.length > 9) return minimaxH3Error('reference_image_urls', 'MiniMax H3 supports up to 9 reference images.', [0, 9], referenceImageUrls.length);
  if (referenceVideoUrls.length > 3) return minimaxH3Error('reference_video_urls', 'MiniMax H3 supports up to 3 reference videos.', [0, 3], referenceVideoUrls.length);
  if (referenceAudioUrls.length > 3) return minimaxH3Error('reference_audio_urls', 'MiniMax H3 supports up to 3 reference audio clips.', [0, 3], referenceAudioUrls.length);
  if (!referenceImageUrls.length && !referenceVideoUrls.length && !referenceAudioUrls.length) {
    return minimaxH3Error(
      'reference_image_urls',
      'MiniMax H3 reference mode requires at least one image, video, or audio reference.',
    );
  }
  const uniqueReferences = new Set([
    ...referenceImageUrls,
    ...referenceVideoUrls,
    ...referenceAudioUrls,
  ]);
  if (uniqueReferences.size > 12) {
    return minimaxH3Error('referenceBudget', 'MiniMax H3 supports up to 12 unique references.', [0, 12], uniqueReferences.size);
  }
  return { ok: true };
}

function seedanceUrlList(payload: Record<string, unknown>, field: string): string[] | null {
  const raw = payload[field];
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  if (raw.some((value) => typeof value !== 'string' || !value.trim())) return null;
  return raw as string[];
}

function validateSeedanceMultimodalConstraints(params: {
  engineId: string;
  normalizedMode: Mode;
  payload: Record<string, unknown>;
}): VideoExecutionValidationResult {
  const { normalizedMode, payload } = params;
  if (normalizedMode === 't2v') return { ok: true };
  if (normalizedMode === 'i2v') {
    if (isSeedance25EngineId(params.engineId) && 'aspect_ratio' in payload) {
      return minimaxH3Error('aspect_ratio', 'Seedance image-to-video follows source framing.');
    }
    return typeof payload.image_url === 'string' && payload.image_url.trim()
      ? { ok: true }
      : minimaxH3Error('image_url', 'Seedance image-to-video requires one start image.');
  }
  if (normalizedMode === 'ref2v') {
    const images = seedanceUrlList(payload, 'image_urls');
    const videos = seedanceUrlList(payload, 'video_urls');
    const audio = seedanceUrlList(payload, 'audio_urls');
    if (!images || !videos || !audio) {
      return minimaxH3Error('references', 'Seedance references must use typed URL arrays.');
    }
    return images.length || videos.length || audio.length
      ? { ok: true }
      : minimaxH3Error('references', 'Seedance reference mode requires an image, video or audio reference.');
  }
  if (normalizedMode === 'v2v') {
    return typeof payload.video_url === 'string' && payload.video_url.trim()
      ? { ok: true }
      : minimaxH3Error('video_url', 'Seedance video editing requires one source video.');
  }
  if (normalizedMode === 'extend') {
    const sources = seedanceUrlList(payload, 'extension_source_videos');
    const maximumSources = isSeedance26EngineId(params.engineId) ? 1 : params.engineId === 'seedance-2-5-flash' ? 5 : 3;
    return sources && sources.length >= 1 && sources.length <= maximumSources
      ? { ok: true }
      : minimaxH3Error('extension_source_videos', maximumSources === 1
        ? 'Seedance extension requires one source video.'
        : `Seedance extension requires one to ${maximumSources} source videos.`);
  }
  return minimaxH3Error('mode', 'Seedance mode is unsupported.');
}

export function validateProviderSpecificConstraints(params: {
  engineId: string;
  normalizedMode: Mode;
  payload: Record<string, unknown>;
}): VideoExecutionValidationResult {
  if (params.engineId === 'kling-v4-5-preview') {
    const { image_url, loop, generate_audio, ...input } = params.payload;
    delete input._uploadedFileMB;
    const violation = getKlingV45ConstraintViolation(params.normalizedMode, {
      ...input,
      ...(image_url !== undefined ? { start_image_url: image_url } : {}),
      ...(loop !== undefined && loop !== false ? { loop } : {}),
      ...(generate_audio !== undefined && generate_audio !== true ? { generate_audio } : {}),
    });
    return violation ? { ok: false, error: { code: 'ENGINE_CONSTRAINT', ...violation } } : { ok: true };
  }
  if (params.engineId === 'kling-v4-flash') {
    const { image_url, elements, loop, prompt, ...input } = params.payload;
    delete input._uploadedFileMB;
    const violation = getKlingV4FlashConstraintViolation(params.normalizedMode, { ...input,
      ...(prompt ? {prompt} : {}),
      ...(image_url ? {start_image_url:image_url} : {}),
      ...(loop === true ? {loop} : {}),
      ...(Array.isArray(elements) ? {elements:elements.map(element => {
        const value=element as Record<string,unknown>;
        return {...(value.videoUrl?{video_url:value.videoUrl}:{}),...(value.frontalImageUrl?{frontal_image_url:value.frontalImageUrl}:{}),...(value.referenceImageUrls?{reference_image_urls:value.referenceImageUrls}:{})};
      })} : {}) });
    return violation ? {ok:false,error:{code:'ENGINE_CONSTRAINT',...violation}} : {ok:true};
  }
  if (params.engineId==='minimax-h3-max' && params.normalizedMode==='ref2v') {
    const p=params.payload;
    try {
      validateH3MiddleFrame({mode:'ref2v',start:typeof p.image_url==='string'?p.image_url:undefined,end:typeof p.end_image_url==='string'?p.end_image_url:undefined,middle:typeof p.middle_image_url==='string'?p.middle_image_url:undefined,time:typeof p.middle_frame_time==='number'?p.middle_frame_time:undefined,duration:Number(p.duration??5),resolution:String(p.resolution??'768P')});
      orderedH3References(typeof p.reference_order==='string'?p.reference_order:undefined,{image:Array.isArray(p.reference_image_urls)?p.reference_image_urls:[],video:Array.isArray(p.reference_video_urls)?p.reference_video_urls:[],audio:Array.isArray(p.reference_audio_urls)?p.reference_audio_urls:[]});
    } catch(error) { return minimaxH3Error('references',error instanceof Error?error.message:'Invalid H3 reference controls.'); }
  }
  if (['flux-3','flux-3-draft'].includes(params.engineId) && params.normalizedMode==='ref2v') {
    const violation=getFlux3MaxConstraintViolation('ref2v',params.payload);
    if(violation)return minimaxH3Error(violation.field,violation.message.replaceAll('FLUX 3 Max','FLUX keyframes'));
  }
  if (isFlux3MaxEngineId(params.engineId)) {
    const violation = getFlux3MaxConstraintViolation(params.normalizedMode, params.payload);
    return violation ? { ok: false, error: { code: 'ENGINE_CONSTRAINT', ...violation } } : { ok: true };
  }
  if (isKling3TurboEngineId(params.engineId)) {
    const rawMultiPrompt = params.payload.multi_prompt;
    const multiPrompt = Array.isArray(rawMultiPrompt) ? rawMultiPrompt : [];
    const prompt = typeof params.payload.prompt === 'string' ? params.payload.prompt.trim() : '';
    if (rawMultiPrompt !== undefined && !Array.isArray(rawMultiPrompt)) {
      return minimaxH3Error('multi_prompt', 'Kling multi-shot prompts must be an array.');
    }
    if (prompt && multiPrompt.length) {
      return minimaxH3Error('multi_prompt', 'Kling single and multi-shot prompts are mutually exclusive.');
    }
    if (multiPrompt.length > 6) {
      return minimaxH3Error('multi_prompt', 'Kling supports up to 6 multi-shot prompts.', [1, 6], multiPrompt.length);
    }
    let totalDurationSec = 0;
    for (let index = 0; index < multiPrompt.length; index += 1) {
      const entry = multiPrompt[index];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return minimaxH3Error(`multi_prompt[${index}]`, 'Each Kling multi-shot entry must be an object.');
      }
      const scenePrompt = (entry as Record<string, unknown>).prompt;
      const sceneDuration = minimaxH3StrictInteger((entry as Record<string, unknown>).duration);
      if (typeof scenePrompt !== 'string' || !scenePrompt.trim() || scenePrompt.length > KLING_MULTI_PROMPT_SCENE_MAX_CHARS) {
        return minimaxH3Error(`multi_prompt[${index}].prompt`, 'Each Kling multi-shot prompt is required and must be at most 512 characters.');
      }
      if (sceneDuration === null || sceneDuration < 1 || sceneDuration > 15) {
        return minimaxH3Error(`multi_prompt[${index}].duration`, 'Each Kling multi-shot duration must be an integer from 1 through 15 seconds.');
      }
      totalDurationSec += sceneDuration;
    }
    const requestedDuration = minimaxH3StrictInteger(params.payload.duration ?? params.payload.duration_seconds);
    if (multiPrompt.length && (totalDurationSec > 15 || requestedDuration !== totalDurationSec)) {
      return minimaxH3Error('multi_prompt', 'Kling multi-shot durations must total the requested duration and no more than 15 seconds.');
    }
    if (params.normalizedMode === 't2v' && !prompt && !multiPrompt.length) {
      return minimaxH3Error('prompt', 'Kling text-to-video requires a single prompt or multi-shot prompts.');
    }
  }
  if (params.engineId === 'wan-3' || params.engineId === 'wan-3-prime') {
    const fileUrl = typeof params.payload.file_url === 'string' ? params.payload.file_url.trim() : '';
    const webUrl = typeof params.payload.web_url === 'string' ? params.payload.web_url.trim() : '';
    if (fileUrl && webUrl) {
      return minimaxH3Error('file_url', 'Wan accepts either one document URL or one webpage URL, not both.');
    }
    if ((fileUrl || webUrl) && params.payload.enable_prompt_expansion === false) {
      return minimaxH3Error(
        'enable_prompt_expansion',
        'Wan document and webpage references require prompt expansion.',
      );
    }
    for (const [field, value] of [['file_url', fileUrl], ['web_url', webUrl]] as const) {
      if (!value) continue;
      if (params.normalizedMode !== 'ref2v') {
        return minimaxH3Error(field, `Wan ${field} is available in reference mode only.`);
      }
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('invalid URL');
      } catch {
        return minimaxH3Error(field, `Wan ${field} must be a public HTTPS URL.`);
      }
    }
    if (params.normalizedMode === 'v2v' || params.normalizedMode === 'extend') {
      const sourceVideo = typeof params.payload.video_url === 'string'
        ? params.payload.video_url.trim()
        : '';
      if (!sourceVideo) {
        return minimaxH3Error('video_url', `Wan ${params.normalizedMode} requires exactly one source video.`);
      }
      if ('reference_video_urls' in params.payload || 'video_urls' in params.payload) {
        return minimaxH3Error('video_url', `Wan ${params.normalizedMode} accepts only one video_url source.`);
      }
    }
  }
  if (isMinimaxH3EngineId(params.engineId)) {
    return validateMinimaxH3Constraints(params);
  }
  if (isSeedance25EngineId(params.engineId) || isSeedance26EngineId(params.engineId)) {
    return validateSeedanceMultimodalConstraints(params);
  }

  if (isKlingMultiPromptEngine(params.engineId) && Array.isArray(params.payload.multi_prompt)) {
    const hasMultiPrompt = params.payload.multi_prompt.some((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
      const prompt = (entry as { prompt?: unknown }).prompt;
      return typeof prompt === 'string' && prompt.trim().length > 0;
    });
    const endImageUrl = typeof params.payload.end_image_url === 'string'
      ? params.payload.end_image_url.trim()
      : '';
    if (hasMultiPrompt && endImageUrl) {
      return {
        ok: false,
        error: {
          code: 'ENGINE_CONSTRAINT',
          field: 'end_image_url',
          message: 'Kling end frame inputs cannot be combined with a multi-prompt shot plan.',
        },
      };
    }
    for (let index = 0; index < params.payload.multi_prompt.length; index += 1) {
      const entry = params.payload.multi_prompt[index];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const prompt = (entry as { prompt?: unknown }).prompt;
      if (typeof prompt !== 'string' || prompt.length <= KLING_MULTI_PROMPT_SCENE_MAX_CHARS) continue;
      return {
        ok: false,
        error: {
          code: 'ENGINE_CONSTRAINT',
          field: `multi_prompt[${index}].prompt`,
          message: `Kling multi-prompt scene prompts must be at most ${KLING_MULTI_PROMPT_SCENE_MAX_CHARS} characters.`,
          allowed: [KLING_MULTI_PROMPT_SCENE_MAX_CHARS],
          value: prompt.length,
        },
      };
    }
  }

  if (isKlingOmniEngine(params.engineId) && typeof params.payload.prompt === 'string') {
    const providerPromptLength = normalizeKlingOmniPromptReferences(params.payload.prompt).length;
    if (providerPromptLength > KLING_PROVIDER_PROMPT_MAX_CHARS) {
      return {
        ok: false,
        error: {
          code: 'ENGINE_CONSTRAINT',
          field: 'prompt',
          message: `Kling prompts must be at most ${KLING_PROVIDER_PROMPT_MAX_CHARS} characters after media references are normalized.`,
          allowed: [KLING_PROVIDER_PROMPT_MAX_CHARS],
          value: providerPromptLength,
        },
      };
    }
  }

  if (params.engineId === 'minimax-hailuo-02-text' && params.normalizedMode === 'i2v') {
    const endImageUrl = typeof params.payload.end_image_url === 'string'
      && params.payload.end_image_url.trim().length
      ? params.payload.end_image_url.trim()
      : null;
    const resolution = typeof params.payload.resolution === 'string'
      ? params.payload.resolution.trim()
      : '';
    if (endImageUrl && resolution.toUpperCase() === '512P') {
      return {
        ok: false,
        error: {
          code: 'ENGINE_CONSTRAINT',
          field: 'resolution',
          message: 'Hailuo 02 end frame image-to-video requires 768P. Switch resolution to 768P or remove the end frame.',
          allowed: ['768P'],
          value: resolution,
        },
      };
    }
  }

  if (
    params.engineId === 'luma-ray-3-2'
    && (params.normalizedMode === 't2v' || params.normalizedMode === 'i2v')
    && params.payload.loop === true
    && normalizeVideoDurationOption(params.payload.duration ?? params.payload.duration_seconds) === 10
  ) {
    return {
      ok: false,
      error: {
        code: 'ENGINE_CONSTRAINT',
        field: 'loop',
        message: 'Luma Ray 3.2 loop is only supported for 5s public requests.',
        allowed: ['5s without loop conflict'],
        value: params.payload.duration ?? params.payload.duration_seconds,
      },
    };
  }

  return { ok: true };
}

export function validateProviderControls(
  payload: Record<string, unknown>,
): VideoExecutionValidationResult {
  const seed = payload.seed;
  if (
    seed !== undefined
    && (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > 2_147_483_647)
  ) {
    return {
      ok: false,
      error: {
        code: 'ENGINE_CONSTRAINT',
        field: 'seed',
        message: 'Seed must be an integer between 0 and 2147483647',
        allowed: [0, 2_147_483_647],
        value: seed,
      },
    };
  }

  const safetyChecker = payload.enable_safety_checker;
  if (safetyChecker !== undefined && typeof safetyChecker !== 'boolean') {
    return {
      ok: false,
      error: {
        code: 'ENGINE_CONSTRAINT',
        field: 'enable_safety_checker',
        message: 'Safety checker must be true or false',
        value: safetyChecker,
      },
    };
  }

  return { ok: true };
}
