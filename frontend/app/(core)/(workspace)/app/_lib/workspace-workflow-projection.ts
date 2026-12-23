import {videoDurationPolicy} from '@/lib/video-workflow-capabilities';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isHappyWanEngineId } from '@/lib/happywan';
import type { MultiPromptScene } from '@/components/Composer';
import { buildMultiPromptSummary, MULTI_PROMPT_MIN_SEC, MULTI_PROMPT_MAX_SEC } from './workspace-input-helpers';
import { getWorkspaceMultiPromptState } from './workspace-multi-prompt-state';
import type { KlingElementState } from '@/components/KlingElementsBuilder';
import {
  getUnifiedSeedanceMode,
  isUnifiedSeedanceEngineId,
} from '@/lib/seedance-workflow';
import {
  getUnifiedHappyHorseMode,
  isHappyHorseEngineId,
  supportsHappyHorseVideoEdit,
} from '@/lib/happy-horse-workflow';
import type { EngineCaps, Mode } from '@/types/engines';
import { resolveActiveVideoInputField, VIDEO_MEDIA_FIELD_CANDIDATES } from '@/lib/video-input-schema';
import {
  getKlingO3UnsupportedVideoReason,
  isKlingO3EngineId,
  resolveKlingO3UnifiedMode,
} from './kling-o3-unified-workflow';
import {
  isGeminiOmniEngineId,
  resolveGeminiOmniUnifiedMode,
} from './gemini-omni-unified-workflow';
import {
  isUnifiedMinimaxH3EngineId,
} from './minimax-h3-unified-workflow';
import { isVideoSourceWorkflow } from '@/lib/video-source-workflow';
import { resolveKlingV4CreateMode } from './workspace-kling-v4-media';
import { isKlingV45EngineId, isKlingV45PromptWithinLimit } from '@/lib/kling-v4-5-preview-controls';
import { supportsWorkspaceKlingV3Controls } from '@/lib/kling-subject-mode';
import { klingTakeMode } from './workspace-kling-v45';
import {
  getWorkspaceMediaFields,
  hasMultimodalReferenceFields,
  resolveMultimodalReferenceMode,
  workspaceAssetsSupportMode,
} from './workspace-multimodal-workflow';
import {
  getReferenceInputStatus,
  hasInputAssetInSlots,
  PRIMARY_IMAGE_SLOT_IDS,
  PRIMARY_VIDEO_SLOT_IDS,
  type ReferenceAsset,
} from './workspace-assets';
import type { FormState } from './workspace-form-state';
import {
  getEngineModeOptions,
  getModeCaps,
  isWorkspaceModeAvailable,
  supportsModeAudioControl,
  WORKSPACE_CREATE_MODES,
} from './workspace-engine-helpers';

/** Pure live/candidate workflow facts. Null inputs retain the live hydration fallback. */
export function resolveWorkspaceWorkflow({ engine: selectedEngine, capabilityEngine = selectedEngine, form, inputAssets, klingElements, requestedMode }: {
  requestedMode?: Mode | null;
  engine: EngineCaps | null;
  capabilityEngine?: EngineCaps | null;
  form: FormState | null;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  klingElements: KlingElementState[];
}) {
  const supportsKlingV3Controls = supportsWorkspaceKlingV3Controls(selectedEngine?.id);

  const supportsKlingV3VoiceControl = false;
  const supportsKlingV4Controls = selectedEngine?.id === 'kling-v4';

  const isSeedance = selectedEngine?.id === 'seedance-1-5-pro';

  const isUnifiedSeedance = isUnifiedSeedanceEngineId(selectedEngine?.id);

  const isUnifiedHappyHorse = isHappyHorseEngineId(selectedEngine?.id);

  const isUnifiedKlingO3 = isKlingO3EngineId(selectedEngine?.id);

  const isUnifiedGeminiOmni = isGeminiOmniEngineId(selectedEngine?.id);

  const isUnifiedMinimaxH3 = isUnifiedMinimaxH3EngineId(selectedEngine?.id);

  const klingO3UnsupportedVideoReason = getKlingO3UnsupportedVideoReason({ engine: selectedEngine, inputAssets, klingElements });

  const primaryAudioDurationSec = (() => {
    for (const entries of Object.values(inputAssets)) {
      for (const asset of entries) {
        if (asset?.kind === 'audio' && typeof asset.durationSec === 'number' && Number.isFinite(asset.durationSec)) {
          return Math.max(1, Math.round(asset.durationSec));
        }
      }
    }
    return null;
  })();

  const primaryVideoDurationSec = (() => {
    for (const fieldId of PRIMARY_VIDEO_SLOT_IDS) {
      const entries = inputAssets[fieldId] ?? [];
      for (const asset of entries) {
        if (asset?.kind === 'video' && typeof asset.durationSec === 'number' && Number.isFinite(asset.durationSec)) {
          return selectedEngine?.activeVideoOperation || isHappyWanEngineId(selectedEngine?.id)
            ? asset.durationSec : Math.ceil(asset.durationSec);
        }
      }
    }
    return null;
  })();

  // Operation schemas own active fields; navigation retains the full engine capability set.
  const workspaceExecutableModes = capabilityEngine ? capabilityEngine.modes.filter((mode) => isWorkspaceModeAvailable(capabilityEngine, mode)) : [];

  const engineModeOptions = getEngineModeOptions(capabilityEngine
    ? { ...capabilityEngine, modes: workspaceExecutableModes }
    : null);

  const referenceInputStatus = getReferenceInputStatus(inputAssets);

  const mediaFields = getWorkspaceMediaFields(selectedEngine);
  const hasMultimodalReferences = hasMultimodalReferenceFields(mediaFields);

  const hasPrimaryImageInput = hasInputAssetInSlots(inputAssets, [...PRIMARY_IMAGE_SLOT_IDS, 'start_image_url', 'first_frame_url'], 'image');

  const hasLastFrameInput = hasInputAssetInSlots(inputAssets, ['last_frame_url', 'end_image_url'], 'image');

  const implicitMode = (() => {
    if (!selectedEngine) return form?.mode ?? 't2v';
    if (isKlingV45EngineId(selectedEngine.id)) return klingTakeMode(inputAssets, requestedMode === 'i2v' && form?.mode === 'i2v');
    if (supportsKlingV4Controls || selectedEngine.id === 'kling-v4-flash') return resolveKlingV4CreateMode(inputAssets, klingElements);
    if (isUnifiedSeedance) {
      const inferred = getUnifiedSeedanceMode(inputAssets);
      // A linked 2.6 recipe intentionally carries no example media. Wait for
      // the owner's file before inferring a different mode or quoting text.
      if (isSeedance26EngineId(selectedEngine.id) && inferred === 't2v'
        && (requestedMode === 'i2v' || requestedMode === 'ref2v') && form?.mode === requestedMode
        && isWorkspaceModeAvailable(selectedEngine, requestedMode)) return requestedMode;
      return inferred;
    }
    if (isUnifiedKlingO3) {
      return resolveKlingO3UnifiedMode({
        engine: selectedEngine,
        inputAssets,
        klingElements,
      });
    }
    if (isUnifiedGeminiOmni) {
      return resolveGeminiOmniUnifiedMode({
        engine: selectedEngine,
        inputAssets,
        previousInteractionId: form?.extraInputValues.previous_interaction_id,
      });
    }
    if (isUnifiedHappyHorse && (form?.mode === 't2v' || !form?.mode)) {
      return getUnifiedHappyHorseMode(inputAssets, {
        supportsVideoEdit: supportsHappyHorseVideoEdit(selectedEngine.id),
      });
    }
    if ((selectedEngine.id === 'wan-3' || selectedEngine.id === 'wan-3-prime')
      && ['file_url', 'web_url'].some(id => {
        const value = form?.extraInputValues?.[id];
        return typeof value === 'string' && value.trim().length > 0;
      }) && isWorkspaceModeAvailable(selectedEngine, 'ref2v')) return 'ref2v';
    if (hasMultimodalReferences) {
      const mode = resolveMultimodalReferenceMode(selectedEngine, inputAssets);
      if (mode) return mode;
    }
    const modes = workspaceExecutableModes;
    const byKind: Mode =
      referenceInputStatus.hasAudio && modes.includes('a2v') ? 'a2v'
        : referenceInputStatus.hasVideo && modes.includes('v2v') ? 'v2v'
        : referenceInputStatus.hasVideo && modes.includes('r2v') ? 'r2v'
        : referenceInputStatus.hasVideo && modes.includes('reframe') ? 'reframe'
        : referenceInputStatus.hasImage && modes.includes('i2v') ? 'i2v'
        : modes.includes('t2v') ? 't2v' : modes[0] ?? 't2v';
    if ((byKind === 'i2v' && (hasPrimaryImageInput || (hasLastFrameInput && modes.includes('fl2v'))))
      || workspaceAssetsSupportMode(mediaFields, inputAssets, byKind)) return byKind;
    // An image in an exact reference slot does not imply an i2v start frame.
    return WORKSPACE_CREATE_MODES.find(mode =>
      modes.includes(mode) && workspaceAssetsSupportMode(mediaFields, inputAssets, mode),
    ) ?? byKind;
  })();

  const audioToVideoSupported = Boolean(selectedEngine?.modes.includes('a2v'));

  const audioWorkflowLocked = referenceInputStatus.hasAudio && audioToVideoSupported;

  const activeManualMode = (() => {
    if (!selectedEngine) return null;
    const currentMode = form?.mode ?? null;
    if (supportsKlingV4Controls || selectedEngine.id === 'kling-v4-flash') return currentMode === 'v2v' && selectedEngine.modes.includes(currentMode) ? currentMode : null;
    if (isUnifiedKlingO3 && form?.operation === 'kling-reference') return null;
    if (isUnifiedSeedance || isUnifiedKlingO3 || isUnifiedGeminiOmni) {
      return (currentMode === 'v2v' || currentMode === 'extend') && isWorkspaceModeAvailable(selectedEngine, currentMode)
        ? currentMode : null;
    }
    if ((selectedEngine.id === 'wan-3' || selectedEngine.id === 'wan-3-prime') && currentMode === 'ref2v') return null;
    if (hasMultimodalReferences && currentMode && !isVideoSourceWorkflow(currentMode)
      && !workspaceAssetsSupportMode(mediaFields, inputAssets, currentMode)) return null;
    if (referenceInputStatus.hasAudio
      && (!currentMode || !workspaceAssetsSupportMode(mediaFields, inputAssets, currentMode, 'audio'))) return null;
    if ((currentMode === 'v2v' ||
      currentMode === 'reframe' ||
      currentMode === 'ref2v' ||
      currentMode === 'fl2v' ||
      currentMode === 'extend' ||
      currentMode === 'retake') &&
      isWorkspaceModeAvailable(selectedEngine, currentMode)
      && workspaceExecutableModes.includes(currentMode)) {
      return currentMode;
    }
    return null;
  })();

  const activeMode: Mode = activeManualMode ?? implicitMode;
  const audioWorkflowUnsupported = referenceInputStatus.hasAudio && Boolean(selectedEngine)
    && !workspaceAssetsSupportMode(mediaFields, inputAssets, activeMode, 'audio');

  const unifiedFirstFrameField = resolveActiveVideoInputField({
    inputSchema: selectedEngine?.inputSchema,
    mode: 'fl2v',
    type: 'image',
    candidateFieldIds: VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame,
  });

  const hasUnifiedFirstFrameInput = Boolean(unifiedFirstFrameField
    && hasInputAssetInSlots(inputAssets, [unifiedFirstFrameField.id], 'image'));

  const allowsUnifiedVeoFirstLast = (() => {
    return Boolean(selectedEngine &&
      selectedEngine.modes.includes('fl2v') &&
      activeManualMode === null &&
      (activeMode === 't2v'
        || (activeMode === 'i2v'
          && (unifiedFirstFrameField?.id === 'first_frame_url'
            || hasUnifiedFirstFrameInput
            || hasLastFrameInput))));
  })();

  const submissionMode = (() => {
    if (allowsUnifiedVeoFirstLast && hasPrimaryImageInput && hasLastFrameInput) {
      return 'fl2v';
    }
    return activeMode;
  })();

  const showSafetyCheckerControl = (() => {
    const schema = selectedEngine?.inputSchema;
    if (!schema) return false;
    return [...(schema.required ?? []), ...(schema.optional ?? [])].some((field) => {
      if (field.id !== 'enable_safety_checker') return false;
      return !field.modes || field.modes.includes(submissionMode);
    });
  })();

  const capability = (() => {
    if (!selectedEngine) return undefined;
    return getModeCaps(selectedEngine, submissionMode);
  })();

  const supportsAudioToggle = Boolean(selectedEngine && supportsModeAudioControl(selectedEngine, submissionMode, capability));
  return {
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    isSeedance,
    isUnifiedSeedance,
    isUnifiedHappyHorse,
    isUnifiedKlingO3,
    isUnifiedGeminiOmni,
    isUnifiedMinimaxH3,
    klingO3UnsupportedVideoReason,
    primaryAudioDurationSec,
    primaryVideoDurationSec,
    workspaceExecutableModes,
    engineModeOptions,
    referenceInputStatus,
    hasLastFrameInput,
    implicitMode,
    audioWorkflowLocked,
    audioWorkflowUnsupported,
    activeManualMode,
    activeMode,
    allowsUnifiedVeoFirstLast,
    usesCanonicalOpeningFrame: hasUnifiedFirstFrameInput && unifiedFirstFrameField?.id === 'first_frame_url'
      && !hasInputAssetInSlots(inputAssets, ['image_url'], 'image'),
    submissionMode,
    showSafetyCheckerControl,
    capability,
    supportsAudioToggle
  };
}

export type WorkspaceWorkflowProjection = ReturnType<typeof resolveWorkspaceWorkflow>;

/** Composer facts shared with candidate quoting; effects remain in the live hook. */
export function resolveWorkspaceComposerFacts({
  engine: selectedEngine, form, workflow, prompt, multiPromptEnabled, multiPromptScenes, voiceIdsInput,
}: {
  engine: EngineCaps | null;
  form: FormState | null;
  workflow: Pick<WorkspaceWorkflowProjection, 'supportsKlingV3Controls' | 'supportsKlingV3VoiceControl' | 'submissionMode' | 'primaryAudioDurationSec' | 'primaryVideoDurationSec'>;
  prompt: string;
  multiPromptEnabled: boolean;
  multiPromptScenes: MultiPromptScene[];
  voiceIdsInput: string;
}) {
  const { supportsKlingV3Controls, supportsKlingV3VoiceControl, submissionMode, primaryAudioDurationSec, primaryVideoDurationSec } = workflow;
  const supportsKlingV4Controls = selectedEngine?.id === 'kling-v4';
  const multiPromptActive = Boolean((supportsKlingV3Controls || (supportsKlingV4Controls && submissionMode !== 'v2v')) && multiPromptEnabled);
  const multiPromptState = getWorkspaceMultiPromptState({
    active: multiPromptActive,
    scenes: multiPromptScenes,
    minDurationSec: MULTI_PROMPT_MIN_SEC,
    maxDurationSec: supportsKlingV4Controls ? 30 : MULTI_PROMPT_MAX_SEC,
    strictIntegerDurations: supportsKlingV4Controls,
  });
  const multiPromptTotalSec = multiPromptState.totalDurationSec;
  const multiPromptInvalid = multiPromptState.invalid;
  const multiPromptError = multiPromptState.error;
  const voiceIds = voiceIdsInput
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const voiceControlEnabled = Boolean(supportsKlingV3VoiceControl && voiceIds.length);
  const promptMaxChars = !multiPromptActive ? (selectedEngine?.inputLimits.promptMaxChars ?? null) : null;
  const promptCharLimitExceeded = isKlingV45EngineId(selectedEngine?.id)
    ? !isKlingV45PromptWithinLimit(prompt.trim())
    : typeof promptMaxChars === 'number' && promptMaxChars > 0 && prompt.length > promptMaxChars;
  const noPrompt = selectedEngine?.activeVideoOperation && ![...(selectedEngine.inputSchema?.required ?? []), ...(selectedEngine.inputSchema?.optional ?? [])].some(field => field.id === 'prompt');
  const effectivePrompt = noPrompt ? '' : multiPromptActive ? buildMultiPromptSummary(multiPromptScenes) : prompt;
  const effectiveDurationSec = (() => {
    if (multiPromptActive) return multiPromptTotalSec;
    if (supportsKlingV4Controls) return form?.durationSec ?? 0;
    if (submissionMode === 'a2v' && typeof primaryAudioDurationSec === 'number') return primaryAudioDurationSec;
    if (selectedEngine && videoDurationPolicy(selectedEngine,submissionMode,getModeCaps(selectedEngine,submissionMode))==='source_video'
      && typeof primaryVideoDurationSec==='number') return primaryVideoDurationSec;
    return form?.durationSec ?? 0;
  })();
  return { multiPromptActive, multiPromptTotalSec, multiPromptInvalid, multiPromptError, voiceIds, voiceControlEnabled, promptMaxChars, promptCharLimitExceeded, effectivePrompt, effectiveDurationSec };
}

export type WorkspaceComposerFacts = ReturnType<typeof resolveWorkspaceComposerFacts>;
