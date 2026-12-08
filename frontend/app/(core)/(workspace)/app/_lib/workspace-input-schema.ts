import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isHappyWanEngineId } from '@/lib/happywan';
import type {
  AssetFieldConfig,
  AssetFieldRole,
  ComposerPromotedAction,
} from '@/components/Composer';
import { localizeLtxField } from '@/lib/ltx-localization';
import { localizeFlux3MaxField } from '@/lib/flux-3-max-localization';
import { localizeSeedanceOutputField } from '@/lib/seedance-modelark-options';
import type { EngineCaps, EngineInputField, Mode } from '@/types/engines';
import { resolveActiveVideoInputField, VIDEO_MEDIA_FIELD_CANDIDATES } from '@/lib/video-input-schema';
import { isGeminiOmniUnifiedAssetField } from './gemini-omni-unified-workflow';
import { isKlingO3EngineId } from './kling-o3-unified-workflow';
import { hasMultimodalReferenceFields } from './workspace-multimodal-workflow';
import {
  normalizeFieldId,
  parseBooleanInput,
  PROMOTED_WORKFLOW_FIELD_IDS,
  STANDARD_ENGINE_FIELD_IDS,
} from './workspace-engine-helpers';
import type { FormState } from './workspace-form-state';
import { getEngineModeUnavailableMessage, isEngineModeRuntimeAvailable } from '@/lib/engine-mode-availability';
import { isVideoSourceWorkflow, VIDEO_CREATE_MODES } from '@/lib/video-source-workflow';

export type WorkspaceInputFieldEntry = {
  field: EngineInputField;
  required: boolean;
};

export type WorkspaceInputSchemaSummary = {
  assetFields: AssetFieldConfig[];
  promotedFields: WorkspaceInputFieldEntry[];
  secondaryFields: WorkspaceInputFieldEntry[];
  promptField?: EngineInputField;
  promptRequired: boolean;
  negativePromptField?: EngineInputField;
  negativePromptRequired: boolean;
};

export function resolveAssetFieldRole(field: EngineInputField, required: boolean): AssetFieldRole {
  const id = (field.id ?? '').toLowerCase();
  if (
    id.includes('first_frame') ||
    id.includes('last_frame') ||
    id.includes('start_image') ||
    id.includes('end_image') ||
    id === 'middle_image_url'
  ) {
    return 'frame';
  }
  if (id === 'image_urls' || id.endsWith('_image_urls')) return 'reference';
  if (id === 'video_urls' || id.endsWith('_video_urls')) return 'reference';
  if (id === 'audio_urls' || id.endsWith('_audio_urls')) return 'reference';
  if (id.includes('reference')) return 'reference';
  if (id === 'image_url' || id === 'input_image') return 'primary';
  if (required && field.type === 'image') return 'primary';
  if (field.type === 'image') return 'reference';
  return 'generic';
}

function assetDisplayPriority(field: EngineInputField): number {
  const id = (field.id ?? '').toLowerCase();
  if (id === 'image_url' || id === 'input_image' || id.includes('first_frame') || id.includes('start_image')) {
    return 10;
  }
  if (id.includes('last_frame') || id.includes('end_image')) {
    return 20;
  }
  if (id === 'video_url' || id === 'input_video' || id === 'video') {
    return 30;
  }
  return 100;
}

function orderCrossModeAssetFields(assetFields: AssetFieldConfig[], activeMode: Mode): AssetFieldConfig[] {
  if (activeMode !== 't2v') return assetFields;
  const ids = new Set(assetFields.map(({ field }) => field.id));
  if (!ids.has('video_url') || !ids.has('end_image_url')) return assetFields;
  return assetFields
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const priorityDelta = assetDisplayPriority(left.entry.field) - assetDisplayPriority(right.entry.field);
      return priorityDelta || left.index - right.index;
    })
    .map(({ entry }) => entry);
}

function klingO3UnifiedAssetPriority(field: EngineInputField): number {
  const id = (field.id ?? '').toLowerCase();
  if (id === 'image_urls' || id === 'reference_image_urls' || id === 'reference_images') return 10;
  if (id === 'image_url' || id === 'start_image_url' || id.includes('first_frame')) return 20;
  if (id === 'end_image_url' || id.includes('last_frame')) return 30;
  if (id === 'video_url' || id === 'input_video' || id === 'video') return 40;
  return 100;
}

function orderKlingO3UnifiedAssetFields(assetFields: AssetFieldConfig[]): AssetFieldConfig[] {
  return assetFields
    .map((entry, index) => ({ entry, index }))
    .sort((left, right) => {
      const priorityDelta = klingO3UnifiedAssetPriority(left.entry.field) - klingO3UnifiedAssetPriority(right.entry.field);
      return priorityDelta || left.index - right.index;
    })
    .map(({ entry }) => entry);
}

export function summarizeWorkspaceInputSchema({
  selectedEngine,
  activeMode,
  allowsUnifiedVeoFirstLast,
  usesCanonicalOpeningFrame = false,
  isUnifiedHappyHorse,
  isUnifiedSeedance,
  isUnifiedGeminiOmni,
  uiLocale,
}: {
  selectedEngine: EngineCaps | null;
  activeMode: Mode;
  allowsUnifiedVeoFirstLast: boolean;
  usesCanonicalOpeningFrame?: boolean;
  isUnifiedHappyHorse: boolean;
  isUnifiedSeedance: boolean;
  isUnifiedGeminiOmni: boolean;
  uiLocale: string;
}): WorkspaceInputSchemaSummary {
  const schema = selectedEngine?.inputSchema;
  if (!schema) {
    return {
      assetFields: [],
      promotedFields: [],
      secondaryFields: [],
      promptField: undefined,
      promptRequired: true,
      negativePromptField: undefined,
      negativePromptRequired: false,
    };
  }

  const allowsCrossModeAssets =
    activeMode === 't2v' &&
    Boolean(
      selectedEngine?.modes?.some(
        (mode) => mode === 'i2v' || mode === 'v2v' || mode === 'reframe' || mode === 'r2v' || mode === 'a2v'
      )
    );
  const isUnifiedKlingO3 = isKlingO3EngineId(selectedEngine?.id);
  const allowsMultimodalReferences = !isUnifiedSeedance && hasMultimodalReferenceFields([
    ...(schema.required ?? []), ...(schema.optional ?? []),
  ]);
  const unifiedFirstFrameField = allowsUnifiedVeoFirstLast
    ? resolveActiveVideoInputField({
        inputSchema: schema,
        mode: 'fl2v',
        type: 'image',
        candidateFieldIds: VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame,
      })
    : null;
  const appliesToMode = (field: EngineInputField) => {
    // Source-video workflows keep their own inputs, including supported optional references.
    // Cross-mode creation fields must not leak into Modify, Extend or Reframe.
    if (isVideoSourceWorkflow(activeMode)) return !field.modes?.length || field.modes.includes(activeMode);
    if (isKlingV4FalQueueEngineId(selectedEngine?.id) && (field.type === 'image' || field.type === 'video')) {
      return Boolean(field.modes?.some(mode => mode === 'i2v' || mode === 'ref2v'));
    }
    if ((selectedEngine?.id === 'wan-3' || selectedEngine?.id === 'wan-3-prime')
      && selectedEngine.modes.includes('ref2v') && ['file_url', 'web_url'].includes(field.id) && field.modes?.includes('ref2v')) return true;
    if (allowsMultimodalReferences
      && (field.type === 'image' || field.type === 'video' || field.type === 'audio')
      && field.modes?.some((mode) => selectedEngine?.modes.includes(mode))) {
      return !isHappyWanEngineId(selectedEngine?.id) || field.modes.some(mode => VIDEO_CREATE_MODES.includes(mode));
    }
    if (
      allowsUnifiedVeoFirstLast
      && unifiedFirstFrameField
      && (unifiedFirstFrameField.id !== 'first_frame_url' || usesCanonicalOpeningFrame)
      && field.id !== unifiedFirstFrameField.id
      && field.type === 'image'
      && field.modes?.includes('i2v')
      && VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame.includes(field.id as never)
    ) return false;
    if (!field.modes || field.modes.includes(activeMode)) return true;
    if (
      isUnifiedKlingO3 &&
      (field.type === 'image' || field.type === 'video') &&
      (field.modes.includes('i2v') || field.modes.includes('ref2v') || field.modes.includes('v2v'))
    ) {
      return true;
    }
    if (
      isUnifiedSeedance &&
      activeMode === 't2v' &&
      (field.type === 'image' || field.type === 'video' || field.type === 'audio') &&
      (field.modes.includes('i2v') ||
        field.modes.includes('ref2v') ||
        field.modes.includes('v2v'))
    ) {
      return true;
    }
    if (
      isUnifiedHappyHorse &&
      activeMode === 't2v' &&
      (field.type === 'image' || field.type === 'video') &&
      (field.modes.includes('i2v') || field.modes.includes('ref2v') || field.modes.includes('v2v'))
    ) {
      return true;
    }
    if (
      isUnifiedGeminiOmni &&
      (field.type === 'image' || field.type === 'video') &&
      isGeminiOmniUnifiedAssetField(field.id)
    ) {
      return true;
    }
    if (
      allowsUnifiedVeoFirstLast
      && (field.id === 'last_frame_url' || field.id === 'end_image_url' || field.id === 'start_image_url')
      && field.modes.includes('fl2v')
    ) return true;
    if (allowsUnifiedVeoFirstLast && field.id === 'first_frame_url' && field.modes.includes('fl2v')) return usesCanonicalOpeningFrame;
    if (!allowsCrossModeAssets) return false;
    if (field.type === 'image' && field.modes.includes('i2v')) return true;
    if (
      field.type === 'video' &&
      (field.modes.includes('r2v') || field.modes.includes('v2v') || field.modes.includes('reframe'))
    ) {
      return true;
    }
    if (field.type === 'audio' && field.modes.includes('a2v')) return true;
    return false;
  };
  const isRequired = (field: EngineInputField, origin: 'required' | 'optional') => {
    if (field.requiredInModes) {
      return field.requiredInModes.includes(activeMode);
    }
    return origin === 'required';
  };

  const assetFields: AssetFieldConfig[] = [];
  const promotedFields: WorkspaceInputFieldEntry[] = [];
  const secondaryFields: WorkspaceInputFieldEntry[] = [];
  let promptField: EngineInputField | undefined;
  let promptFieldOrigin: 'required' | 'optional' | undefined;
  let negativePromptField: EngineInputField | undefined;
  let negativePromptOrigin: 'required' | 'optional' | undefined;

  const ingest = (fields: EngineInputField[] | undefined, origin: 'required' | 'optional') => {
    if (!fields) return;
    fields.forEach((field) => {
      if (!appliesToMode(field)) return;
      const localizedField = localizeFlux3MaxField(localizeSeedanceOutputField(localizeLtxField(field, uiLocale, selectedEngine?.id), uiLocale), uiLocale, selectedEngine?.id);
      const normalizedId = normalizeFieldId(localizedField.id);
      const required = isRequired(localizedField, origin);
      if (localizedField.type === 'text') {
        const normalizedIdValue = (localizedField.id ?? '').toLowerCase();
        const normalizedIdCompact = normalizedIdValue.replace(/[^a-z0-9]/g, '');
        const normalizedLabel = (localizedField.label ?? '').toLowerCase();
        const normalizedLabelCompact = normalizedLabel.replace(/\s+/g, '');
        const hasNegativePromptCue = (value: string) =>
          value.includes('negativeprompt') ||
          (value.includes('negative') && value.includes('prompt')) ||
          value.includes('negprompt');
        const isNegative =
          normalizedIdValue === 'negative_prompt' ||
          hasNegativePromptCue(normalizedIdCompact) ||
          normalizedLabel.includes('negative prompt') ||
          hasNegativePromptCue(normalizedLabelCompact);
        if (isNegative) {
          if (!negativePromptField) {
            negativePromptField = localizedField;
            negativePromptOrigin = origin;
          }
          return;
        }
        const isPrompt = normalizedIdValue === 'prompt';
        if (isPrompt) {
          promptField = localizedField;
          promptFieldOrigin = origin;
        } else if (!STANDARD_ENGINE_FIELD_IDS.has(normalizedId)) {
          secondaryFields.push({ field: localizedField, required });
        }
        return;
      }
      if (localizedField.type === 'image' || localizedField.type === 'video' || localizedField.type === 'audio') {
        // Mode-specific definitions can share a slot; cross-mode entry still renders one picker.
        const existingIndex = assetFields.findIndex(({ field: existing }) => existing.id === localizedField.id);
        if (existingIndex >= 0) {
          const existing = assetFields[existingIndex].field;
          const priority = (candidate: EngineInputField) => !candidate.modes?.length || candidate.modes.includes(activeMode)
            ? 2 : !isVideoSourceWorkflow(activeMode) && candidate.modes.some(mode => !isVideoSourceWorkflow(mode)) ? 1 : 0;
          if (priority(localizedField) <= priority(existing)) return;
          assetFields.splice(existingIndex, 1);
        }
        if (isUnifiedKlingO3 && !isVideoSourceWorkflow(activeMode) && localizedField.id === 'start_image_url') {
          return;
        }
        const role = resolveAssetFieldRole(localizedField, required);
        const runtimeModes = localizedField.modes;
        const unavailable = Boolean(selectedEngine && runtimeModes?.length && runtimeModes.every((mode) => !isEngineModeRuntimeAvailable(selectedEngine, mode)));
        assetFields.push({ field: localizedField, required, role, ...(unavailable && selectedEngine && runtimeModes ? {
          disabled: true,
          disabledReason: getEngineModeUnavailableMessage(selectedEngine, runtimeModes[0], uiLocale) ?? undefined,
        } : {}) });
        return;
      }
      if (!STANDARD_ENGINE_FIELD_IDS.has(normalizedId)) {
        const isPromotedBooleanToggle =
          PROMOTED_WORKFLOW_FIELD_IDS.has(normalizedId) &&
          (
            localizedField.type === 'boolean' ||
            (
              localizedField.type === 'enum' &&
              Array.isArray(localizedField.values) &&
              localizedField.values.includes('true') &&
              localizedField.values.includes('false')
            )
          );
        if (isPromotedBooleanToggle) {
          promotedFields.push({ field: localizedField, required });
          return;
        }
        secondaryFields.push({ field: localizedField, required });
      }
    });
  };

  ingest(schema.required, 'required');
  ingest(schema.optional, 'optional');

  const operationPromptRequired = selectedEngine.activeVideoOperation ? selectedEngine.operationCaps?.[selectedEngine.activeVideoOperation]?.promptRequired : undefined;
  const promptRequired = promptField ? isRequired(promptField, promptFieldOrigin ?? 'optional') : operationPromptRequired ?? true;
  const negativePromptRequired = negativePromptField
    ? isRequired(negativePromptField, negativePromptOrigin ?? 'optional')
    : false;

  return {
    assetFields: isUnifiedKlingO3
      ? orderKlingO3UnifiedAssetFields(assetFields)
      : orderCrossModeAssetFields(assetFields, activeMode),
    promotedFields,
    secondaryFields,
    promptField,
    promptRequired,
    negativePromptField,
    negativePromptRequired,
  };
}

export function buildComposerPromotedActions({
  form,
  promotedFields,
  uiLocale,
  onToggle,
}: {
  form: FormState | null | undefined;
  promotedFields: WorkspaceInputFieldEntry[];
  uiLocale: string;
  onToggle: (field: EngineInputField, value: string) => void;
}): ComposerPromotedAction[] {
  if (!form) return [];
  return promotedFields.map(({ field }) => {
    const normalizedId = normalizeFieldId(field.id);
    const currentValue = parseBooleanInput(form.extraInputValues[field.id] ?? field.default);
    const active = currentValue ?? false;
    const promotedCopy =
      normalizedId === 'enhanceprompt'
        ? uiLocale === 'fr'
          ? {
              label: 'Améliorer',
              tooltip: 'Réécrit le prompt avant envoi pour un résultat plus propre.',
            }
          : uiLocale === 'es'
            ? {
                label: 'Mejorar',
                tooltip: 'Reescribe el prompt antes de enviarlo para un resultado más limpio.',
              }
            : {
                label: 'Improve',
                tooltip: 'Rewrites your prompt before sending it for a cleaner result.',
              }
        : normalizedId === 'autofix'
          ? uiLocale === 'fr'
            ? {
                label: 'Corriger si bloqué',
                tooltip: 'Si le prompt est bloqué, réessaie automatiquement avec une version sûre.',
              }
            : uiLocale === 'es'
              ? {
                  label: 'Corregir si bloquea',
                  tooltip: 'Si el prompt es bloqueado, reintenta automáticamente con una versión segura.',
                }
              : {
                  label: 'Fix if blocked',
                  tooltip: 'If the prompt is blocked, retry automatically with a safe rewrite.',
                }
        : {
              label: field.label,
              tooltip: field.description ?? field.label,
            };
    return {
      id: field.id,
      label: promotedCopy.label,
      tooltip: promotedCopy.tooltip,
      active,
      icon: normalizedId === 'autofix' ? 'shield' : 'sparkles',
      onToggle: () => onToggle(field, active ? 'false' : 'true'),
    };
  });
}
