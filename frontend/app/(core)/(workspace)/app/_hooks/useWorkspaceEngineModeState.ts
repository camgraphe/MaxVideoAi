import { projectCreatePreferences, rememberCreatePreferences } from '../_lib/workspace-create-continuity';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { isKlingO3EngineId } from '../_lib/kling-o3-unified-workflow';
import { normalizeVideoOperation, resolveVideoOperationEngine } from '@/lib/video-operation';
import { isArchivedGenerationModel, archivedGenerationMessage } from '@/lib/model-generation-policy';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { KlingElementState } from '@/components/KlingElementsBuilder';
import type { EngineCaps, EngineModeUiCaps, Mode } from '@/types/engines';
import { getKlingO3DisabledEngineReasons } from '../_lib/kling-o3-unified-workflow';
import type { ReferenceAsset } from '../_lib/workspace-assets';
import type { FormState } from '../_lib/workspace-form-state';
import type { WorkspaceWorkflowRequest } from '../_lib/workspace-hydration';
import { resolveWorkspaceWorkflow, type WorkspaceWorkflowProjection } from '../_lib/workspace-workflow-projection';
import {
  buildComposerModeToggles,
  coerceFormState,
  coerceFormStateForEngineChange,
  getComposerWorkflowNotice,
  getPreferredEngineModeForEngineRequest,
  getPreferredEngineMode,
  getWorkspaceCreateMode,
  isWorkspaceModeAvailable,
  matchesEngineToken,
  resolveSelectedWorkspaceEngine,
  WORKSPACE_CREATE_MODES,
} from '../_lib/workspace-engine-helpers';
import { STORAGE_KEYS } from '../_lib/workspace-storage';
import { getWorkspaceMediaFields, workspaceAssetsSupportMode } from '../_lib/workspace-multimodal-workflow';
import { useWorkspaceSourceModeAssets } from './useWorkspaceSourceModeAssets';
import { resolveComposerWorkflowMode } from '@/lib/composer-workflow-mode';

type ShotType = 'customize' | 'intelligent';

export function supportsWorkspaceMultiPrompt(engine: EngineCaps, mode?: Mode): boolean {
  const fields = [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])];
  return fields.some((field) =>
    field.id === 'multi_prompt'
    && (!mode || !field.modes?.length || field.modes.includes(mode)));
}

export type WorkspaceComposerWorkflowCopy = Parameters<typeof buildComposerModeToggles>[0]['workflowCopy'] & {
  removeAudioToUseEdit: string;
};
export type WorkspaceReferenceInputStatus = WorkspaceWorkflowProjection['referenceInputStatus'];
export type WorkspaceComposerModeToggles = ReturnType<typeof buildComposerModeToggles>;

type UseWorkspaceEngineModeStateOptions = {
  engines: EngineCaps[];
  form: FormState | null;
  setForm: Dispatch<SetStateAction<FormState | null>>;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  setInputAssets?: Dispatch<SetStateAction<Record<string, (ReferenceAsset | null)[]>>>;
  klingElements: KlingElementState[];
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

type UseWorkspaceEngineModeStateResult = {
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
  referenceInputStatus: WorkspaceReferenceInputStatus;
  primaryAudioDurationSec: number | null;
  primaryVideoDurationSec: number | null;
  hasLastFrameInput: boolean;
  audioWorkflowLocked: boolean;
  audioWorkflowUnsupported: boolean;
  activeManualMode: Mode | null;
  activeMode: Mode;
  allowsUnifiedVeoFirstLast: boolean;
  usesCanonicalOpeningFrame: boolean;
  submissionMode: Mode;
  showSafetyCheckerControl: boolean;
  capability: EngineModeUiCaps | undefined;
  supportsAudioToggle: boolean;
  engineModeOptions: Mode[] | undefined;
  composerModeToggles: WorkspaceComposerModeToggles;
  showRetakeWorkflowAction: boolean;
  composerWorkflowNotice: string | null;
  handleEngineChange: (engineId: string) => void;
  applyPreparedForm: (form: FormState) => void;
  beforeApplyPreparedForm: (form: FormState, transferCreateDraft?: boolean) => boolean;
  handleModeChange: (mode: Mode) => void;
  handleComposerModeToggle: (mode: Mode | null) => void;
};

function hasFormStateChanged(previous: FormState, next: FormState): boolean {
  return (
    previous.engineId !== next.engineId ||
    previous.mode !== next.mode ||
    previous.operation !== next.operation ||
    previous.durationSec !== next.durationSec ||
    previous.durationOption !== next.durationOption ||
    previous.numFrames !== next.numFrames ||
    previous.resolution !== next.resolution ||
    previous.aspectRatio !== next.aspectRatio ||
    previous.fps !== next.fps ||
    previous.iterations !== next.iterations ||
    previous.seedLocked !== next.seedLocked ||
    previous.loop !== next.loop ||
    previous.audio !== next.audio ||
    previous.seed !== next.seed ||
    previous.cameraFixed !== next.cameraFixed ||
    previous.safetyChecker !== next.safetyChecker
  );
}

export function useWorkspaceEngineModeState({
  engines,
  form,
  setForm,
  inputAssets,
  setInputAssets,
  klingElements,
  shotType,
  setShotType,
  effectiveRequestedEngineToken,
  requestedWorkflow = null,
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
}: UseWorkspaceEngineModeStateOptions): UseWorkspaceEngineModeStateResult {
  const engineOverride = useMemo<EngineCaps | null>(() => {
    if (!effectiveRequestedEngineToken) return null;
    if (!engines.length) return null;
    return engines.find((engine) => matchesEngineToken(engine, effectiveRequestedEngineToken)) ?? null;
  }, [engines, effectiveRequestedEngineToken]);

  const capabilityEngine = useMemo(() => resolveSelectedWorkspaceEngine({engines,form,engineOverride}),[engines,form,engineOverride]);
  const selectedEngine = useMemo<EngineCaps | null>(() => {
    const engine = capabilityEngine;
    if (!engine || !form?.operation) return engine;
    return resolveVideoOperationEngine(engine, form.mode, form.operation);
  }, [capabilityEngine, form]);
  // An image workflow link waits for one opening frame. After that, removing all frames returns to text.
  const takeRequest = requestedWorkflow && isKlingV45EngineId(selectedEngine?.id) && requestedWorkflow.mode === 'i2v'
    ? JSON.stringify([storageScope, requestedWorkflow]) : null;
  const suppliedFrameRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!takeRequest) suppliedFrameRequest.current = null;
    else if (inputAssets.image_url?.some(Boolean)) suppliedFrameRequest.current = takeRequest;
  }, [inputAssets, takeRequest]);
  const requestedMode = selectedEngine && requestedWorkflow && matchesEngineToken(selectedEngine, requestedWorkflow.engineToken)
    && (!takeRequest || suppliedFrameRequest.current !== takeRequest)
    ? requestedWorkflow.mode : null;
  const {
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    isSeedance,
    isUnifiedSeedance,
    isUnifiedHappyHorse,
    isUnifiedKlingO3,
    isUnifiedGeminiOmni,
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
    usesCanonicalOpeningFrame,
    submissionMode,
    showSafetyCheckerControl,
    capability,
    supportsAudioToggle,
  } = useMemo(
    () => resolveWorkspaceWorkflow({ engine: selectedEngine, capabilityEngine, form, inputAssets, klingElements, requestedMode }),
    [selectedEngine, capabilityEngine, form, inputAssets, klingElements, requestedMode]
  );

  const prepareModeAssets = useWorkspaceSourceModeAssets({
    engine: capabilityEngine, mode: activeManualMode ?? undefined, scope: storageScope, assets: inputAssets, form, setAssets: setInputAssets,
    onWarning: reason => showNotice(reason === 'uploading'
      ? uiLocale === 'fr' ? 'Terminez ou annulez l’import ou la préparation de l’extrait avant de changer de mode. Le mode actuel est conservé.'
        : uiLocale === 'es' ? 'Termina o cancela la subida o la preparación del extracto antes de cambiar de modo. Se mantiene el modo actual.'
          : 'Finish or cancel the upload or excerpt preparation before switching modes. Your current mode is kept.'
      : uiLocale === 'fr' ? 'Impossible d’enregistrer les références et les réglages dans cette session. Le mode et la source actuels sont conservés. Vérifiez le stockage du navigateur, puis réessayez.'
        : uiLocale === 'es' ? 'No se pudieron guardar las referencias y los ajustes en esta sesión. Se mantienen el modo y la fuente actuales. Comprueba el almacenamiento del navegador y vuelve a intentarlo.'
          : 'Could not save references and settings in this session. Your current mode and source are kept. Check browser storage and try again.'),
  });

  const klingO3DisabledEngineReasons = useMemo(
    () => getKlingO3DisabledEngineReasons({ engines: engines.filter(engine => engine.id === form?.engineId), inputAssets, klingElements }),
    [engines, form?.engineId, inputAssets, klingElements]
  );

  useEffect(() => {
    if (form?.engineId === 'pika-image-to-video') {
      setForm((current) => {
        if (!current || current.engineId !== 'pika-image-to-video') return current;
        return { ...current, engineId: 'pika-text-to-video' };
      });
    }
  }, [form?.engineId, setForm]);

  useEffect(() => {
    if (!selectedEngine || !form) return;
    if (activeManualMode) return;
    if (form.mode === implicitMode) return;
    setForm((current) => {
      if (!current || current.mode === implicitMode) return current;
      return coerceFormState(engines.find(engine => engine.id === selectedEngine.id) ?? selectedEngine, implicitMode, { ...current, mode: implicitMode,
        ...(isUnifiedKlingO3 && implicitMode === 'v2v' ? {operation:'kling-reference'} : {}) });
    });
  }, [activeManualMode, form, implicitMode, selectedEngine, setForm, engines, isUnifiedKlingO3]);

  useEffect(() => {
    if (!supportsKlingV3Controls) return;
    if (activeMode !== 'i2v') return;
    if (shotType !== 'customize') {
      setShotType('customize');
    }
  }, [activeMode, setShotType, shotType, supportsKlingV3Controls]);

  const beforeApplyPreparedForm = useCallback((prepared: FormState, transferCreateDraft = false) => {
    const nextEngine = engines.find(engine => engine.id === prepared.engineId);
    if (!nextEngine) return false;
    const target = resolveWorkspaceWorkflow({ engine: nextEngine, form: prepared, inputAssets: {}, klingElements: [] }).activeManualMode;
    // Model review applies all prepared fields together after this guard. Capture
    // the departing source without changing any current setter or its scenario.
    return Boolean(prepareModeAssets(target, nextEngine, false, transferCreateDraft));
  }, [engines, prepareModeAssets]);

  const applyPreparedForm = useCallback((prepared: FormState) => {
    requestedEngineOverrideIdRef.current = null;
    requestedEngineOverrideTokenRef.current = null;
    requestedModeOverrideRef.current = null;
    preserveStoredDraftRef.current = false;
    setForm(prepared);
  }, [requestedEngineOverrideIdRef, requestedEngineOverrideTokenRef, requestedModeOverrideRef, preserveStoredDraftRef, setForm]);

  const handleEngineChange = useCallback(
    (engineId: string) => {
      const nextEngine = engines.find((entry) => entry.id === engineId);
      if (!nextEngine || nextEngine.id === form?.engineId) return;
      const disabledReason = klingO3DisabledEngineReasons[nextEngine.id];
      if (disabledReason) {
        showNotice(disabledReason);
        return;
      }
      const createMode = getWorkspaceCreateMode(nextEngine);
      if (!createMode) { showNotice(uiLocale === 'fr' ? 'Créer est indisponible pour ce modèle.' : uiLocale === 'es' ? 'Crear no está disponible para este modelo.' : 'Create is unavailable for this model.'); return; }
      const prepared = prepareModeAssets(null, nextEngine);
      if (!prepared) return;
      requestedEngineOverrideIdRef.current = null;
      requestedEngineOverrideTokenRef.current = null;
      requestedModeOverrideRef.current = null;
      preserveStoredDraftRef.current = false;
      setForm((current) => {
        const candidate = prepared.form ?? current ?? null;
        const next = coerceFormStateForEngineChange(nextEngine, createMode, candidate ? rememberCreatePreferences({ ...candidate, operation: undefined }) : null);
        return projectCreatePreferences({ ...next, audio: true }, nextEngine, createMode);
      });
    },
    [
      engines,
      form?.engineId,
      prepareModeAssets,
      uiLocale,
      klingO3DisabledEngineReasons,
      preserveStoredDraftRef,
      requestedEngineOverrideIdRef,
      requestedEngineOverrideTokenRef,
      requestedModeOverrideRef,
      setForm,
      showNotice,
    ]
  );

  const appliedEngineRequestRef = useRef<string | null>(null);
  useEffect(() => {
    if (!effectiveRequestedEngineToken) {
      appliedEngineRequestRef.current = null;
      return;
    }
    if (!engineOverride || !authChecked || hydratedForScope !== storageScope || !form) return;
    const requestKey = JSON.stringify([storageScope, effectiveRequestedEngineToken]);
    if (appliedEngineRequestRef.current === requestKey) return;
    // A link selects the initial model once. Later gallery recalls and manual
    // choices own the draft, including when the catalogue revalidates.
    appliedEngineRequestRef.current = requestKey;
    setForm((current) => {
      const candidate = current ?? null;
      if (candidate?.engineId === engineOverride.id) return candidate;
      const preferredMode = getPreferredEngineModeForEngineRequest({
        engine: engineOverride,
        requestedMode: requestedModeOverrideRef.current,
        carryoverMode: candidate?.mode ?? null,
      });
      const nextState = coerceFormStateForEngineChange(engineOverride, preferredMode, candidate);
      if (process.env.NODE_ENV !== 'production') {
        console.log('[generate] engine override applied', {
          previous: candidate?.engineId,
          next: nextState.engineId,
        });
      }
      const shouldPersistRequestedEngine =
        !preserveStoredDraftRef.current ||
        candidate?.engineId !== nextState.engineId ||
        candidate?.mode !== nextState.mode;
      if (shouldPersistRequestedEngine) {
        queueMicrotask(() => {
          try {
            writeStorage(STORAGE_KEYS.form, JSON.stringify(nextState));
          } catch {
            // noop
          }
        });
      }
      return nextState;
    });
  }, [engineOverride, effectiveRequestedEngineToken, authChecked, hydratedForScope, storageScope, form, preserveStoredDraftRef, requestedModeOverrideRef, setForm, writeStorage]);

  const appliedWorkflowRequestRef = useRef<string | null>(null);
  useEffect(() => {
    if (!requestedWorkflow) {
      appliedWorkflowRequestRef.current = null;
      return;
    }
    if (!authChecked || hydratedForScope !== storageScope || !form) return;
    const requestKey = JSON.stringify([storageScope, requestedWorkflow.engineToken, requestedWorkflow.mode, requestedWorkflow.mediaToken, requestedWorkflow.operation, requestedWorkflow.resolution]);
    if (appliedWorkflowRequestRef.current === requestKey) return;
    const engine = engines.find((entry) => matchesEngineToken(entry, requestedWorkflow.engineToken));
    if (!engine) return;
    // Same-engine navigation still selects a workflow. Consume it once so later user
    // choices survive rerenders, while another gallery card (media token) applies again.
    appliedWorkflowRequestRef.current = requestKey;
    setForm((current) => {
      if (!current) return current;
      const mode = getPreferredEngineModeForEngineRequest({ engine, requestedMode: requestedWorkflow.mode, carryoverMode: current.mode });
      let operation;
      const requestedOperation = requestedWorkflow.operation ?? (!isKlingO3EngineId(engine.id)
        ? Object.values(engine.operationCaps ?? {}).find(value => value.mode === mode && value.defaultForMode)?.operation
        : undefined);
      try { operation = normalizeVideoOperation(engine.id, mode, requestedOperation); } catch { return current; }
      const base = current.engineId === engine.id && current.mode === mode && current.operation === operation
        ? current : coerceFormStateForEngineChange(engine, mode, { ...current, operation });
      const resolution = requestedWorkflow.resolution;
      if (!resolution || !isKlingV45EngineId(engine.id) || !engine.resolutions.includes(resolution) || base.resolution === resolution) return base;
      return rememberCreatePreferences({ ...base, resolution }, { resolution });
    });
  }, [authChecked, engines, form, hydratedForScope, requestedWorkflow, setForm, storageScope]);

  const handleModeChange = useCallback(
    (mode: Mode) => {
      if (!selectedEngine) return;
      if (!capabilityEngine || (isKlingV4FalQueueEngineId(selectedEngine.id) ? !selectedEngine.modes.includes(mode) : !workspaceExecutableModes.includes(mode) || !isWorkspaceModeAvailable(capabilityEngine, mode))) return;
      const nextMode = getPreferredEngineMode(capabilityEngine, mode);
      const prepared = prepareModeAssets(nextMode);
      if (!prepared) return;
      setForm((current) => {
        const candidate = prepared.form ?? current;
        return coerceFormState(capabilityEngine, nextMode, candidate ? { ...candidate, mode: nextMode } : null);
      });
    },
    [selectedEngine, capabilityEngine, setForm, workspaceExecutableModes, prepareModeAssets]
  );

  const composerModeToggles = useMemo(
    () =>
      buildComposerModeToggles({
        selectedEngine:capabilityEngine,
        audioWorkflowLocked,
        uiLocale,
        workflowCopy,
      }),
    [audioWorkflowLocked, capabilityEngine, uiLocale, workflowCopy]
  );

  const showRetakeWorkflowAction = Boolean(selectedEngine?.id === 'ltx-2-3' && selectedEngine.modes.includes('retake'));

  const composerWorkflowNotice = useMemo(
    () =>
      isArchivedGenerationModel(selectedEngine?.id) ? archivedGenerationMessage(uiLocale) : getComposerWorkflowNotice({
        selectedEngine,
        hasAudioInput: referenceInputStatus.hasAudio,
        audioWorkflowUnsupported,
        workflowCopy,
      }),
    [audioWorkflowUnsupported, referenceInputStatus.hasAudio, selectedEngine, workflowCopy, uiLocale]
  );

  const handleComposerModeToggle = useCallback(
    (mode: Mode | null) => {
      if (!selectedEngine) return;
      // Selecting the current Create group must not rewrite its generation mode
      // or canonical fields. Explicit Reference buttons remain separate groups.
      if (mode === null && resolveComposerWorkflowMode(composerModeToggles, activeManualMode) === null) return;
      if (
        referenceInputStatus.hasAudio &&
        !workspaceAssetsSupportMode(getWorkspaceMediaFields(selectedEngine), inputAssets, mode ?? implicitMode, 'audio') &&
        (mode === 'v2v' || mode === 'reframe' || mode === 'extend' || mode === 'retake')
      ) {
        showNotice(workflowCopy.removeAudioToUseEdit);
        return;
      }
      if (mode && (!capabilityEngine || (isKlingV4FalQueueEngineId(selectedEngine.id) ? !selectedEngine.modes.includes(mode) : !workspaceExecutableModes.includes(mode) || !isWorkspaceModeAvailable(capabilityEngine, mode)))) return;
      const base = engines.find(engine => engine.id === selectedEngine.id) ?? selectedEngine;
      const prepared = prepareModeAssets(mode);
      if (!prepared) return;
      // A recalled explicit Create mode can use different canonical fields from
      // inferred Create. Restore that mode before schema pruning sees its inputs.
      const restoredCreateMode = prepared.form?.mode;
      const nextMode = mode ?? (restoredCreateMode && WORKSPACE_CREATE_MODES.includes(restoredCreateMode)
        && workspaceExecutableModes.includes(restoredCreateMode) ? restoredCreateMode
        : resolveWorkspaceWorkflow({ engine: base, form: form ? { ...form, mode: 't2v', operation: undefined } : null,
          inputAssets: prepared.assets, klingElements }).implicitMode);
      setForm((current) => {
        const candidate = prepared.form ?? current;
        return coerceFormState(base, nextMode, candidate ? { ...candidate, mode: nextMode,
          ...(isUnifiedKlingO3 ? { operation: mode === 'v2v' ? 'kling-edit' : nextMode === 'v2v' ? 'kling-reference' : undefined } : {}) } : null);
      });
    },
    [implicitMode, inputAssets, referenceInputStatus.hasAudio, selectedEngine, capabilityEngine, setForm, showNotice, workflowCopy, workspaceExecutableModes, engines, isUnifiedKlingO3, prepareModeAssets, form, klingElements, composerModeToggles, activeManualMode]
  );

  const formEngineId = form?.engineId;
  useEffect(() => {
    if (!selectedEngine || !authChecked || !formEngineId) return;
    setForm((current) => {
      const candidate = current ?? null;
      if (!candidate || candidate.engineId !== formEngineId) return candidate;
      const nextMode = getPreferredEngineMode(selectedEngine, candidate?.mode ?? null);
      const normalizedPrevious = candidate ? { ...candidate, mode: nextMode } : null;
      const nextState = coerceFormState(selectedEngine, nextMode, normalizedPrevious);
      return hasFormStateChanged(candidate, nextState) ? nextState : candidate;
    });
  }, [selectedEngine, authChecked, setForm, formEngineId]);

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
  };
}
