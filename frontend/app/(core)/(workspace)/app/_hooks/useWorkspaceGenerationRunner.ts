import { useCallback, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { MultiPromptScene } from '@/components/Composer';
import type { KlingElementState } from '@/components/KlingElementsBuilder';
import type { EngineCaps, EngineModeUiCaps, Mode, PreflightResponse } from '@/types/engines';
import type { JobsPage } from '@/types/jobs';
import type { SelectedVideoPreview } from '@/lib/video-preview-group';
import type { SWRInfiniteKeyedMutator } from 'swr/infinite';
import type { LocalRender } from '../_lib/render-persistence';
import { emitClientMetric } from '../_lib/workspace-client-helpers';
import type { FormState } from '../_lib/workspace-form-state';
import { workspaceGenerateResolution } from '../_lib/workspace-generation-payload';
import { prepareGenerationInputs } from '../_lib/workspace-generation-inputs';
import {
  getLumaRay2GenerationContext,
  getStartRenderValidationMessage, getWorkspaceGenerationModeMessage,
  supportsNegativePromptInput,
} from '../_lib/workspace-generation-guards';
import type { WorkspaceInputFieldEntry, WorkspaceInputSchemaSummary } from '../_lib/workspace-input-schema';
import type { ReferenceAsset } from '../_lib/workspace-assets';
import type { WorkspaceCopy } from '../_lib/workspace-copy';
import type { WorkspaceFailureCopy } from '../_lib/workspace-failure-messages';
import { useWorkspaceSubmissionScope } from './useWorkspaceSubmissionScope';
import type { TopUpModalState } from './useWorkspacePricingGate';
import { useWorkspaceWalletPreflight } from './useWorkspaceWalletPreflight';
import { runWorkspaceGenerationIteration } from './workspace-generation-iteration-runner';

type MemberTier = 'Member' | 'Plus' | 'Pro';
type ShotType = 'customize' | 'intelligent';

type WorkspaceGenerationCopy = WorkspaceFailureCopy & Pick<WorkspaceCopy, 'wallet'>;

type WorkflowCopy = {
  audioUnsupported: string;
  addReferenceMediaBeforeAudio: string;
  addSourceVideo: (modeLabel: string) => string;
};

type MutateLatestJobs = SWRInfiniteKeyedMutator<JobsPage[]>;

type UseWorkspaceGenerationRunnerOptions = {
  creatorCreditsOnly?: boolean;
  audioWorkflowUnsupported: boolean;
  klingO3UnsupportedVideoReason?: string | null;
  form: FormState | null;
  activeMode: Mode;
  submissionMode: Mode;
  effectivePrompt: string;
  effectiveDurationSec: number;
  negativePrompt: string;
  selectedEngine: EngineCaps | null;
  preflight: PreflightResponse | null;
  accessToken: string | null;
  authChecked: boolean;
  memberTier: MemberTier;
  showComposerError: (message: string) => void;
  writeScopedStorage: (base: string, value: string | null) => void;
  mutateLatestJobs: MutateLatestJobs;
  inputSchemaSummary: WorkspaceInputSchemaSummary;
  extraInputFields: WorkspaceInputFieldEntry[];
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  setAuthModalOpen: Dispatch<SetStateAction<boolean>>;
  setPreflightError: Dispatch<SetStateAction<string | undefined>>;
  setTopUpModal: Dispatch<SetStateAction<TopUpModalState>>;
  setActiveGroupId: Dispatch<SetStateAction<string | null>>;
  setActiveBatchId: Dispatch<SetStateAction<string | null>>;
  setBatchHeroes: Dispatch<SetStateAction<Record<string, string>>>;
  setRenders: Dispatch<SetStateAction<LocalRender[]>>;
  onRenderStarted: () => void;
  setSelectedPreview: Dispatch<SetStateAction<SelectedVideoPreview | null>>;
  setViewMode: Dispatch<SetStateAction<'single' | 'quad'>>;
  rendersRef: MutableRefObject<LocalRender[]>;
  uiLocale: string;
  workflowCopy: WorkflowCopy;
  workspaceCopy: WorkspaceGenerationCopy;
  capability: EngineModeUiCaps | undefined;
  cfgScale: number | null;
  formatTakeLabel: (current: number, total: number) => string;
  primaryAssetFieldLabel: string;
  primaryAssetFieldIds: Set<string>;
  referenceAssetFieldIds: Set<string>;
  referenceAudioFieldIds: Set<string>;
  genericImageFieldIds: Set<string>;
  frameAssetFieldIds: Set<string>;
  allowsUnifiedVeoFirstLast: boolean;
  hasLastFrameInput: boolean;
  supportsAudioToggle: boolean;
  multiPromptActive: boolean;
  multiPromptInvalid: boolean;
  multiPromptError: string | null;
  multiPromptScenes: MultiPromptScene[];
  supportsKlingV3Controls: boolean;
  supportsKlingV3VoiceControl: boolean;
  isSeedance: boolean;
  isUnifiedSeedance: boolean;
  promptLength: number;
  promptCharLimitExceeded: boolean;
  promptMaxChars: number | null;
  voiceIds: string[];
  voiceControlEnabled: boolean;
  shotType: ShotType;
  klingElements: KlingElementState[];
};

export function useWorkspaceGenerationRunner({
  creatorCreditsOnly = false,
  audioWorkflowUnsupported,
  klingO3UnsupportedVideoReason,
  form,
  activeMode,
  submissionMode,
  effectivePrompt,
  effectiveDurationSec,
  negativePrompt,
  selectedEngine,
  preflight,
  accessToken,
  authChecked,
  memberTier,
  showComposerError,
  writeScopedStorage,
  mutateLatestJobs,
  inputSchemaSummary,
  extraInputFields,
  inputAssets,
  setAuthModalOpen,
  setPreflightError,
  setTopUpModal,
  setActiveGroupId,
  setActiveBatchId,
  setBatchHeroes,
  setRenders,
  onRenderStarted,
  setSelectedPreview,
  setViewMode,
  rendersRef,
  uiLocale,
  workflowCopy,
  workspaceCopy,
  capability,
  cfgScale,
  formatTakeLabel,
  primaryAssetFieldLabel,
  primaryAssetFieldIds,
  referenceAssetFieldIds,
  referenceAudioFieldIds,
  genericImageFieldIds,
  frameAssetFieldIds,
  allowsUnifiedVeoFirstLast,
  hasLastFrameInput,
  supportsAudioToggle,
  multiPromptActive,
  multiPromptInvalid,
  multiPromptError,
  multiPromptScenes,
  supportsKlingV3Controls,
  supportsKlingV3VoiceControl,
  isSeedance,
  isUnifiedSeedance,
  promptLength,
  promptCharLimitExceeded,
  promptMaxChars,
  voiceIds,
  voiceControlEnabled,
  shotType,
  klingElements,
}: UseWorkspaceGenerationRunnerOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submissionGuardRef = useRef(false);
  const { captureAttempt, isMounted } = useWorkspaceSubmissionScope({
    preflight, accessToken, authChecked,
    draft: { creatorCreditsOnly, form, engine: selectedEngine?.id, activeMode, submissionMode, effectivePrompt,
      effectiveDurationSec, negativePrompt, inputAssets, memberTier, cfgScale, supportsAudioToggle,
      multiPromptActive, multiPromptScenes, voiceIds, voiceControlEnabled, shotType, klingElements },
  });
  const { presentInsufficientFunds, verifyWalletBalance } = useWorkspaceWalletPreflight({
    creatorCreditsOnly,
    workspaceCopy,
    setTopUpModal,
    showComposerError,
  });
  const startRender = useCallback(async (canContinue?:()=>boolean) => {
    if (!form || !selectedEngine || canContinue?.() === false) return;
    const modeUnavailableMessage = getWorkspaceGenerationModeMessage(selectedEngine, submissionMode, uiLocale);
    if (modeUnavailableMessage) return showComposerError(modeUnavailableMessage);
    if (klingO3UnsupportedVideoReason) {
      showComposerError(klingO3UnsupportedVideoReason);
      return;
    }
    if (submissionGuardRef.current) return;
    submissionGuardRef.current = true;
    setIsSubmitting(true);
    const attempt = captureAttempt();

    try {
      const { supabase } = await import('@/lib/supabaseClient');
      if (!attempt.isCurrent()) return;
      const { data } = await supabase.auth.getSession();
      if (!attempt.isCurrent()) return;
      const token = data.session?.access_token ?? null;
      if (!token) {
        setAuthModalOpen(true);
        return;
      }
      const isSubmissionCurrent = () => attempt.isQuoteCurrent(token) && (canContinue?.() ?? true);
      if (!isSubmissionCurrent()) return;
      setPreflightError(undefined);
      const trimmedPrompt = effectivePrompt.trim();
      const trimmedNegativePrompt = negativePrompt.trim();
      const supportsNegativePrompt = supportsNegativePromptInput(inputSchemaSummary);
      const lumaContext = getLumaRay2GenerationContext({
        selectedEngineId: selectedEngine.id,
        submissionMode,
        form,
      });
      const validationMessage = getStartRenderValidationMessage({
        audioWorkflowUnsupported,
        audioUnsupportedMessage: workflowCopy.audioUnsupported,
        multiPromptActive,
        multiPromptInvalid,
        multiPromptError,
        promptLength,
        promptCharLimitExceeded,
        promptMaxChars,
        selectedEngineLabel: selectedEngine.label,
        trimmedPrompt,
        trimmedNegativePrompt,
        inputSchemaSummary,
        inputAssets,
        extraInputFields,
        form,
        lumaContext,
      });
      if (validationMessage) {
        showComposerError(validationMessage);
        return;
      }

      const iterationCount = Math.max(1, form.iterations ?? 1);
      const batchId = `batch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      if (iterationCount > 1) {
        const totalCents =
          typeof preflight?.pricing?.totalCents === 'number' ? preflight.pricing.totalCents * iterationCount : undefined;
        emitClientMetric('group_render_initiated', {
          batchId,
          iterations: iterationCount,
          engine: selectedEngine.id,
          total_cents: totalCents ?? null,
          currency: preflight?.pricing?.currency ?? preflight?.currency ?? 'USD',
        });
      }

      const paymentMode: 'wallet' | 'platform' = token ? 'wallet' : 'platform';
      const currencyCode = preflight?.pricing?.currency ?? preflight?.currency ?? 'USD';

      if (paymentMode === 'wallet') {
        const resolution = workspaceGenerateResolution({
          submissionMode, capability, inputSchema: selectedEngine.inputSchema, lumaContext, form,
        });
        const hasWalletBalance = await verifyWalletBalance({
          preflight, engineId: selectedEngine.id, resolution, iterationCount,
          currencyCode, accessToken: token, isCurrent: isSubmissionCurrent,
        });
        if (!hasWalletBalance || !isSubmissionCurrent()) return;
      }

      const generationInputs = prepareGenerationInputs({
        selectedEngineId: selectedEngine.id,
        selectedEngineLabel: selectedEngine.label,
        activeMode,
        submissionMode,
        form,
        inputSchema: selectedEngine.inputSchema,
        inputSchemaSummary,
        extraInputFields,
        inputAssets,
        primaryAssetFieldIds,
        referenceAssetFieldIds,
        genericImageFieldIds,
        frameAssetFieldIds,
        referenceAudioFieldIds,
        supportsKlingV3Controls,
        klingElements,
        multiPromptActive,
        multiPromptScenes,
      });
      if (!generationInputs.ok) {
        showComposerError(generationInputs.message);
        return;
      }

      for (let iterationIndex = 0; iterationIndex < iterationCount; iterationIndex += 1) {
        if (!isSubmissionCurrent()) return;
        void runWorkspaceGenerationIteration({
          isSubmissionCurrent,
          activeMode,
          allowsUnifiedVeoFirstLast,
          batchId,
          capability,
          cfgScale,
          currencyCode,
          effectiveDurationSec,
          effectivePrompt,
          form,
          formatTakeLabel,
          generationInputs,
          hasLastFrameInput,
          isSeedance,
          isUnifiedSeedance,
          iterationCount,
          iterationIndex,
          lumaContext,
          memberTier,
          mutateLatestJobs,
          paymentMode,
          creatorCreditsOnly,
          preflight,
          presentInsufficientFunds,
          primaryAssetFieldLabel,
          rendersRef,
          selectedEngine,
          setActiveBatchId,
          setActiveGroupId,
          setBatchHeroes,
          setRenders,
          onRenderStarted,
          setSelectedPreview,
          setViewMode,
          shotType,
          showComposerError,
          submissionMode,
          supportsAudioToggle,
          supportsKlingV3Controls,
          supportsKlingV3VoiceControl,
          supportsNegativePrompt,
          token,
          trimmedNegativePrompt,
          trimmedPrompt,
          uiLocale,
          voiceControlEnabled,
          voiceIds,
          workflowCopy,
          workspaceCopy,
          writeScopedStorage,
        });
      }
    } finally {
      submissionGuardRef.current = false;
      if (isMounted()) setIsSubmitting(false);
    }
  }, [
    creatorCreditsOnly,
    audioWorkflowUnsupported,
    klingO3UnsupportedVideoReason,
    form,
    activeMode,
    submissionMode,
    effectivePrompt,
    effectiveDurationSec,
    negativePrompt,
    selectedEngine,
    preflight,
    captureAttempt,
    isMounted,
    memberTier,
    showComposerError,
    writeScopedStorage,
    mutateLatestJobs,
    inputSchemaSummary,
    extraInputFields,
    inputAssets,
    setAuthModalOpen,
    setPreflightError,
    setActiveGroupId,
    setActiveBatchId,
    setBatchHeroes,
    setRenders,
    onRenderStarted,
    setSelectedPreview,
    setViewMode,
    rendersRef,
    uiLocale,
    workflowCopy,
    workspaceCopy,
    capability,
    cfgScale,
    formatTakeLabel,
    primaryAssetFieldLabel,
    primaryAssetFieldIds,
    referenceAssetFieldIds,
    referenceAudioFieldIds,
    genericImageFieldIds,
    frameAssetFieldIds,
    allowsUnifiedVeoFirstLast,
    hasLastFrameInput,
    supportsAudioToggle,
    multiPromptActive,
    multiPromptInvalid,
    multiPromptError,
    multiPromptScenes,
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    isSeedance,
    isUnifiedSeedance,
    promptLength,
    promptCharLimitExceeded,
    promptMaxChars,
    presentInsufficientFunds,
    voiceIds,
    voiceControlEnabled,
    verifyWalletBalance,
    shotType,
    klingElements,
  ]);
  return {
    isSubmitting,
    startRender,
  };
}
