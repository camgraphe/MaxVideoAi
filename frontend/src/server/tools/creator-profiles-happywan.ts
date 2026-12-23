import { HAPPYWAN_MAX_DURATION_SEC, HAPPYWAN_MIN_DURATION_SEC, HAPPYWAN_VIDEO_FPS, isHappyWanSourceDuration } from '@/lib/happywan';
import { LIP_PHOTO_EXTENDED, LIP_VIDEO_EXTENDED, MOTION_PERFORMANCE, PRODUCT_RETOUCH, lipProfile } from '@/lib/toolbox/creator-clip-methods';
import type { CreatorOperationInput, CreatorProfileDescriptor } from '@/lib/toolbox/creator-tools';
import { AgentApiError } from '@/server/agent-api/errors';
import type { CanonicalGenerationRequest } from '@/server/agent-api/generation-types';
import { isHappyWanVideoFrameRate } from '@/server/video-generation/happywan-owned-media';
import type { CreatorResolvedSource, CreatorOutputTiming } from './creator-profiles';

const maxSourceBytes = 100 * 1024 * 1024;
const clipLimits = {
  duration: { min: HAPPYWAN_MIN_DURATION_SEC, max: HAPPYWAN_MAX_DURATION_SEC, wholeSeconds: false },
  minVideoFps: HAPPYWAN_VIDEO_FPS.min, maxVideoFps: HAPPYWAN_VIDEO_FPS.max, maxSourceBytes,
};

export const PERFORMANCE_PROFILES: CreatorProfileDescriptor[] = [
  {
    toolId: 'lip-sync', id: LIP_PHOTO_EXTENDED, qualification: 'canonical', revision: 1,
    constraints: { duration: clipLimits.duration, sourceKinds: ['image', 'audio'], audioPolicies: ['preserve'], resolution: 'selectable', maxSourceBytes },
    disclosure: 'Long take. Animate one portrait with 2–45 s of WAV or MP3 up to 15 MB. Generation rounds up. Only extra video is removed. The selected audio may be encoded as AAC. Check lip movement.',
  },
  {
    toolId: 'lip-sync', id: LIP_VIDEO_EXTENDED, qualification: 'canonical', revision: 1,
    constraints: { ...clipLimits, duration: { ...clipLimits.duration, matchingAudioVideo: true },
      sourceKinds: ['video', 'audio'], audioPolicies: ['preserve'], resolution: 'selectable', acceptsInstruction: false },
    disclosure: 'Long take. Match a single 24–60 fps shot to WAV or MP3 audio up to 15 MB. Use equal passages of 2–45 s. The selected audio may be encoded as AAC. Check lip movement.',
  },
  {
    toolId: 'motion-transfer', id: MOTION_PERFORMANCE, qualification: 'canonical', revision: 1,
    constraints: { ...clipLimits, sourceKinds: ['image', 'video'], audioPolicies: ['preserve', 'mute'], resolution: 'selectable' },
    disclosure: 'Guide a character with a performance at 24–60 fps. Gestures may vary. Generation rounds up to a whole second. Only the extra generated video is removed. Preserved sound may be encoded as AAC.',
  },
  {
    toolId: 'product-video-editor', id: PRODUCT_RETOUCH, qualification: 'canonical', revision: 1,
    constraints: { ...clipLimits, sourceKinds: ['video'], audioPolicies: ['preserve', 'mute'], resolution: 'selectable' },
    disclosure: 'Retouch a shot at 24–60 fps with its original framing and duration. Check product details throughout the result. Preserved sound may be encoded as AAC.',
  },
];

type ClipInput = Extract<CreatorOperationInput, { toolId: 'motion-transfer' | 'product-video-editor' }>;
type PreparedClip = { request: CanonicalGenerationRequest; expectedDurationSec: number; outputTiming?: CreatorOutputTiming };

function closestFormat({ facts }: CreatorResolvedSource) {
  const ratio = (facts.width ?? 1) / (facts.height ?? 1);
  const distance = (format: string) => {
    const [width, height] = format.split(':').map(Number);
    return Math.abs(ratio - width / height);
  };
  return (['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'] as const)
    .reduce((best, format) => distance(format) < distance(best) ? format : best);
}

export function preparePerformanceClip(input: ClipInput, video: CreatorResolvedSource, subject: CreatorResolvedSource): PreparedClip {
  const { durationSec, fps, sizeBytes, kind } = video.facts;
  if (kind !== 'video' || !isHappyWanSourceDuration(durationSec) || !isHappyWanVideoFrameRate(fps) || sizeBytes > maxSourceBytes) {
    throw new AgentApiError('PARAMETER_INVALID', 'Choose a 2–45 second video passage at 24–60 fps, up to 100 MB.');
  }
  const base = {
    schemaVersion: 1, engineId: 'happywan', surface: 'video', outputCount: 1,
    settings: { resolution: input.settings.resolution, audio: false },
  } as const;
  if (input.toolId === 'product-video-editor') {
    // Edit inherits the source duration and frame. Supplying either override is invalid.
    return { expectedDurationSec: durationSec, request: {
      ...base, mode: 'v2v',
      prompt: `Change only the ${input.settings.action} in Video 1. Keep the product shape, label, materials, text, contact shadows, camera path and timing consistent throughout the shot. ${input.settings.instruction}`,
      references: [{ kind: 'asset', role: 'source', assetId: video.asset.assetId }],
    } };
  }
  const generatedDurationSec = Math.ceil(durationSec);
  return {
    expectedDurationSec: durationSec, outputTiming: { kind: 'trim-generated-tail', generatedDurationSec },
    request: {
      ...base, mode: 'ref2v',
      prompt: `Use Image 1 for the identity, face and clothes of the character. Follow the performance in Video 1 from the first frame, matching the timing, poses and direction of each gesture. Keep the subject in frame. Hold the last pose after the performance ends. ${input.settings.instruction}`,
      settings: { ...base.settings, durationSec: generatedDurationSec,
        aspectRatio: closestFormat(input.settings.orientation === 'image' ? subject : video) },
      references: [
        { kind: 'asset', role: 'reference', assetId: subject.asset.assetId },
        { kind: 'asset', role: 'reference', assetId: video.asset.assetId },
      ],
    },
  };
}

export function prepareLongDialogue(
  input: Extract<CreatorOperationInput, { toolId: 'lip-sync' }>,
  visual: CreatorResolvedSource,
  audio: CreatorResolvedSource,
): PreparedClip {
  const video = input.settings.mode === 'video';
  const seconds = audio.facts.durationSec;
  const generated = video ? visual.facts.durationSec : Math.ceil(seconds ?? 0);
  if (input.profileId !== lipProfile(input.settings.mode, true) || !isHappyWanSourceDuration(seconds)
    || !isHappyWanSourceDuration(generated) || visual.facts.sizeBytes > maxSourceBytes
    || (video ? visual.facts.kind !== 'video' || !isHappyWanVideoFrameRate(visual.facts.fps) : visual.facts.kind !== 'image')) {
    throw new AgentApiError('PARAMETER_INVALID', 'Check the source type, length (2–45 s) and video frame rate (24–60 fps).');
  }
  return {
    expectedDurationSec: seconds,
    outputTiming: { kind: 'trim-generated-tail', generatedDurationSec: generated },
    request: {
      schemaVersion: 1, engineId: 'happywan', surface: 'video', mode: video ? 'v2v' : 'ref2v', outputCount: 1,
      prompt: `${video ? 'Edit the speaker in Video 1. Keep the original framing and body movement.' : 'Animate the person in Image 1. Keep the face clearly visible.'} Match lip movements to the words, pauses and rhythm of Audio 1. Keep the same identity and a natural expression. Do not show captions. ${input.settings.instruction}`.trim(),
      settings: { resolution: input.settings.resolution, audio: true,
        ...(video ? {} : { durationSec: generated, aspectRatio: closestFormat(visual) }) },
      references: [
        { kind: 'asset', role: video ? 'source' : 'reference', assetId: visual.asset.assetId },
        { kind: 'asset', role: 'reference', assetId: audio.asset.assetId },
      ],
    },
  };
}
