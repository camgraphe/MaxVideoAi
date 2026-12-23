import { isSeedance26EngineId, SEEDANCE_26_MODES } from '@/lib/seedance-model-variants';
import { isHappyWanEngineId } from '@/lib/happywan';
import { MAGI_2_ID, isMagi2Mode } from '@/lib/magi-2';
import { KLING_V45_ID, KLING_V45_MODES } from '@/config/fal-engines/kling-v4-5-preview';
import type {
  WorkspaceGenerationPresetId,
  WorkspaceShotSettings,
  WorkspaceWorkflowType,
} from '../workspace-types';

export type WorkspaceModelCertification = {
  modelId: string;
  blocks: Partial<Record<WorkspaceGenerationPresetId, readonly WorkspaceWorkflowType[]>>;
};

const VIDEO_TEXT_IMAGE_MODELS = [
  'pika-text-to-video',
  'veo-3-1',
  'veo-3-1-fast',
  'veo-3-1-lite',
  'gemini-omni-flash',
  'lumaRay2',
  'lumaRay2_flash',
  'luma-ray-3-2',
  'sora-2',
  'sora-2-pro',
  'kling-2-5-turbo',
  'kling-2-6-pro',
  'kling-3-pro',
  'kling-3-standard',
  'kling-3-4k',
  'kling-o3-standard',
  'kling-o3-pro',
  'kling-o3-4k',
  'happy-horse-1-1',
  'happy-horse-1-0',
  'wan-3',
  'wan-3-prime',
  'seedance-2-0',
  'seedance-2-0-fast',
  'seedance-2-0-mini',
  'seedance-2-0-fast-byteplus',
  'seedance-2-5',
  'wan-2-5',
  'wan-2-6',
  'ltx-2-fast',
  'ltx-2',
  'ltx-2-3-fast',
  'ltx-2-3',
  'minimax-h3',
  'minimax-hailuo-02-text',
] as const;

const REFERENCE_VIDEO_MODELS = new Set<string>([
  'veo-3-1',
  'veo-3-1-fast',
  'gemini-omni-flash',
  'sora-2-pro',
  'kling-o3-standard',
  'kling-o3-pro',
  'kling-o3-4k',
  'happy-horse-1-1',
  'happy-horse-1-0',
  'wan-3',
  'wan-3-prime',
  'seedance-2-0',
  'seedance-2-0-fast',
  'seedance-2-0-mini',
  'seedance-2-5',
  'wan-2-6',
  'minimax-h3',
]);

const CHARACTER_VIDEO_MODELS = new Set<string>([
  'kling-2-5-turbo',
  'kling-2-6-pro',
  'kling-3-pro',
  'kling-3-standard',
  'kling-3-4k',
  'kling-o3-standard',
  'kling-o3-pro',
  'kling-o3-4k',
  'happy-horse-1-1',
  'happy-horse-1-0',
  'ltx-2-fast',
  'ltx-2',
  'ltx-2-3-fast',
  'ltx-2-3',
]);
const VIDEO_EDIT_MODELS = new Set(['luma-ray-3-2', 'seedance-2-5', 'wan-3', 'wan-3-prime']);
const VIDEO_EXTEND_MODELS = new Set(['seedance-2-5', 'wan-3', 'wan-3-prime']);

// Conversation payload, quote and dispatch qualification is independent of Canvas UI qualification.
// These proofs only intersect the canonical published catalog; they do not define model capabilities.
const CONVERSATION_VIDEO_MODELS = new Set<string>([
  'seedance-2-5-flash',
  ...VIDEO_TEXT_IMAGE_MODELS,
  'kling-v4', 'kling-v4-flash',
  'kling-3-turbo-pro', 'kling-3-turbo-standard', 'minimax-h3-max',
  'ltx-2-5-fast', 'ltx-2-5-pro', 'grok-imagine-video-1-5', 'flux-3', 'flux-3-draft', 'flux-3-max',
]);
const CONVERSATION_REFERENCE_VIDEO_MODELS = new Set<string>([
  'seedance-2-5-flash',
  'kling-v4', 'kling-v4-flash',
  ...REFERENCE_VIDEO_MODELS, 'minimax-h3-max', 'grok-imagine-video-1-5', 'flux-3-max','flux-3','flux-3-draft',
]);
const CONVERSATION_VIDEO_EDIT_MODELS = new Set([
  'seedance-2-5-flash',
  'kling-v4',
  'gemini-omni-flash', 'lumaRay2', 'lumaRay2_flash', 'luma-ray-3-2',
  'kling-o3-standard', 'kling-o3-pro', 'kling-o3-4k', 'happy-horse-1-0',
  'seedance-2-0', 'seedance-2-0-fast', 'seedance-2-0-mini', 'seedance-2-5',
  'wan-3', 'wan-3-prime', 'ltx-2-3','flux-3','flux-3-draft','minimax-h3-max',
]);
const CONVERSATION_VIDEO_EXTEND_MODELS = new Set([
  'seedance-2-5-flash',
  'luma-ray-3-2',
  'veo-3-1', 'veo-3-1-fast', 'veo-3-1-lite', 'gemini-omni-flash',
  'seedance-2-0', 'seedance-2-0-fast', 'seedance-2-0-mini', 'seedance-2-5',
  'wan-3', 'wan-3-prime', 'ltx-2-3', 'flux-3', 'flux-3-draft',
]);
const CONVERSATION_AUDIO_TUPLES = new Set([
  'audio-music-only:music_only', 'audio-voice-only:voice_only', 'audio-sfx-only:sfx_only',
  'audio-song:song', 'audio-ambience:ambience_only',
  'audio-cinematic:cinematic', 'audio-cinematic-voice:cinematic_voice',
]);

export function isStudioConversationVideoModeCertified(modelId: string, mode: string): boolean {
  if (modelId === KLING_V45_ID) return KLING_V45_MODES.some(supported => supported === mode);
  if (isSeedance26EngineId(modelId)) return SEEDANCE_26_MODES.some(supported => supported === mode);
  if (isHappyWanEngineId(modelId)) return ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'].includes(mode);
  if (modelId === MAGI_2_ID) return isMagi2Mode(mode);
  switch (mode) {
    case 't2v': case 'i2v': case 'i2v_standard': case 'fl2v':
      return CONVERSATION_VIDEO_MODELS.has(modelId);
    case 'ref2v': case 'r2v':
      return CONVERSATION_REFERENCE_VIDEO_MODELS.has(modelId);
    case 'v2v': case 'retake': case 'reframe':
      return CONVERSATION_VIDEO_EDIT_MODELS.has(modelId);
    case 'extend':
      return CONVERSATION_VIDEO_EXTEND_MODELS.has(modelId);
    case 'a2v':
      return ['ltx-2-3', 'ltx-2-5-fast', 'ltx-2-5-pro'].includes(modelId);
    default:
      return false;
  }
}

export function isStudioConversationAudioModeCertified(modelId: string, mode: string): boolean {
  return CONVERSATION_AUDIO_TUPLES.has(`${modelId}:${mode}`);
}

const IMAGE_MODELS = [
  'luma-uni-1',
  'luma-uni-1-max',
  'nano-banana',
  'nano-banana-lite',
  'nano-banana-pro',
  'nano-banana-2',
  'nano-banana-2-1',
  'nano-banana-3',
  'gpt-image-2',
  'gpt-image-2-5-flare',
  'gpt-image-2-5-sunburst',
  'gpt-image-2-6-flare', 'gpt-image-2-6-sunburst',
  'seedream',
  'seedream-5-0-pro',
  'seedream-5-0-flash',
  'seedream-5-5',
  'kling-image-v4',
] as const;

const VIRTUAL_CERTIFICATIONS: WorkspaceModelCertification[] = [
  { modelId: 'audio-music-only', blocks: { 'audio-music': ['music_generation'] } },
  { modelId: 'audio-voice-only', blocks: { 'audio-voiceover': ['voiceover_generation'] } },
  { modelId: 'audio-sfx-only', blocks: { 'audio-sfx': ['sfx_generation'] } },
  { modelId: 'audio-cinematic', blocks: { 'audio-sound-design': ['cinematic_audio'] } },
  { modelId: 'audio-cinematic-voice', blocks: { 'audio-sound-design-voice': ['cinematic_voiceover'] } },
  { modelId: 'character-builder-tool', blocks: { 'character-builder': ['character_builder'] } },
  { modelId: 'storyboard-gpt-image-2', blocks: { storyboard: ['storyboard_generation'] } },
  { modelId: 'angle-flux-multiple-angles', blocks: { angle: ['angle_generation'] } },
  { modelId: 'angle-qwen-multiple-angles', blocks: { angle: ['angle_generation'] } },
  { modelId: 'upscale-image-seedvr', blocks: { 'upscale-image': ['image_upscale'] } },
  { modelId: 'upscale-image-topaz', blocks: { 'upscale-image': ['image_upscale'] } },
  { modelId: 'upscale-image-recraft-crisp', blocks: { 'upscale-image': ['image_upscale'] } },
  { modelId: 'upscale-video-seedvr', blocks: { 'upscale-video': ['video_upscale'] } },
  { modelId: 'upscale-video-flashvsr', blocks: { 'upscale-video': ['video_upscale'] } },
  { modelId: 'upscale-video-topaz', blocks: { 'upscale-video': ['video_upscale'] } },
  { modelId: 'studio-chat-openai', blocks: { 'chat-box': ['chat_completion'] } },
  { modelId: 'studio-chat-gemini', blocks: { 'chat-box': ['chat_completion'] } },
];

export const WORKSPACE_MODEL_CERTIFICATIONS: readonly WorkspaceModelCertification[] = [
  ...VIDEO_TEXT_IMAGE_MODELS.map((modelId): WorkspaceModelCertification => {
    const workflows: WorkspaceWorkflowType[] = ['text_to_video', 'image_to_video'];
    if (REFERENCE_VIDEO_MODELS.has(modelId)) workflows.push('storyboard_to_video');
    if (CHARACTER_VIDEO_MODELS.has(modelId)) workflows.push('character_to_video');
    return {
      modelId,
      blocks: {
        'generate-video': workflows,
        ...(VIDEO_EDIT_MODELS.has(modelId)
          ? { 'modify-video': ['video_to_video'] as const }
          : {}),
        ...(VIDEO_EXTEND_MODELS.has(modelId)
          ? { 'extend-video': ['video_to_video'] as const }
          : {}),
      },
    };
  }),
  ...IMAGE_MODELS.map((modelId): WorkspaceModelCertification => ({
    modelId,
    blocks: {
      'generate-image': ['text_to_image'],
      'modify-image': ['image_to_image'],
    },
  })),
  ...VIRTUAL_CERTIFICATIONS,
];

const CERTIFICATION_BY_MODEL = new Map(
  WORKSPACE_MODEL_CERTIFICATIONS.map((certification) => [certification.modelId, certification])
);

export function workspacePresetIdForSettings(
  settings: Pick<WorkspaceShotSettings, 'presetId' | 'workflowType'>
): WorkspaceGenerationPresetId | null {
  if (settings.presetId) return settings.presetId;

  const legacyPresetByWorkflow: Partial<Record<WorkspaceWorkflowType, WorkspaceGenerationPresetId>> = {
    text_to_video: 'generate-video',
    image_to_video: 'generate-video',
    storyboard_to_video: 'generate-video',
    character_to_video: 'generate-video',
    video_to_video: 'modify-video',
    text_to_image: 'generate-image',
    image_to_image: 'modify-image',
    image_upscale: 'upscale-image',
    video_upscale: 'upscale-video',
    music_generation: 'audio-music',
    voiceover_generation: 'audio-voiceover',
    sfx_generation: 'audio-sfx',
    cinematic_audio: 'audio-sound-design',
    cinematic_voiceover: 'audio-sound-design-voice',
    character_builder: 'character-builder',
    storyboard_generation: 'storyboard',
    angle_generation: 'angle',
    chat_completion: 'chat-box',
  };

  return legacyPresetByWorkflow[settings.workflowType] ?? null;
}

export function getWorkspaceCertifiedWorkflows({
  modelId,
  presetId,
}: {
  modelId: string;
  presetId: WorkspaceGenerationPresetId;
}): readonly WorkspaceWorkflowType[] {
  return CERTIFICATION_BY_MODEL.get(modelId)?.blocks[presetId] ?? [];
}

export function isWorkspaceModelCertifiedForBlock({
  modelId,
  presetId,
  workflowType,
}: {
  modelId: string;
  presetId: WorkspaceGenerationPresetId;
  workflowType?: WorkspaceWorkflowType;
}): boolean {
  const workflows = getWorkspaceCertifiedWorkflows({ modelId, presetId });
  return workflowType ? workflows.includes(workflowType) : workflows.length > 0;
}

export function isWorkspaceModelCertifiedForSettings({
  modelId,
  settings,
  workflows,
}: {
  modelId: string;
  settings: Pick<WorkspaceShotSettings, 'presetId' | 'workflowType'>;
  workflows?: readonly WorkspaceWorkflowType[];
}): boolean {
  const presetId = workspacePresetIdForSettings(settings);
  if (!presetId) return false;
  const certifiedWorkflows = getWorkspaceCertifiedWorkflows({ modelId, presetId });
  const candidateWorkflows = workflows?.length ? workflows : [settings.workflowType];
  return candidateWorkflows.some((workflow) => certifiedWorkflows.includes(workflow));
}
