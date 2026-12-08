import { isFluxLtxSourceOperation, validateFluxLtxSource } from '@/lib/flux-ltx-operations';
import { HAPPYWAN_MAX_DURATION_SEC, isHappyWanEngineId, isHappyWanSourceDuration } from '@/lib/happywan';
import { isH3SourceOperation, validateH3Source, type H3SourceFacts } from '@/lib/h3-source-operations';
import { validateKlingEditSource } from '@/lib/video-operation';
import { isLumaSourceVideoMode, validateLumaSourceVideoTiming, lumaModifyTariffDurationSec, LUMA_MODIFY_SOURCE_MAX_SEC, LUMA_REFRAME_SOURCE_MAX_SEC } from '@/lib/luma-source-video';
import type { Mode } from '@/types/engines';
import { resolveSourceVideoDurationSec } from './attachment-references';
import type { NormalizedAttachment } from './attachments';

type SourceVideoContextParams = {
  operation?: import('@/lib/video-operation').VideoOperation;
  engineId?: string;
  inheritSourceDuration?: boolean;
  trustedSourceVideo?: H3SourceFacts & { url: string; durationSec?: number | null; width?: number | null; height?: number | null; mimeType?: string; sizeBytes?: number };
  mode: Mode;
  attachments: NormalizedAttachment[];
  sourceInputVideoUrl?: string;
  videoUrls: string[];
  fallbackDurationSec: number;
  fallbackDurationLabel?: string;
  maxDurationSec?: number | null;
  maxSourcePlusOutputDurationSec?: number;
  inputVideoDurationSec?: number;
  engineLabel: string;
};

type SourceVideoContextResult =
  | {
      ok: true;
      durationSec: number;
      durationLabel: string | undefined;
      hasVideoInput: boolean;
    }
  | {
      ok: false;
      status: 422;
      body: {
        ok: false;
        error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED';
        message: string;
      };
      metric: {
        errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED';
        meta: {
          sourceDurationSec: number | null;
          maxDurationSec: number;
          mode: Mode;
        };
      };
    };

export function resolveGenerateSourceVideoContext(params: SourceVideoContextParams): SourceVideoContextResult {
  if (isHappyWanEngineId(params.engineId) && params.mode === 'v2v') {
    const seconds = params.trustedSourceVideo?.url === params.sourceInputVideoUrl ? params.trustedSourceVideo?.durationSec : undefined;
    if (!isHappyWanSourceDuration(seconds)) {
      return { ok: false, status: 422,
        body: { ok: false, error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', message: 'HappyWan editing requires a verified 2–45-second source video.' },
        metric: { errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', meta: { sourceDurationSec: seconds ?? null, maxDurationSec: HAPPYWAN_MAX_DURATION_SEC, mode: params.mode } } };
    }
    return { ok: true, durationSec: seconds, durationLabel: `${seconds}s`, hasVideoInput: true };
  }
  if(params.engineId==='kling-v4'&&params.mode==='v2v') {
    const source=params.trustedSourceVideo?.url===params.sourceInputVideoUrl?params.trustedSourceVideo?.durationSec:undefined;
    if(typeof source!=='number'||!Number.isFinite(source)||source<3||source>30.05)return {ok:false,status:422,
      body:{ok:false,error:'SOURCE_VIDEO_DURATION_UNSUPPORTED',message:'Kling 4 Modify requires verified 3–30-second source timing.'},
      metric:{errorCode:'SOURCE_VIDEO_DURATION_UNSUPPORTED',meta:{sourceDurationSec:source??null,maxDurationSec:30.05,mode:params.mode}}};
    const duration=params.inheritSourceDuration?source:params.fallbackDurationSec;
    return {ok:true,durationSec:duration,durationLabel:`${duration}s`,hasVideoInput:true};
  }
  if (params.operation === 'kling-edit' || isH3SourceOperation(params.operation) || isFluxLtxSourceOperation(params.operation)) {
    const seconds = params.trustedSourceVideo?.url === params.sourceInputVideoUrl ? params.trustedSourceVideo?.durationSec : undefined;
    const sourceError = isFluxLtxSourceOperation(params.operation) ? validateFluxLtxSource(params.operation,params.trustedSourceVideo) : isH3SourceOperation(params.operation) ? validateH3Source(params.operation,params.trustedSourceVideo) : validateKlingEditSource(params.trustedSourceVideo);
    if (sourceError || typeof seconds !== 'number') return {
      ok: false, status: 422, body: { ok: false, error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', message: sourceError ?? 'Kling Edit requires a verified source.' },
      metric: { errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', meta: { sourceDurationSec: seconds ?? null, maxDurationSec: 15, mode: params.mode } } };
    return { ok: true, durationSec: seconds, durationLabel: `${seconds}s`, hasVideoInput: true };
  }
  if (isLumaSourceVideoMode(params.engineId, params.mode)) {
    const sourceDurationSec = params.trustedSourceVideo?.url === params.sourceInputVideoUrl
      ? params.trustedSourceVideo?.durationSec : undefined;
    const message = validateLumaSourceVideoTiming({ engineId: params.engineId, mode: params.mode,
      sourceDurationSec, durationSec: params.fallbackDurationSec });
    if (message) return { ok: false, status: 422,
      body: { ok: false, error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', message },
      metric: { errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED', meta: {
        sourceDurationSec: sourceDurationSec ?? null, mode: params.mode,
        maxDurationSec: params.mode === 'v2v' ? LUMA_MODIFY_SOURCE_MAX_SEC : LUMA_REFRAME_SOURCE_MAX_SEC } } };
    const durationSec = params.mode === 'v2v' ? lumaModifyTariffDurationSec(sourceDurationSec!) : params.fallbackDurationSec;
    return { ok: true, durationSec, durationLabel: `${durationSec}s`, hasVideoInput: true };
  }
  const sourceVideoDuration = resolveSourceVideoDurationSec({
    mode: params.mode,
    attachments: params.attachments,
    sourceInputVideoUrl: params.sourceInputVideoUrl,
    fallbackDurationSec: params.fallbackDurationSec,
    maxDurationSec: params.maxDurationSec,
  });
  if (sourceVideoDuration.exceedsMax) {
    const maxDurationSec = sourceVideoDuration.maxDurationSec ?? 30;
    return {
      ok: false,
      status: 422,
      body: {
        ok: false,
        error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED',
        message: `Source video must be ${maxDurationSec}s or shorter for ${params.engineLabel}.`,
      },
      metric: {
        errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED',
        meta: {
          sourceDurationSec: sourceVideoDuration.sourceDurationSec,
          maxDurationSec,
          mode: params.mode,
        },
      },
    };
  }

  const totalMaximum = params.maxSourcePlusOutputDurationSec;
  const inputVideoDurationSec = params.inputVideoDurationSec
    ?? (params.mode === 'v2v' || params.mode === 'extend' ? sourceVideoDuration.sourceDurationSec : null);
  if (typeof totalMaximum === 'number' && Number.isFinite(totalMaximum) && totalMaximum > 0
    && inputVideoDurationSec != null
    && inputVideoDurationSec + sourceVideoDuration.durationSec > totalMaximum) {
    return {
      ok: false,
      status: 422,
      body: {
        ok: false,
        error: 'SOURCE_VIDEO_DURATION_UNSUPPORTED',
        message: `Source video plus generated duration must be ${totalMaximum}s or shorter for ${params.engineLabel}.`,
      },
      metric: {
        errorCode: 'SOURCE_VIDEO_DURATION_UNSUPPORTED',
        meta: {
          sourceDurationSec: inputVideoDurationSec,
          maxDurationSec: totalMaximum - sourceVideoDuration.durationSec,
          mode: params.mode,
        },
      },
    };
  }

  return {
    ok: true,
    durationSec: sourceVideoDuration.durationSec,
    durationLabel: sourceVideoDuration.durationLabel ?? params.fallbackDurationLabel,
    hasVideoInput:
      params.videoUrls.length > 0 ||
      Boolean(params.sourceInputVideoUrl) ||
      params.mode === 'v2v' ||
      params.mode === 'extend',
  };
}
