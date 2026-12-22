import { rememberCreatePreferences } from '../_lib/workspace-create-continuity';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { isVideoSourceWorkflow } from '@/lib/video-source-workflow';
import { useCallback, useEffect, useMemo } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { MultiPromptScene } from '@/components/Composer';
import type { KlingElementState } from '@/components/KlingElementsBuilder';
import type { EngineCaps, EngineModeUiCaps, Mode } from '@/types/engines';
import type { ReferenceAsset } from '../_lib/workspace-assets';
import type { FormState } from '../_lib/workspace-form-state';
import type { WorkspaceWorkflowRequest } from '../_lib/workspace-hydration';
import { framesToSeconds } from '../_lib/workspace-engine-helpers';
import { createMultiPromptScene } from '../_lib/workspace-input-helpers';
import { resolveWorkspaceComposerFacts } from '../_lib/workspace-workflow-projection';
import {
  useWorkspaceEngineModeState,
  type WorkspaceComposerModeToggles,
  type WorkspaceComposerWorkflowCopy,
  type WorkspaceReferenceInputStatus,
} from './useWorkspaceEngineModeState';

import { useWorkspaceModifySourceDefaults } from './useWorkspaceModifySourceDefaults';

type ShotType = 'customize' | 'intelligent';

type UseWorkspaceComposerStateOptions = {
  engines: EngineCaps[];
  form: FormState | null;
  setForm: Dispatch<SetStateAction<FormState | null>>;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  setInputAssets?: Dispatch<SetStateAction<Record<string, (ReferenceAsset | null)[]>>>;
  inputAssetMutationRevision?: number;
  klingElements: KlingElementState[];
  prompt: string;
  multiPromptEnabled: boolean;
  setMultiPromptEnabled: Dispatch<SetStateAction<boolean>>;
  multiPromptScenes: MultiPromptScene[];
  setMultiPromptScenes: Dispatch<SetStateAction<MultiPromptScene[]>>;
  voiceIdsInput: string;
  shotType: ShotType;
  setShotType: Dispatch<SetStateAction<ShotType>>;
  effectiveRequestedEngineToken: string | null;
  requestedWorkflow?: WorkspaceWorkflowRequest | null;
  authChecked: boolean;
  hydratedForScope: string | null;
  storageScope: string;
  preserveStoredDraftRef: MutableRefObject<boolean>;
  requestedEngineOverrideIdRef: MutableRefObject<string | null>;
  requestedEngineOverrideTokenRef: MutableRefObject<string | null>;
  requestedModeOverrideRef: MutableRefObject<Mode | null>;
  writeStorage: (base: string, value: string | null) => void;
  uiLocale: string;
  workflowCopy: WorkspaceComposerWorkflowCopy;
  showNotice: (message: string) => void;
};

type UseWorkspaceComposerStateResult = {
  selectedEngine: EngineCaps | null;
  supportsKlingV3Controls: boolean;
  supportsKlingV3VoiceControl: boolean;
  isSeedance: boolean;
  isUnifiedSeedance: boolean;
  isUnifiedHappyHorse: boolean;
  isUnifiedKlingO3: boolean;
  isUnifiedGeminiOmni: boolean;
  klingO3UnsupportedVideoReason: string | null;
  klingO3DisabledEngineReasons: Record<string, string>;
  multiPromptTotalSec: number;
  multiPromptActive: boolean;
  multiPromptInvalid: boolean;
  multiPromptError: string | null;
  voiceIds: string[];
  voiceControlEnabled: boolean;
  promptMaxChars: number | null;
  promptCharLimitExceeded: boolean;
  seedValue: string;
  cameraFixedValue: boolean;
  safetyCheckerValue: boolean;
  effectivePrompt: string;
  referenceInputStatus: WorkspaceReferenceInputStatus;
  hasLastFrameInput: boolean;
  audioWorkflowLocked: boolean;
  audioWorkflowUnsupported: boolean;
  activeManualMode: Mode | null;
  activeMode: Mode;
  allowsUnifiedVeoFirstLast: boolean;
  usesCanonicalOpeningFrame: boolean;
  submissionMode: Mode;
  showSafetyCheckerControl: boolean;
  effectiveDurationSec: number;
  capability: EngineModeUiCaps | undefined;
  supportsAudioToggle: boolean;
  engineModeOptions: Mode[] | undefined;
  composerModeToggles: WorkspaceComposerModeToggles;
  showRetakeWorkflowAction: boolean;
  composerWorkflowNotice: string | null;
  handleMultiPromptAddScene: () => void;
  handleMultiPromptRemoveScene: (id: string) => void;
  handleMultiPromptUpdateScene: (
    id: string,
    patch: Partial<Pick<MultiPromptScene, 'prompt' | 'duration'>>
  ) => void;
  handleSeedChange: (value: string) => void;
  handleCameraFixedChange: (value: boolean) => void;
  handleSafetyCheckerChange: (value: boolean) => void;
  handleEngineChange: (engineId: string) => void;
  applyPreparedForm: (form: FormState) => void;
  beforeApplyPreparedForm: (form: FormState, transferCreateDraft?: boolean) => boolean;
  handleModeChange: (mode: Mode) => void;
  handleComposerModeToggle: (mode: Mode | null) => void;
  handleDurationChange: (raw: number | string) => void;
  handleFramesChange: (value: number) => void;
  handleResolutionChange: (resolution: string) => void;
  handleAspectRatioChange: (ratio: string) => void;
  handleFpsChange: (fps: number) => void;
};

export function useWorkspaceComposerState({
  engines,
  form,
  setForm,
  inputAssets,
  setInputAssets,
  inputAssetMutationRevision = 0,
  klingElements,
  prompt,
  multiPromptEnabled,
  setMultiPromptEnabled,
  multiPromptScenes,
  setMultiPromptScenes,
  voiceIdsInput,
  shotType,
  setShotType,
  effectiveRequestedEngineToken,
  requestedWorkflow,
  authChecked,
  hydratedForScope,
  storageScope,
  preserveStoredDraftRef,
  requestedEngineOverrideIdRef,
  requestedEngineOverrideTokenRef,
  requestedModeOverrideRef,
  writeStorage,
  uiLocale,
  workflowCopy,
  showNotice,
}: UseWorkspaceComposerStateOptions): UseWorkspaceComposerStateResult {
  const {
    selectedEngine,
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    isSeedance,
    isUnifiedSeedance,
    isUnifiedHappyHorse,
    isUnifiedKlingO3,
    isUnifiedGeminiOmni,
    klingO3UnsupportedVideoReason,
    klingO3DisabledEngineReasons,
    referenceInputStatus,
    primaryAudioDurationSec,
    primaryVideoDurationSec,
    hasLastFrameInput,
    audioWorkflowLocked,
    audioWorkflowUnsupported,
    activeManualMode,
    activeMode,
    allowsUnifiedVeoFirstLast,
    usesCanonicalOpeningFrame,
    submissionMode,
    showSafetyCheckerControl,
    capability,
    supportsAudioToggle,
    engineModeOptions,
    composerModeToggles,
    showRetakeWorkflowAction,
    composerWorkflowNotice,
    handleEngineChange,
    applyPreparedForm,
    beforeApplyPreparedForm,
    handleModeChange,
    handleComposerModeToggle,
  } = useWorkspaceEngineModeState({
    engines,
    form,
    setForm,
    inputAssets,
    setInputAssets,
    klingElements,
    shotType,
    setShotType,
    effectiveRequestedEngineToken,
    requestedWorkflow,
    authChecked,
    hydratedForScope,
    storageScope,
    preserveStoredDraftRef,
    requestedEngineOverrideIdRef,
    requestedEngineOverrideTokenRef,
    requestedModeOverrideRef,
    writeStorage,
    uiLocale,
    workflowCopy,
    showNotice,
  });
  useWorkspaceModifySourceDefaults({
    engine: selectedEngine, mode: submissionMode, inputAssets, mutationRevision: inputAssetMutationRevision,
    ready: authChecked && hydratedForScope === storageScope, scope: storageScope, form, setForm,
  });
  const {
    multiPromptActive,
    multiPromptTotalSec,
    multiPromptInvalid,
    multiPromptError,
    voiceIds,
    voiceControlEnabled,
    promptMaxChars,
    promptCharLimitExceeded,
    effectivePrompt,
    effectiveDurationSec,
  } = useMemo(
    () => resolveWorkspaceComposerFacts({
      engine: selectedEngine,
      form,
      workflow: {
        supportsKlingV3Controls, supportsKlingV3VoiceControl, submissionMode,
        primaryAudioDurationSec, primaryVideoDurationSec,
      },
      prompt, multiPromptEnabled, multiPromptScenes, voiceIdsInput,
    }),
    [
      selectedEngine, form, supportsKlingV3Controls, supportsKlingV3VoiceControl,
      submissionMode, primaryAudioDurationSec, primaryVideoDurationSec,
      prompt, multiPromptEnabled, multiPromptScenes, voiceIdsInput,
    ]
  );

  const seedValue =
    typeof form?.seed === 'number' && Number.isFinite(form.seed) ? String(form.seed) : '';
  const cameraFixedValue = typeof form?.cameraFixed === 'boolean' ? form.cameraFixed : false;
  const safetyCheckerValue = typeof form?.safetyChecker === 'boolean' ? form.safetyChecker : true;

  useEffect(() => {
    if (selectedEngine?.id !== 'kling-v4' && !supportsKlingV3Controls && multiPromptEnabled) {
      setMultiPromptEnabled(false);
    }
  }, [selectedEngine?.id, supportsKlingV3Controls, multiPromptEnabled, setMultiPromptEnabled]);

  useEffect(() => {
    if (!voiceControlEnabled) return;
    setForm((current) => {
      if (!current || current.audio) return current;
      return { ...current, audio: true };
    });
  }, [setForm, voiceControlEnabled]);

  const changingCreateSettings = !isVideoSourceWorkflow(activeManualMode ?? undefined) && activeManualMode !== 'retake';
  const handleDurationChange = useCallback(
    (raw: number | string) => {
      if (multiPromptActive) return;
      setForm((current) => {
        if (!current) return current;
        const wholeSeconds = selectedEngine?.id === 'kling-v4' || isKlingV45EngineId(selectedEngine?.id);
        const numeric = typeof raw === 'number' ? raw : wholeSeconds
          ? Number(raw) : Number(String(raw).replace(/[^\d.]/g, ''));
        const durationSec = wholeSeconds ? numeric : raw === 'auto' && isUnifiedSeedance && selectedEngine
          ? selectedEngine.maxDurationSec
          : Number.isFinite(numeric) ? Math.max(1, Math.round(numeric)) : current.durationSec;
        const duration = { durationSec, durationOption: raw, numFrames: null };
        return changingCreateSettings ? rememberCreatePreferences({ ...current, ...duration }, duration) : { ...current, ...duration };
      });
    },
    [multiPromptActive, setForm, isUnifiedSeedance, selectedEngine, changingCreateSettings]
  );

  const handleFramesChange = useCallback(
    (value: number) => {
      setForm((current) => {
        if (!current) return current;
        const safeFrames = Math.max(1, Math.round(value));
        const duration = { numFrames: safeFrames, durationSec: framesToSeconds(safeFrames), durationOption: safeFrames };
        return changingCreateSettings ? rememberCreatePreferences({ ...current, ...duration }, duration) : { ...current, ...duration };
      });
    },
    [setForm, changingCreateSettings]
  );

  const handleResolutionChange = useCallback(
    (resolution: string) => {
      setForm((current) => {
        if (!current) return current;
        if (!selectedEngine) return current;
        const allowed = capability?.resolution && capability.resolution.length ? capability.resolution : selectedEngine.resolutions;
        if (allowed.length && !allowed.includes(resolution)) {
          const fallback = allowed.includes(current.resolution) ? current.resolution : allowed[0];
          return fallback === current.resolution ? current : { ...current, resolution: fallback };
        }
        if (current.resolution === resolution) return current;
        return changingCreateSettings ? rememberCreatePreferences({ ...current, resolution }, { resolution }) : { ...current, resolution };
      });
    },
    [capability, selectedEngine, setForm, changingCreateSettings]
  );

  const handleAspectRatioChange = useCallback(
    (ratio: string) => {
      setForm((current) => {
        if (!current) return current;
        if (!selectedEngine) return current;
        const allowed =
          capability?.aspectRatio && capability.aspectRatio.length
            ? capability.aspectRatio
            : capability
              ? []
              : selectedEngine.aspectRatios;
        if (allowed.length && !allowed.includes(ratio)) {
          const fallback = allowed.includes(current.aspectRatio) ? current.aspectRatio : allowed[0];
          return fallback === current.aspectRatio ? current : { ...current, aspectRatio: fallback };
        }
        if (current.aspectRatio === ratio) return current;
        const next = { ...current, aspectRatio: ratio };
        return changingCreateSettings ? rememberCreatePreferences(next, { aspectRatio: ratio }) : next;
      });
    },
    [capability, selectedEngine, setForm, changingCreateSettings]
  );

  const handleFpsChange = useCallback(
    (fps: number) => {
      setForm((current) => {
        if (!current) return current;
        if (current.fps === fps) return current;
        return { ...current, fps };
      });
    },
    [setForm]
  );

  const handleMultiPromptAddScene = useCallback(() => {
    setMultiPromptScenes((previous) => [...previous, createMultiPromptScene()]);
  }, [setMultiPromptScenes]);

  const handleMultiPromptRemoveScene = useCallback(
    (id: string) => {
      setMultiPromptScenes((previous) => {
        const next = previous.filter((scene) => scene.id !== id);
        return next.length ? next : [createMultiPromptScene()];
      });
    },
    [setMultiPromptScenes]
  );

  const handleMultiPromptUpdateScene = useCallback(
    (id: string, patch: Partial<Pick<MultiPromptScene, 'prompt' | 'duration'>>) => {
      setMultiPromptScenes((previous) =>
        previous.map((scene) => (scene.id === id ? { ...scene, ...patch } : scene))
      );
    },
    [setMultiPromptScenes]
  );

  const handleSeedChange = useCallback(
    (value: string) => {
      setForm((current) => {
        if (!current) return current;
        const trimmed = value.trim();
        if (!trimmed) {
          return { ...current, seed: null };
        }
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) return current;
        if (parsed < 0 || parsed > 2147483647) return current;
        return { ...current, seed: Math.trunc(parsed) };
      });
    },
    [setForm]
  );

  const handleCameraFixedChange = useCallback(
    (value: boolean) => {
      setForm((current) => (current ? { ...current, cameraFixed: value } : current));
    },
    [setForm]
  );

  const handleSafetyCheckerChange = useCallback(
    (value: boolean) => {
      setForm((current) => (current ? { ...current, safetyChecker: value } : current));
    },
    [setForm]
  );

  return {
    selectedEngine,
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    isSeedance,
    isUnifiedSeedance,
    isUnifiedHappyHorse,
    isUnifiedKlingO3,
    isUnifiedGeminiOmni,
    klingO3UnsupportedVideoReason,
    klingO3DisabledEngineReasons,
    multiPromptTotalSec,
    multiPromptActive,
    multiPromptInvalid,
    multiPromptError,
    voiceIds,
    voiceControlEnabled,
    promptMaxChars,
    promptCharLimitExceeded,
    seedValue,
    cameraFixedValue,
    safetyCheckerValue,
    effectivePrompt,
    referenceInputStatus,
    hasLastFrameInput,
    audioWorkflowLocked,
    audioWorkflowUnsupported,
    activeManualMode,
    activeMode,
    allowsUnifiedVeoFirstLast,
    usesCanonicalOpeningFrame,
    submissionMode,
    showSafetyCheckerControl,
    effectiveDurationSec,
    capability,
    supportsAudioToggle,
    engineModeOptions,
    composerModeToggles,
    showRetakeWorkflowAction,
    composerWorkflowNotice,
    handleMultiPromptAddScene,
    handleMultiPromptRemoveScene,
    handleMultiPromptUpdateScene,
    handleSeedChange,
    handleCameraFixedChange,
    handleSafetyCheckerChange,
    handleEngineChange,
    applyPreparedForm,
    beforeApplyPreparedForm,
    handleModeChange,
    handleComposerModeToggle,
    handleDurationChange,
    handleFramesChange,
    handleResolutionChange,
    handleAspectRatioChange,
    handleFpsChange,
  };
}
