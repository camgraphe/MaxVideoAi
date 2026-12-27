import { KLING_IMAGE_V4_ID } from '@/lib/image/kling-image-v4';
import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { KLING_V45_DEFAULTS, isKlingV45PromptWithinLimit } from '@/lib/kling-v4-5-preview-controls';
import { KLING_V45_ID, KLING_V45_PROMPT_MAX_CHARS } from '@/config/fal-engines/kling-v4-5-preview';
import { HAPPYWAN_PROMPT_MAX_CHARS, isHappyWanEngineId } from '@/lib/happywan';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { KLING_V4_PROMPT_MAX_CHARS } from '@/config/fal-engines/kling-v4';
import { NANO21_ENGINE_ID, normalizeNano21Settings, assertNano21Scenario, assertNano21UnsupportedFields } from '@/lib/nano-banana-2-1';
import {
  NANO_BANANA_3_ENGINE_ID, assertNanoBanana3Scenario, assertNanoBanana3UnsupportedFields, normalizeNanoBanana3Settings,
} from '@/lib/image/nano-banana-3';
import { withoutRetiredOutputControls } from '@/lib/generation-output-policy';
import { isH3SourceOperation } from '@/lib/h3-source-operations';
import { klingOwnedElementsSchema, validateOwnedKlingElements } from '@/lib/kling-owned-elements';
import { normalizeVideoOperation } from '@/lib/video-operation';
import { createHash } from 'node:crypto';

import type {
  CanonicalGenerationMode,
  CanonicalGenerationSubject,
  CanonicalGenerationMultiPromptScene,
  CanonicalGenerationReference,
  CanonicalGenerationReferenceRole,
  CanonicalReferenceMediaKind,
  CanonicalGenerationRequest,
  CanonicalGenerationSettingValue,
  CanonicalGenerationSurface,
} from './generation-types';
import {
  CANONICAL_GENERATION_MODES,
  CANONICAL_IMAGE_GENERATION_MODES,
  CANONICAL_VIDEO_GENERATION_MODES,
} from './generation-types';
import {
  MAX_CONTROLLED_REFERENCE_URL_CHARS,
  normalizeControlledHttpsReferenceUrl,
} from './controlled-reference-url';

export const MAX_CANONICAL_PROMPT_CHARS = 12_000;
export const MAX_CANONICAL_SETTING_COUNT = 64;
export const MAX_CANONICAL_SETTING_STRING_CHARS = 4_096;
export const MAX_CANONICAL_SETTINGS_JSON_BYTES = 16_384;
export {MAX_GENERATION_REFERENCES as MAX_CANONICAL_REFERENCES} from '@/lib/generation-reference-limits';
import {MAX_GENERATION_REFERENCES as MAX_CANONICAL_REFERENCES} from '@/lib/generation-reference-limits';
export const MAX_CANONICAL_REFERENCE_URL_CHARS = MAX_CONTROLLED_REFERENCE_URL_CHARS;

const MAX_ENGINE_ID_CHARS = 128;
const MAX_ASSET_ID_CHARS = 256;
const MAX_SETTING_KEY_CHARS = 64;
const MODE_SET = new Set<CanonicalGenerationMode>(CANONICAL_GENERATION_MODES);
const VIDEO_MODE_SET = new Set<CanonicalGenerationMode>(CANONICAL_VIDEO_GENERATION_MODES);
const IMAGE_MODE_SET = new Set<CanonicalGenerationMode>(CANONICAL_IMAGE_GENERATION_MODES);
const REFERENCE_MEDIA_KIND_SET = new Set<CanonicalReferenceMediaKind>(['image', 'video', 'audio']);
const ROLE_SET = new Set<CanonicalGenerationReferenceRole>([
  'source',
  'reference',
  'first_frame',
  'middle_frame',
  'last_frame',
  'mask',
]);
const ROLE_ORDER: Record<CanonicalGenerationReferenceRole, number> = {
  source: 0,
  first_frame: 1,
  middle_frame: 1.5,
  last_frame: 2,
  reference: 3,
  mask: 4,
};
const TOP_LEVEL_FIELDS = new Set([
  'schemaVersion',
  'orderedImageReferences',
  'orderedMediaReferences',
  'operation',
  'sourceJobId',
  'sourceOutputId',
  'elements',
  'surface',
  'engineId',
  'mode',
  'prompt',
  'settings',
  'references',
  'subjects',
  'outputCount',
  'seedanceWorkflow',
]);
const ASSET_REFERENCE_FIELDS = new Set(['kind', 'assetId', 'role']);
const HTTPS_REFERENCE_FIELDS = new Set(['kind', 'url', 'role', 'mediaKind']);
const ORDERED_ASSET_REFERENCE_FIELDS = new Set([...ASSET_REFERENCE_FIELDS, 'slot']);
const FIELD_BOUND_ASSET_FIELDS = new Set([...ORDERED_ASSET_REFERENCE_FIELDS, 'mediaKind', 'fieldId']);
const ORDERED_HTTPS_REFERENCE_FIELDS = new Set([...HTTPS_REFERENCE_FIELDS, 'slot']);
const SAFE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const SAFE_SETTING_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9._-]*$/;
const UNSAFE_CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
const VIDEO_SETTING_KEYS = new Set([
  'keepAudio',
  'safetyTolerance',
  'audioSetting',
  'personGeneration',
  'compressionQuality',
  'promptAudioDirection',
  'promptCameraDirection',
  'promptEditInstruction',

  'outputFormat',
  'returnLastFrame',
  'watermark',
  'aspectRatio',
  'audio',
  'resizeMode',
  'promptOptimizer',
  'cameraMotion',
  'cameraFixed',
  'cfgScale',
  'contextSec',
  'cropEndX',
  'cropEndY',
  'cropStartX',
  'cropStartY',
  'durationSec',
  'durationOption',
  'documentUrl',
  'enablePromptExpansion',
  'fps',
  'guidanceScale',
  'hdr',
  'loop',
  'negativePrompt',
  'numFrames',
  'promptExpansionMode',
  'enhanceRealism',
  'middleFrameTime',
  'referenceOrder',
  'resolution',
  'reframeGridPositionX',
  'reframeGridPositionY',
  'retakeMode',
  'safetyChecker',
  'seed',
  'shotType',
  'webpageUrl',
  'sourcePositionHeight',
  'sourcePositionWidth',
  'sourcePositionX',
  'sourcePositionY',
  'startTimeSec',
  'extendPosition',
  'extendDirection',
  'modifyStrength',
  'multiPrompt',
  'exrExport',
  'editDepthBlur',
  'editFace',
  'editControlMode',
  'editPoseMode',
  'editDepthMode',
  'editNormalsMode',
  'editTrajectoryMode',
  'editFaceMode',
  'editKeyframeIndexes',
  'reasoningLevel',
  'keyframeIndexes',
  'editNormalsAugmentation',
  'editPoseStrength',
  'editStrength',
  'editTrajectorySparsity',
]);
const IMAGE_SETTING_KEYS = new Set([
  'aspectRatio',
  'enableWebSearch',
  'limitGenerations',
  'imageHeight',
  'imageWidth',
  'outputFormat',
  'outputCompression',
  'quality',
  'complexity',
  'background',
  'resolution',
  'seed',
  'style',
  'thinkingLevel',
  'maxOutputTokens',
  'systemInstruction',
  'enableImageSearch',
  'watermark',
]);
const SETTING_KEYS_BY_MODE: Record<CanonicalGenerationMode, ReadonlySet<string>> = {
  t2v: VIDEO_SETTING_KEYS,
  i2v: VIDEO_SETTING_KEYS,
  i2v_standard: VIDEO_SETTING_KEYS,
  ref2v: VIDEO_SETTING_KEYS,
  fl2v: VIDEO_SETTING_KEYS,
  v2v: VIDEO_SETTING_KEYS,
  r2v: VIDEO_SETTING_KEYS,
  extend: VIDEO_SETTING_KEYS,
  a2v: VIDEO_SETTING_KEYS,
  retake: VIDEO_SETTING_KEYS,
  reframe: VIDEO_SETTING_KEYS,
  t2i: IMAGE_SETTING_KEYS,
  i2i: IMAGE_SETTING_KEYS,
};

export class GenerationNormalizationError extends Error {
  constructor(
    readonly field: string,
    message: string
  ) {
    super(message);
    this.name = 'GenerationNormalizationError';
  }
}

function fail(field: string, message: string): never {
  throw new GenerationNormalizationError(field, message);
}

function assertPlainDataObject(value: unknown, field: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail(field, `${field} must be a plain object.`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail(field, `${field} must not use a custom prototype.`);
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') {
      fail(field, `${field} contains an unsupported field.`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !('value' in descriptor)) {
      fail(field, `${field} must contain enumerable data fields only.`);
    }
  }
}

function assertExactFields(value: Record<string, unknown>, allowed: ReadonlySet<string>, field: string): void {
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !allowed.has(key)) {
      fail(field, `${field} contains an unknown or unsupported field.`);
    }
  }
}

function assertDenseDataArray(value: unknown, field: string, maxLength: number): asserts value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    fail(field, `${field} must be a plain array.`);
  }
  if (value.length > maxLength) {
    fail(field, `${field} exceeds its item limit.`);
  }
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) {
      fail(field, `${field} must be a dense array.`);
    }
  }
  for (const key of Reflect.ownKeys(value)) {
    if (key === 'length') continue;
    if (typeof key !== 'string' || !/^(0|[1-9]\d*)$/u.test(key) || Number(key) >= value.length) {
      fail(field, `${field} contains an unknown field.`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !('value' in descriptor)) {
      fail(field, `${field} must contain enumerable data items only.`);
    }
  }
}

function normalizeWhitespace(value: string): string {
  return value.normalize('NFC').trim().replace(/[\s\uFEFF]+/gu, ' ');
}

function normalizeText(value: unknown, field: string, maxChars: number, allowEmpty: boolean): string {
  if (typeof value !== 'string') {
    fail(field, `${field} must be a string.`);
  }
  const normalized = normalizeWhitespace(value);
  if ((!allowEmpty && normalized.length === 0) || normalized.length > maxChars) {
    fail(field, `${field} has an invalid length.`);
  }
  if (UNSAFE_CONTROL_CHARACTER_PATTERN.test(normalized)) {
    fail(field, `${field} contains unsupported control characters.`);
  }
  return normalized;
}

function normalizeToken(value: unknown, field: string): string {
  return normalizeText(value, field, MAX_SETTING_KEY_CHARS, false);
}

function normalizeSurface(value: unknown): CanonicalGenerationSurface {
  const surface = normalizeToken(value, 'surface');
  if (surface !== 'video' && surface !== 'image') {
    fail('surface', 'surface must be video or image.');
  }
  return surface;
}

function normalizeMode(value: unknown): CanonicalGenerationMode {
  const mode = normalizeToken(value, 'mode') as CanonicalGenerationMode;
  if (!MODE_SET.has(mode)) {
    fail('mode', 'mode is unsupported.');
  }
  return mode;
}

function normalizeEngineId(value: unknown): string {
  const engineId = normalizeText(value, 'engineId', MAX_ENGINE_ID_CHARS, false);
  if (!SAFE_ID_PATTERN.test(engineId)) {
    fail('engineId', 'engineId contains unsupported characters.');
  }
  return engineId;
}

function normalizeSettingKey(value: string, allowedKeys: ReadonlySet<string>): string {
  const key = normalizeText(value, 'settings key', MAX_SETTING_KEY_CHARS, false);
  if (!SAFE_SETTING_KEY_PATTERN.test(key) || !allowedKeys.has(key)) {
    fail('settings', 'settings contains an unknown or unsupported field.');
  }
  return key;
}

function normalizeSettingValue(value: unknown, key: string, engineId: string): CanonicalGenerationSettingValue {
  if ((key === 'documentUrl' || key === 'webpageUrl') && value !== null) {
    try {
      return normalizeControlledHttpsReferenceUrl(value);
    } catch {
      fail(`settings.${key}`, 'A public controlled HTTPS URL is required.');
    }
  }
  if (key === 'multiPrompt') {
    const maxDuration = engineId === 'kling-v4' ? 30 : 15;
    assertDenseDataArray(value, 'settings.multiPrompt', engineId === 'kling-v4' ? 30 : 6);
    if (value.length === 0) fail('settings.multiPrompt', 'multiPrompt must contain at least one scene.');
    return value.map((entry, index): CanonicalGenerationMultiPromptScene => {
      const field = `settings.multiPrompt[${index}]`;
      assertPlainDataObject(entry, field);
      assertExactFields(entry, new Set(['prompt', 'durationSec']), field);
      const prompt = normalizeText(entry.prompt, `${field}.prompt`, 512, false);
      const durationSec = entry.durationSec;
      if (!Number.isSafeInteger(durationSec) || (durationSec as number) < 1 || (durationSec as number) > maxDuration) {
        fail(`${field}.durationSec`, `multiPrompt durationSec must be an integer from 1 through ${maxDuration}.`);
      }
      return { prompt, durationSec: durationSec as number };
    });
  }
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      fail(`settings.${key}`, 'settings values must be finite scalars.');
    }
    return Object.is(value, -0) ? 0 : value;
  }
  if (typeof value === 'string') {
    return normalizeText(value, `settings.${key}`, MAX_CANONICAL_SETTING_STRING_CHARS, true);
  }
  fail(`settings.${key}`, 'settings contains an invalid value.');
}

export function stableJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Stable JSON accepts finite numbers only.');
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableJson(entry)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort(compareCodeUnits)
      .map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  }
  throw new TypeError('Stable JSON accepts JSON values only.');
}

function normalizeSettings(
  value: unknown,
  mode: CanonicalGenerationMode,
  engineId: string,
): Record<string, CanonicalGenerationSettingValue> {
  if (value === undefined) return {};
  assertPlainDataObject(value, 'settings');
  const rawKeys = Object.keys(value);
  if (rawKeys.length > MAX_CANONICAL_SETTING_COUNT) {
    fail('settings', 'settings contains too many fields.');
  }

  const settings: Record<string, CanonicalGenerationSettingValue> = {};
  const allowedKeys = SETTING_KEYS_BY_MODE[mode];
  for (const rawKey of rawKeys) {
    const key = normalizeSettingKey(rawKey, allowedKeys);
    if (Object.hasOwn(settings, key)) {
      fail('settings', 'settings contains duplicate canonical keys.');
    }
    settings[key] = normalizeSettingValue(value[rawKey], key, engineId);
  }
  if (engineId === 'kling-v4' && Array.isArray(settings.multiPrompt)) {
    const total = settings.multiPrompt.reduce((sum, scene) => sum + scene.durationSec, 0);
    if (!['t2v','i2v','ref2v'].includes(mode) || total < 3 || total > 30 || total !== settings.durationSec) {
      fail('settings.multiPrompt', 'Kling V4 shot durations must total the requested 3–30 whole seconds in a generation mode.');
    }
  }

  const ordered = Object.fromEntries(
    Object.entries(settings).sort(([left], [right]) => compareCodeUnits(left, right))
  ) as Record<string, CanonicalGenerationSettingValue>;
  const maxSettingsBytes = engineId === 'kling-v4' && Array.isArray(settings.multiPrompt) ? 65_536 : MAX_CANONICAL_SETTINGS_JSON_BYTES;
  if (Buffer.byteLength(stableJson(ordered), 'utf8') > maxSettingsBytes) {
    fail('settings', 'settings exceeds the canonical size limit.');
  }
  return withoutRetiredOutputControls(ordered);
}

function normalizeReferenceRole(value: unknown, index: number): CanonicalGenerationReferenceRole {
  const role = normalizeToken(value, `references[${index}].role`) as CanonicalGenerationReferenceRole;
  if (!ROLE_SET.has(role)) {
    fail(`references[${index}].role`, 'reference role is unsupported.');
  }
  return role;
}

function normalizeReferenceMediaKind(value: unknown, index: number): CanonicalReferenceMediaKind {
  const mediaKind = normalizeToken(
    value,
    `references[${index}].mediaKind`,
  ) as CanonicalReferenceMediaKind;
  if (!REFERENCE_MEDIA_KIND_SET.has(mediaKind)) {
    fail(`references[${index}].mediaKind`, 'reference mediaKind is unsupported.');
  }
  return mediaKind;
}

function normalizeAssetId(value: unknown, index: number): string {
  const field = `references[${index}].assetId`;
  const assetId = normalizeText(value, field, MAX_ASSET_ID_CHARS, false);
  if (!SAFE_ID_PATTERN.test(assetId)) {
    fail(field, 'reference assetId contains unsupported characters.');
  }
  return assetId;
}

function normalizeHttpsUrl(value: unknown, index: number): string {
  const field = `references[${index}].url`;
  const rawUrl = normalizeText(value, field, MAX_CANONICAL_REFERENCE_URL_CHARS, false);
  try {
    return normalizeControlledHttpsReferenceUrl(rawUrl);
  } catch {
    fail(field, 'reference URL must use the controlled HTTPS format.');
  }
}

function normalizeReference(
  value: unknown,
  index: number,
  mode: CanonicalGenerationMode,
  orderedRole: CanonicalGenerationReferenceRole | null,
  boundRole: CanonicalGenerationReferenceRole | null,
): CanonicalGenerationReference {
  const field = `references[${index}]`;
  assertPlainDataObject(value, field);
  const kind = normalizeToken(value.kind, `${field}.kind`);
  const role = normalizeReferenceRole(value.role, index);
  if (mode === 'v2v' && role === 'source' && (kind === 'asset' || kind === 'https')
    && Object.hasOwn(value, 'slot') && typeof value.slot === 'number') {
    fail('references.source.slot', 'A v2v source video does not take a slot.');
  }
  if (kind === 'asset') {
    if (role === boundRole) {
      assertExactFields(value, FIELD_BOUND_ASSET_FIELDS, field);
      const fieldId = normalizeToken(value.fieldId, field + '.fieldId');
      if (!/^[a-z][a-z0-9_]{0,63}$/u.test(fieldId)) fail(field, 'Invalid media field.');
      return { kind, assetId: normalizeAssetId(value.assetId, index), role,
        fieldId, mediaKind: normalizeReferenceMediaKind(value.mediaKind, index) };
    }
    assertExactFields(
      value,
      role === orderedRole ? ORDERED_ASSET_REFERENCE_FIELDS : ASSET_REFERENCE_FIELDS,
      field,
    );
    return { kind, assetId: normalizeAssetId(value.assetId, index), role };
  }
  if (kind === 'https') {
    if (boundRole) fail(field, 'Field-bound media requires owned assets.');
    assertExactFields(
      value,
      role === orderedRole ? ORDERED_HTTPS_REFERENCE_FIELDS : HTTPS_REFERENCE_FIELDS,
      field,
    );
    return {
      kind,
      url: normalizeHttpsUrl(value.url, index),
      role,
      mediaKind: normalizeReferenceMediaKind(value.mediaKind, index),
    };
  }
  fail(`${field}.kind`, 'reference kind must be asset or https.');
}

function referenceIdentity(reference: CanonicalGenerationReference): string {
  const source = reference.kind === 'asset' ? reference.assetId : reference.url;
  const mediaKind = reference.kind === 'https' ? reference.mediaKind : '';
  return `${reference.role}\u0000${reference.kind}\u0000${mediaKind}\u0000${source}\u0000${reference.slot ?? ''}`;
}

function compareCodeUnits(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function compareReferences(left: CanonicalGenerationReference, right: CanonicalGenerationReference): number {
  const roleDifference = ROLE_ORDER[left.role] - ROLE_ORDER[right.role];
  if (!roleDifference && left.slot !== undefined && right.slot !== undefined) {
    return left.slot - right.slot;
  }
  return roleDifference || compareCodeUnits(referenceIdentity(left), referenceIdentity(right));
}

/** Canonical slot semantics, shared by ingress and presentation adapters. */
export function orderedGenerationReferenceRole(
  mode: CanonicalGenerationMode,
  engineId: string,
  explicitReferenceOrder = false,
): CanonicalGenerationReference['role'] | null {
  if (isHappyWanEngineId(engineId) && (mode === 'ref2v' || mode === 'extend')) return 'reference';
  return ([NANO21_ENGINE_ID, NANO_BANANA_3_ENGINE_ID, KLING_IMAGE_V4_ID, 'seedream-5-5', 'seedream-5-0-flash'].includes(engineId) || explicitReferenceOrder) && mode === 'i2i' ? 'reference' : mode === 'extend'
    ? 'source'
    : mode === 'r2v' || mode === 'v2v' || ((['flux-3-max','flux-3','flux-3-draft','kling-v4','kling-v4-flash','wan-3-prime'].includes(engineId) || explicitReferenceOrder) && mode === 'ref2v') || (engineId === 'luma-ray-3-2' && mode === 't2v')
      ? 'reference'
      : null;
}

function normalizeReferences(
  value: unknown,
  mode: CanonicalGenerationMode,
  engineId: string,
  explicitReferenceOrder = false,
  boundMedia = false,
): CanonicalGenerationReference[] {
  if (value === undefined) return [];
  assertDenseDataArray(value, 'references', MAX_CANONICAL_REFERENCES);
  // Historical Wan ref2v quotes have no slots. Adding them on read changes the
  // persisted request hash and prevents recovery of an already accepted job.
  // New ordered callers author slots explicitly; retain both canonical shapes.
  const legacyWanReferences = engineId === 'wan-3-prime' && mode === 'ref2v'
    && !explicitReferenceOrder && !value.some(reference => reference !== null
      && typeof reference === 'object' && Object.hasOwn(reference, 'slot'));
  const orderedRole = legacyWanReferences ? null : orderedGenerationReferenceRole(mode,engineId,explicitReferenceOrder);
  const boundRole = boundMedia ? mode === 'a2v' ? 'source' : 'reference' : null;
  const nextSlots = new Map<CanonicalGenerationReferenceRole, number>();
  const references = value.map((reference, index) => {
    const normalized = normalizeReference(reference, index, mode, orderedRole, boundRole);
    if (normalized.role !== orderedRole && normalized.role !== boundRole) return normalized;
    const slot = nextSlots.get(normalized.role) ?? 0;
    nextSlots.set(normalized.role, slot + 1);
    const authoredSlot = (reference as Record<string, unknown>).slot;
    if (authoredSlot !== undefined && authoredSlot !== slot) {
      fail(`references[${index}].slot`, 'ordered reference slot does not match caller order.');
    }
    return { ...normalized, slot };
  }).sort(compareReferences);
  const identities = new Set<string>();
  for (const reference of references) {
    const identity = referenceIdentity(reference);
    if (identities.has(identity)) {
      fail('references', 'duplicate canonical reference.');
    }
    identities.add(identity);
  }
  return references;
}

function assertSurfaceMode(surface: CanonicalGenerationSurface, mode: CanonicalGenerationMode): void {
  const supported = surface === 'video' ? VIDEO_MODE_SET.has(mode) : IMAGE_MODE_SET.has(mode);
  if (!supported) {
    fail('mode', 'surface and mode are incompatible.');
  }
}

function normalizeSubjects(value: unknown, engineId: string, mode: CanonicalGenerationMode,
  references: CanonicalGenerationReference[]): CanonicalGenerationSubject[] | undefined {
  if (value === undefined) return undefined;
  if (!(engineId === 'kling-v4' && ['ref2v', 'v2v'].includes(mode)) && !(engineId === 'kling-v4-flash' && mode === 'ref2v')) fail('subjects', 'Subjects are unsupported for this model and mode.');
  assertDenseDataArray(value, 'subjects', 7);
  if (!value.length) fail('subjects', 'Provide at least one subject, or omit subjects.');
  const usedSlots = new Set<number>();
  const slot = (value: unknown): number => {
    if (!Number.isSafeInteger(value) || (value as number) < 0) fail('subjects', 'Subject slots must be non-negative integers.');
    const reference = references.find(reference => reference.role === 'reference' && reference.slot === value);
    if (!reference || reference.kind !== 'asset') fail('subjects', 'Each subject slot must identify an existing owned asset reference.');
    if (usedSlots.has(value as number)) fail('subjects', 'Each reference slot may belong to only one subject view.');
    usedSlots.add(value as number);
    return value as number;
  };
  let videos = 0;
  return value.map((entry, index) => {
    const field = `subjects[${index}]`;
    assertPlainDataObject(entry, field);
    // No voice ID is accepted until an owned, provider-scoped issuance registry exists.
    if ('voiceId' in entry || 'voiceBinding' in entry) fail(field, 'Kling voice bindings require a voice verified for your MaxVideoAI account. Remove this binding to continue.');
    if (entry.kind === 'image') {
      assertExactFields(entry, new Set(['kind', 'frontalReferenceSlot', 'referenceSlots']), field);
      assertDenseDataArray(entry.referenceSlots, `${field}.referenceSlots`, 3);
      if (!entry.referenceSlots.length) fail(field, 'An image subject requires 1–3 additional views.');
      return {kind: 'image', frontalReferenceSlot: slot(entry.frontalReferenceSlot), referenceSlots: entry.referenceSlots.map(slot)};
    }
    if (entry.kind === 'video') {
      assertExactFields(entry, new Set(['kind', 'referenceSlot']), field);
      if (mode !== 'ref2v' || ++videos > 3) fail(field, 'Only reference generation supports up to three video subjects.');
      return {kind: 'video', referenceSlot: slot(entry.referenceSlot)};
    }
    return fail(field, 'Choose an image or video subject.');
  });
}

function normalizeOutputCount(
  value: unknown,
  surface: CanonicalGenerationSurface,
): number {
  if (value === undefined) return 1;
  const maximum = surface === 'image' ? 15 : 1;
  if (
    typeof value !== 'number'
    || !Number.isSafeInteger(value)
    || value < 1
    || value > maximum
  ) {
    fail('outputCount', `outputCount must be an integer from 1 to ${maximum}.`);
  }
  return value;
}

/** Apply to each concrete candidate so an open comparison can still explore every tier. */
export function klingV45GenerationDefaults(engineId: string, mode: string): Record<string, string | number> {
  if (engineId !== KLING_V45_ID || (mode !== 't2v' && mode !== 'i2v')) return {};
  const { durationSec, resolution } = KLING_V45_DEFAULTS;
  return mode === 't2v' ? KLING_V45_DEFAULTS : { durationSec, resolution };
}

export function normalizeGenerationRequest(input: unknown): CanonicalGenerationRequest {
  return normalizeGenerationInput(input);
}

/** Comparison envelope only: retain reference order until a concrete model is selected.
 * Each candidate must still pass strict normalizeGenerationRequest before pricing. */
export function normalizeGenerationComparisonRequest(input: unknown): CanonicalGenerationRequest {
  return normalizeGenerationInput(input,true);
}

function normalizeGenerationInput(input: unknown,comparison = false): CanonicalGenerationRequest {
  assertPlainDataObject(input, 'generation request');
  assertExactFields(input, TOP_LEVEL_FIELDS, 'generation request');
  if (input.schemaVersion !== undefined && input.schemaVersion !== 1) {
    fail('schemaVersion', 'schemaVersion must be 1.');
  }

  const workflow = input.seedanceWorkflow;
  let seedanceWorkflow: CanonicalGenerationRequest['seedanceWorkflow'];
  if (workflow !== undefined) {
    assertPlainDataObject(workflow, 'seedanceWorkflow');
    assertExactFields(workflow, new Set(workflow.step === 'final' ? ['step', 'draftJobId'] : ['step']), 'seedanceWorkflow');
    if (input.engineId !== 'seedance-2-5' || input.surface !== 'video'
      || !['draft', 'final'].includes(String(workflow.step))) fail('seedanceWorkflow', 'Unsupported Draft workflow.');
    if (workflow.step === 'final') {
      const draftJobId = normalizeText(workflow.draftJobId, 'draftJobId', 255, false);
      if (!SAFE_ID_PATTERN.test(draftJobId)) fail('seedanceWorkflow', 'Invalid Draft job identifier.');
      seedanceWorkflow = { step: 'final', draftJobId };
    } else seedanceWorkflow = { step: 'draft' };
  }
  const final = seedanceWorkflow?.step === 'final';
  const surface = normalizeSurface(input.surface);
  const mode = normalizeMode(final && input.mode === undefined ? 't2v' : input.mode);
  if (seedanceWorkflow && !['t2v', 'i2v', 'ref2v', 'v2v', 'extend'].includes(mode)) fail('seedanceWorkflow', 'Unsupported Draft mode.');
  assertSurfaceMode(surface, mode);

  let operation;
  try { operation = normalizeVideoOperation(normalizeEngineId(input.engineId), mode, input.operation); }
  catch { fail('operation', 'Unsupported operation for this engine and mode.'); }
  const sourceJobId = input.sourceJobId === undefined ? undefined : normalizeText(input.sourceJobId, 'sourceJobId', 255, false);
  const sourceOutputId = input.sourceOutputId === undefined ? undefined : normalizeText(input.sourceOutputId, 'sourceOutputId', 255, false);
  if ((sourceJobId || sourceOutputId) && (!((input.engineId === 'luma-ray-3-2' && mode === 'extend') || operation === 'flux-draft-enhance') || !sourceJobId || !SAFE_ID_PATTERN.test(sourceJobId))) fail('sourceJobId', 'Invalid source generation.');
  const engineId = normalizeEngineId(input.engineId);
  const settings: CanonicalGenerationRequest['settings'] = {
    ...(!comparison ? klingV45GenerationDefaults(engineId, mode) : {}),
    ...normalizeSettings(input.settings, mode, engineId),
  };
  const optionalPrompt = engineId === 'kling-v4-flash' && mode === 'i2v';
  const noPrompt = operation === 'ltx23-reframe' || operation === 'flux-draft-enhance';
  const promptLimit = engineId === KLING_V45_ID ? KLING_V45_PROMPT_MAX_CHARS
    : isKlingV4SubjectEngineId(engineId) ? KLING_V4_PROMPT_MAX_CHARS
    : isGptImage26EngineId(engineId) ? 32000
    : isHappyWanEngineId(engineId) ? HAPPYWAN_PROMPT_MAX_CHARS
    : MAX_CANONICAL_PROMPT_CHARS;
  const prompt = normalizeText((final || noPrompt || optionalPrompt || isH3SourceOperation(operation)) && input.prompt === undefined ? '' : input.prompt, 'prompt', promptLimit, true);
  if (engineId === KLING_V45_ID && (!prompt || !isKlingV45PromptWithinLimit(prompt))) {
    fail('prompt', 'Provide a prompt within the Kling 4.5 Preview text limit.');
  }
  if (engineId === 'kling-v4' && prompt && Array.isArray(settings.multiPrompt)) fail('prompt', 'Choose a prompt or shot plan, exclusively.');
  if (!prompt && !optionalPrompt && !final && !noPrompt && !isH3SourceOperation(operation) && !Array.isArray(settings.multiPrompt)) {
    fail('prompt', 'prompt has an invalid length.');
  }
  if ((operation === 'h3-relight' || noPrompt) && prompt) fail('prompt','This operation does not accept a prompt.');
  if (operation === 'h3-recast' && prompt.length > 2000) fail('prompt','Recast supports at most 2000 characters.');
  if (seedanceWorkflow?.step === 'draft') {
    if (settings.resolution !== undefined && settings.resolution !== '480p') fail('resolution', 'Native Draft requires 480p.');
    settings.resolution = '480p';
    if (settings.audio === undefined) settings.audio = true;
  }
  // Only explicitly authored ordered image sets change canonical order. Historical quotes keep their original hashes.
  const orderedAssets = input.orderedImageReferences;
  if (orderedAssets !== undefined && (orderedAssets !== true || !['i2i','ref2v'].includes(mode)))
    fail('orderedImageReferences','An ordered reference set requires image editing or reference-guided video.');
  const boundMedia = input.orderedMediaReferences;
  if (boundMedia !== undefined && (boundMedia !== true || orderedAssets || surface !== 'video'
    || !['ref2v','v2v','extend','i2v','i2v_standard','t2v','a2v'].includes(mode) || input.elements || input.subjects))
    fail('orderedMediaReferences','Invalid mode for field-bound reference media.');
  const references = normalizeReferences(input.references, mode, engineId, orderedAssets === true || comparison || (engineId === 'minimax-h3-max' && typeof (input.settings as Record<string, unknown> | undefined)?.referenceOrder === 'string'), boundMedia === true);
  if (boundMedia && (!references.some(ref => ref.kind === 'asset' && ref.fieldId && (ref.mediaKind === 'video' || ref.mediaKind === 'audio'))
    || new Set(references.map(ref => ref.kind === 'asset' && ref.assetId)).size !== references.length))
    fail('references', 'Field-bound reference media requires distinct owned inputs.');
  if (orderedAssets && (!references.length || references.some(ref => ref.kind !== 'asset' || ref.role !== 'reference') ||
      new Set(references.map(ref => ref.kind === 'asset' && ref.assetId)).size !== references.length))
    fail('references','An ordered image set requires distinct owned reference assets.');
  const subjects = normalizeSubjects(input.subjects, engineId, mode, references);
  let elements;
  try { elements = input.elements === undefined ? undefined : klingOwnedElementsSchema.parse(input.elements); }
  catch { fail('elements', 'Invalid owned Kling Element composition.'); }
  const result: CanonicalGenerationRequest = {
    schemaVersion: 1,
    ...(orderedAssets === true ? {orderedImageReferences:true as const} : {}),
    ...(boundMedia === true ? {orderedMediaReferences:true as const} : {}),
    ...(subjects ? {subjects} : {}),
    ...(sourceJobId ? { sourceJobId } : {}),
    ...(sourceOutputId ? { sourceOutputId } : {}),
    ...(elements ? {elements} : {}),
    ...(operation ? { operation } : {}),
    ...(seedanceWorkflow ? { seedanceWorkflow } : {}),
    surface,
    engineId: normalizeEngineId(input.engineId),
    mode,
    prompt,
    settings,
    references,
    outputCount: normalizeOutputCount(input.outputCount, surface),
  };
  if (isGptImage26EngineId(result.engineId)) {
    try {
      const native = normalizeGptImage26Settings({ ...result.settings, numImages: result.outputCount,
        ...(result.settings.resolution === 'custom' ? {customImageSize: {width: result.settings.imageWidth, height: result.settings.imageHeight}} : {}),
      } as Parameters<typeof normalizeGptImage26Settings>[0]);
      if (result.references.some(reference => reference.kind !== 'asset' || reference.role !== 'reference')
        || result.references.length > 16 || (result.mode === 't2i' && result.references.length)
        || (result.mode === 'i2i' && !result.references.length)) throw new Error('Owned edit references required.');
      result.settings = { ...result.settings, resolution: native.resolution, quality: native.quality, complexity: native.complexity, background: native.background, outputFormat: native.outputFormat };
    } catch { fail('settings', 'Unsupported GPT Image 2.6 raster scenario.'); }
  }
  if (result.engineId === NANO21_ENGINE_ID) {
    try {
      assertNano21UnsupportedFields(result.settings);
      const native = normalizeNano21Settings(result.settings as Parameters<typeof normalizeNano21Settings>[0]);
      assertNano21Scenario({ ...native, mode: result.mode, referenceImageCount: result.references.length, outputCount: result.outputCount, aspectRatio: String(result.settings.aspectRatio ?? '1:1') });
      if (result.references.some(reference => reference.kind !== 'asset' || reference.role !== 'reference')) throw new Error('Owned ordered image references are required.');
      result.settings = { ...result.settings, resolution: native.imageSize.toLowerCase(), thinkingLevel: native.thinkingLevel.toLowerCase(),
        maxOutputTokens: native.maxOutputTokens, aspectRatio: result.settings.aspectRatio ?? '1:1',
        enableWebSearch: native.enableWebSearch, enableImageSearch: native.enableImageSearch };
    } catch { fail('settings', 'Unsupported Nano Banana 2.1 scenario.'); }
  }
  if (result.engineId === NANO_BANANA_3_ENGINE_ID) {
    try {
      assertNanoBanana3UnsupportedFields(result.settings);
      if (result.settings.outputFormat !== undefined) throw new Error('Output format follows the selected background.');
      const { resolution, background, thinkingLevel } = normalizeNanoBanana3Settings(result.settings);
      const aspectRatio = String(result.settings.aspectRatio ?? '1:1');
      assertNanoBanana3Scenario({
        prompt: result.prompt, mode: result.mode, outputCount: result.outputCount,
        referenceImageCount: result.references.length, aspectRatio,
      });
      if (result.references.some(reference => reference.kind !== 'asset' || reference.role !== 'reference')) {
        throw new Error('Owned ordered image references are required.');
      }
      result.settings = { ...result.settings, resolution, background, thinkingLevel, aspectRatio };
    } catch (error) { fail('settings', error instanceof Error ? error.message : 'Unsupported Nano Banana 3 scenario.'); }
  }
  try { validateOwnedKlingElements(result); } catch { fail('elements', 'Invalid owned Kling Element composition.'); }
  return result;
}

export function serializeCanonicalGenerationRequest(request: CanonicalGenerationRequest): string {
  return stableJson(normalizeGenerationRequest(request));
}

export function hashCanonicalGenerationRequest(request: CanonicalGenerationRequest): string {
  const canonicalRequest = normalizeGenerationRequest(request);
  const canonicalJson = stableJson(canonicalRequest);
  return createHash('sha256')
    .update(`${canonicalRequest.schemaVersion}${canonicalJson}`, 'utf8')
    .digest('hex');
}
