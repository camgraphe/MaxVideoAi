import type { GeneratePayload } from '@/lib/fal-types';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import { encodeWanFlatRequest, wanFlatAdapters, wanFlatExclusion } from '@/lib/video-routing/wan-request';
import { buildAlibabaVideoPayload } from '@/server/video-providers/alibaba-model-studio/payload';
import { buildBotSmartWanRequest } from '@/server/video-providers/videorouter/wan-prime';
import { videoRouterWanExclusion } from '@/server/video-providers/purchase/wan';
import type { ComparisonRequest } from './comparison-offers';

/** Named lab scenarios only. No customer prompt, signed URL, or provider call enters this view. */
export function wanInputExamples(request: ComparisonRequest) {
  if (!isWan3EngineId(request.engineId) || typeof request.audioEnabled !== 'boolean') return [];
  const asset = (name: string) => 'https://example.invalid/' + name;
  const payload: GeneratePayload = {
    engineId: request.engineId, mode: request.mode, prompt: 'Example prompt', durationSec: request.durationSec,
    resolution: request.resolution, aspectRatio: request.aspectRatio ?? undefined, audio: request.audioEnabled,
    extraInputValues: { enable_prompt_expansion: request.promptExpansionEnabled },
    imageUrl: request.hasStartFrame ? asset('first.jpg') : undefined, endImageUrl: request.hasEndFrame ? asset('last.jpg') : undefined,
    referenceImages: Array.from({length: request.images - Number(request.hasStartFrame === true)}, (_, i) => asset('reference-' + (i + 1) + '.jpg')),
    inputs: request.referenceVideoSeconds?.map((durationSec, index) => ({
      name: 'Source clip', kind: 'video', type: 'video/mp4', size: 0, slotId: 'reference_video_urls',
      url: asset('reference-' + (index + 1) + '.mp4'), durationSec,
    })),
  };
  const flat = (Object.keys(wanFlatAdapters) as (keyof typeof wanFlatAdapters)[]).flatMap(provider =>
    wanFlatExclusion(provider, request) ? [] : [{ provider, input: encodeWanFlatRequest(provider, payload) }]);
  const direct = buildAlibabaVideoPayload({
    ...request, prompt: payload.prompt, startImageUrl: payload.imageUrl, endImageUrl: payload.endImageUrl,
    promptExtend: request.promptExpansionEnabled, referenceImageUrls: payload.referenceImages,
    referenceVideoUrls: payload.inputs?.map(i => ({ url: i.url!, durationSec: i.durationSec })),
    inputVideoDurationSec: request.inputVideoSeconds,
  });
  const pinned = videoRouterWanExclusion(request) ? [] : [{
    provider: 'videorouter' as const, input: buildBotSmartWanRequest(direct, request.firstFrameAspectRatio).body,
  }];
  return [{ provider: 'alibaba_model_studio' as const, input: direct }, ...pinned, ...flat];
}
