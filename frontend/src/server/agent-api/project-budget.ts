import { isSeedance25EngineId, seedance26RequiresOwnedMedia } from '@/lib/seedance-model-variants';
import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { HAPPYWAN_REFERENCE_LIMITS, isHappyWanEngineId } from '@/lib/happywan';
import { getUserMembershipStatus, type UserMembershipStatus } from '@/server/membership/user-membership-status';

import { projectAgentModelModeDetails } from './model-details';
import { PROJECT_REFERENCE_ROLES, supportsImageOnlyReferenceBudget, type ProjectReferenceRole } from './project-budget-references';
import { computeGenerationCatalogRevision } from './catalog-revision';
import { AgentApiError } from './errors';
import {
  GenerationCapabilityError,
  validateCanonicalGenerationCapabilities,
} from './generation-capability-validation';
import { priceProjectBudgetLine, type GenerationPricingResult } from './generation-pricing';
import type {
  CanonicalGenerationReference,
  CanonicalGenerationRequest,
  CanonicalVideoGenerationMode,
} from './generation-types';
import { CANONICAL_VIDEO_GENERATION_MODES } from './generation-types';
import { klingV45GenerationDefaults, MAX_CANONICAL_REFERENCES } from './generation-normalization';
import {
  type AgentModelCatalogDeps,
  type AgentModelAccessContext,
  listPublicAgentGenerationEngines,
  type AgentPublicGenerationEngine,
} from './model-catalog';
import type { AgentPrincipal } from './principal';
import type { AuthoritativeMembershipTier } from '../membership/user-membership-status';

export const MAX_PROJECT_PROPOSALS = 4;
export const MAX_PROJECT_LINES = 14;
export const MAX_PROJECT_CLIPS_PER_LINE = 100;
export const MAX_PROJECT_ATTEMPTS_PER_CLIP = 10;
export const MAX_PROJECT_TOTAL_ATTEMPTS = 500;

const PROJECT_PROMPT = 'Project pricing scenario';
type ProjectVideoMode = CanonicalVideoGenerationMode;

const VIDEO_MODES = new Set<ProjectVideoMode>(CANONICAL_VIDEO_GENERATION_MODES);
const REFERENCE_ROLES = new Set<string>(PROJECT_REFERENCE_ROLES);
const CURRENCY_PATTERN = /^[A-Z]{3}$/u;

export type AgentProjectBudgetInput = Readonly<{
  proposals: readonly Readonly<{
    name: string;
    lines: readonly Readonly<{
      purpose: string;
      engineId: string;
      mode: ProjectVideoMode;
      settings: Readonly<{
        durationSec: number;
        resolution: string;
        aspectRatio?: string;
        fps?: number;
        audio?: boolean;
        loop?: boolean;
        keyframeIndexes?: string;
      }>;
      referenceRoles?: readonly ProjectReferenceRole[];
      clipCount: number;
      attemptsPerClip: number;
    }> [];
  }> [];
}>;

type BudgetMoney = Readonly<{ amountCents: number; currency: string }>;

export type AgentProjectBudgetLine = Readonly<{
  purpose: string;
  engineId: string;
  mode: ProjectVideoMode;
  settings: Readonly<{
    durationSec: number;
    resolution: string;
    aspectRatio?: string;
    fps?: number;
    audio?: boolean;
    loop?: boolean;
    keyframeIndexes?: string;
  }>;
  referenceCount: number;
  referenceAssumption?: 'images_only';
  clipCount: number;
  attemptsPerClip: number;
  unitPrice: BudgetMoney;
  baseProduction: BudgetMoney & Readonly<{ attempts: number }>;
  creativeAttempts: BudgetMoney & Readonly<{ attempts: number }>;
  total: BudgetMoney;
  intendedOutputDurationSec: number;
}>;

export type AgentProjectBudgetProposal = Readonly<{
  name: string;
  lines: readonly AgentProjectBudgetLine[];
  baseProduction: BudgetMoney;
  creativeAttempts: BudgetMoney;
  total: BudgetMoney;
  intendedOutputDurationSec: number;
}>;

export type AgentProjectBudgetResult = Readonly<{
  proposals: readonly AgentProjectBudgetProposal[];
  currency: string;
  membershipTier: AuthoritativeMembershipTier;
  catalogRevision: string;
  pricingScope: 'connected_environment';
  quoteRequired: true;
  nextAction: 'discuss_and_refine';
}>;

export type AgentProjectBudgetDependencies = {
  listPublicEngines(): Promise<AgentPublicGenerationEngine[]>;
  getMembershipStatus(userId: string): Promise<Pick<UserMembershipStatus, 'pricing'>>;
  priceGeneration(
    request: CanonicalGenerationRequest,
    membershipTier: AuthoritativeMembershipTier,
    candidate: AgentPublicGenerationEngine,
  ): Promise<GenerationPricingResult>;
  computeCatalogRevision(engines: readonly AgentPublicGenerationEngine[]): string;
};

const defaultDependencies: AgentProjectBudgetDependencies = {
  listPublicEngines: () => listPublicAgentGenerationEngines(),
  getMembershipStatus: getUserMembershipStatus,
  priceGeneration: priceProjectBudgetLine,
  computeCatalogRevision: computeGenerationCatalogRevision,
};

export function createAgentProjectBudgetDependencies(
  catalogDeps: AgentModelCatalogDeps,
  access?: AgentModelAccessContext,
): AgentProjectBudgetDependencies {
  return {
    ...defaultDependencies,
    listPublicEngines: () => listPublicAgentGenerationEngines(catalogDeps, access),
  };
}

function invalidParameter(): never {
  throw new AgentApiError('PARAMETER_INVALID', 'The project budget request contains invalid settings.');
}

function editProjectLine(
  code: AgentApiError['code'],
  message: string,
  proposalIndex: number,
  lineIndex: number,
  field: string,
): never {
  throw new AgentApiError(code, message, false, {
    type: 'edit_project_line',
    proposalIndex,
    lineIndex,
    field,
  });
}

function internalPricingError(): never {
  throw new AgentApiError('INTERNAL_ERROR', 'Current project pricing is unavailable.');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function requireExactObject(value: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!isPlainObject(value)) invalidParameter();
  const allowedKeys = new Set(allowed);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) invalidParameter();
  return value;
}

function requireDenseArray(value: unknown, min: number, max: number): readonly unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length < min || value.length > max) {
    invalidParameter();
  }
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) invalidParameter();
  }
  return value;
}

function requireText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || value !== value.trim() || value.length < 1 || value.length > maxLength) {
    invalidParameter();
  }
  return value;
}

function requirePrincipal(principal: AgentPrincipal): void {
  if (
    !principal
    || principal.authMethod !== 'oauth'
    || typeof principal.userId !== 'string'
    || principal.userId.length < 1
    || principal.userId.length > 128
    || principal.userId !== principal.userId.trim()
  ) {
    throw new AgentApiError('AUTH_REQUIRED', 'Connect MaxVideoAI before calculating a project budget.');
  }
}

function checkedMultiplyCents(left: number, right: number): number {
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || left < 0 || right < 0) {
    internalPricingError();
  }
  const result = left * right;
  if (!Number.isSafeInteger(result) || result < 0) internalPricingError();
  return result;
}

function checkedAddCents(left: number, right: number): number {
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || left < 0 || right < 0) {
    internalPricingError();
  }
  const result = left + right;
  if (!Number.isSafeInteger(result) || result < 0) internalPricingError();
  return result;
}

function safeCapabilityField(field: string): string {
  const aliases: Readonly<Record<string, string>> = {
    duration: 'durationSec',
    aspect_ratio: 'aspectRatio',
    generate_audio: 'audio',
    keyframe_indexes: 'keyframeIndexes',
    image_url: 'references',
    first_frame_url: 'references',
    last_frame_url: 'references',
    image_urls: 'references',
    reference_image_urls: 'references',
    video_url: 'references',
    video_urls: 'references',
    extension_source_videos: 'references',
  };
  const normalized = aliases[field] ?? field;
  return new Set([
    'engineId', 'mode', 'prompt', 'durationSec', 'resolution', 'aspectRatio', 'fps',
    'audio', 'loop', 'keyframeIndexes', 'references', 'settings',
  ]).has(normalized) ? normalized : 'settings';
}

function mapCapabilityError(
  error: unknown,
  proposalIndex: number,
  lineIndex: number,
): never {
  if (error instanceof GenerationCapabilityError) {
    const field = safeCapabilityField(error.field);
    if (error.kind === 'reference_required') {
      editProjectLine(
        'REFERENCE_REQUIRED',
        'Check get_model_details for this mode. Declare only the intended referenceRoles. Ask whether images are visual guides or exact first/last frames if unclear. Keep all other lines.',
        proposalIndex,
        lineIndex,
        field,
      );
    }
    if (error.kind === 'reference_invalid') {
      editProjectLine(
        'REFERENCE_INVALID',
        'The declared reference inputs are not supported by the selected model.',
        proposalIndex,
        lineIndex,
        field,
      );
    }
    editProjectLine(
      'PARAMETER_INVALID',
      field === 'durationSec'
        ? 'Check the duration of one clip in get_model_details. For a film, preserve the total duration using supported lengths and clipCount. Use separate lines for different lengths. Do not split a continuous take without approval.'
        : 'A setting is not supported by the selected model.',
      proposalIndex,
      lineIndex,
      field,
    );
  }
  invalidParameter();
}

function requireLineText(
  value: unknown,
  maxLength: number,
  proposalIndex: number,
  lineIndex: number,
  field: string,
): string {
  if (typeof value !== 'string' || value !== value.trim() || value.length < 1 || value.length > maxLength) {
    editProjectLine('PARAMETER_INVALID', 'A project line field is invalid.', proposalIndex, lineIndex, field);
  }
  return value;
}

function requireLineInteger(
  value: unknown,
  min: number,
  max: number,
  proposalIndex: number,
  lineIndex: number,
  field: string,
): number {
  if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) {
    editProjectLine('PARAMETER_INVALID', 'A project line number is invalid.', proposalIndex, lineIndex, field);
  }
  return value as number;
}

function normalizeSettings(
  value: unknown,
  proposalIndex: number,
  lineIndex: number,
): AgentProjectBudgetLine['settings'] {
  if (!isPlainObject(value)) {
    editProjectLine('PARAMETER_INVALID', 'Project line settings are invalid.', proposalIndex, lineIndex, 'settings');
  }
  const allowed = new Set(['durationSec', 'resolution', 'aspectRatio', 'fps', 'audio', 'loop', 'keyframeIndexes']);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    editProjectLine('PARAMETER_INVALID', 'Project line settings contain an unsupported field.', proposalIndex, lineIndex, 'settings');
  }
  const settings = value;
  const durationSec = requireLineInteger(settings.durationSec, 1, 86_400, proposalIndex, lineIndex, 'durationSec');
  const resolution = requireLineText(settings.resolution, 64, proposalIndex, lineIndex, 'resolution');
  const aspectRatio = settings.aspectRatio === undefined
    ? undefined
    : requireLineText(settings.aspectRatio, 64, proposalIndex, lineIndex, 'aspectRatio');
  const fps = settings.fps === undefined
    ? undefined
    : requireLineInteger(settings.fps, 1, 240, proposalIndex, lineIndex, 'fps');
  const keyframeIndexes = settings.keyframeIndexes === undefined
    ? undefined
    : requireLineText(settings.keyframeIndexes, 128, proposalIndex, lineIndex, 'keyframeIndexes');
  if (settings.audio !== undefined && typeof settings.audio !== 'boolean') {
    editProjectLine('PARAMETER_INVALID', 'Project line audio intent is invalid.', proposalIndex, lineIndex, 'audio');
  }
  if (settings.loop !== undefined && typeof settings.loop !== 'boolean') {
    editProjectLine('PARAMETER_INVALID', 'Project line loop intent is invalid.', proposalIndex, lineIndex, 'loop');
  }
  return {
    durationSec,
    resolution,
    ...(aspectRatio === undefined ? {} : { aspectRatio }),
    ...(fps === undefined ? {} : { fps }),
    ...(settings.audio === undefined ? {} : { audio: settings.audio }),
    ...(settings.loop === undefined ? {} : { loop: settings.loop }),
    ...(keyframeIndexes === undefined ? {} : { keyframeIndexes }),
  };
}

function normalizeReferenceRoles(
  value: unknown,
  proposalIndex: number,
  lineIndex: number,
): readonly ProjectReferenceRole[] {
  if (value === undefined) return [];
  if (Array.isArray(value) && value.length > MAX_CANONICAL_REFERENCES) {
    editProjectLine(
      'REFERENCE_INVALID',
      'The project includes too many references for one line.',
      proposalIndex,
      lineIndex,
      'references',
    );
  }
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    editProjectLine('REFERENCE_INVALID', 'The project references are invalid.', proposalIndex, lineIndex, 'references');
  }
  const roles = value;
  for (let index = 0; index < roles.length; index += 1) {
    if (!Object.hasOwn(roles, index)) {
      editProjectLine('REFERENCE_INVALID', 'The project references are invalid.', proposalIndex, lineIndex, 'references');
    }
  }
  return roles.map((role) => {
    if (typeof role !== 'string' || !REFERENCE_ROLES.has(role)) {
      editProjectLine(
        'REFERENCE_INVALID',
        'The project includes an unsupported reference role.',
        proposalIndex,
        lineIndex,
        'references',
      );
    }
    return role as ProjectReferenceRole;
  });
}

function placeholdersFor(
  roles: readonly ProjectReferenceRole[],
  proposalIndex: number,
  lineIndex: number,
): CanonicalGenerationReference[] {
  return roles.map((role, index) => {
    const assetId = `project-pricing-${proposalIndex + 1}-${lineIndex + 1}-${index + 1}`;
    if (role === 'reference_image') {
      return {
        kind: 'asset', assetId, role: 'reference', slot: index, mediaKind: 'image', fieldId: 'reference_image_urls',
      };
    }
    return { kind: 'asset', assetId, role };
  });
}

function requireMembershipTier(value: unknown): AuthoritativeMembershipTier {
  if (value === 'member' || value === 'plus' || value === 'pro') return value;
  internalPricingError();
}

function validatePrice(
  result: GenerationPricingResult,
  membershipTier: AuthoritativeMembershipTier,
): BudgetMoney {
  const snapshot = result?.pricingSnapshot;
  if (
    !Number.isSafeInteger(result?.priceCents)
    || result.priceCents < 0
    || typeof result.currency !== 'string'
    || !CURRENCY_PATTERN.test(result.currency)
    || result.membershipTier !== membershipTier
    || !isPlainObject(snapshot)
    || snapshot.totalCents !== result.priceCents
    || snapshot.currency !== result.currency
    || snapshot.membershipTier !== membershipTier
  ) {
    internalPricingError();
  }
  return { amountCents: result.priceCents, currency: result.currency };
}

function requireLine(value: unknown, proposalIndex: number, lineIndex: number): Record<string, unknown> {
  if (!isPlainObject(value)) {
    editProjectLine('PARAMETER_INVALID', 'The project line is invalid.', proposalIndex, lineIndex, 'line');
  }
  const allowed = new Set([
    'purpose', 'engineId', 'mode', 'settings', 'referenceRoles', 'clipCount', 'attemptsPerClip',
  ]);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    editProjectLine('PARAMETER_INVALID', 'The project line contains an unsupported field.', proposalIndex, lineIndex, 'line');
  }
  return value;
}

export async function calculateAgentProjectBudget(
  input: AgentProjectBudgetInput,
  principal: AgentPrincipal,
  dependencies: AgentProjectBudgetDependencies = defaultDependencies,
): Promise<AgentProjectBudgetResult> {
  requirePrincipal(principal);
  const root = requireExactObject(input, ['proposals']);
  const rawProposals = requireDenseArray(root.proposals, 1, MAX_PROJECT_PROPOSALS);
  const engines = await dependencies.listPublicEngines();
  if (!Array.isArray(engines)) internalPricingError();
  const candidates = new Map(engines.map((candidate) => [candidate.engine.id, candidate]));
  const membership = await dependencies.getMembershipStatus(principal.userId);
  const membershipTier = requireMembershipTier(membership?.pricing?.tier);
  const catalogRevision = dependencies.computeCatalogRevision(engines);
  if (typeof catalogRevision !== 'string' || catalogRevision.length < 1 || catalogRevision.length > 256) {
    internalPricingError();
  }

  let lineCount = 0;
  let totalAttempts = 0;
  let currency: string | null = null;
  const proposals: AgentProjectBudgetProposal[] = [];

  for (let proposalIndex = 0; proposalIndex < rawProposals.length; proposalIndex += 1) {
    const rawProposal = requireExactObject(rawProposals[proposalIndex], ['name', 'lines']);
    const name = requireText(rawProposal.name, 160);
    const rawLines = requireDenseArray(rawProposal.lines, 1, MAX_PROJECT_LINES);
    lineCount += rawLines.length;
    if (lineCount > MAX_PROJECT_LINES) invalidParameter();
    let proposalBaseCents = 0;
    let proposalCreativeCents = 0;
    let proposalDurationSec = 0;
    const lines: AgentProjectBudgetLine[] = [];

    for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex += 1) {
      const rawLine = requireLine(rawLines[lineIndex], proposalIndex, lineIndex);
      const purpose = requireLineText(rawLine.purpose, 240, proposalIndex, lineIndex, 'purpose');
      const engineId = requireLineText(rawLine.engineId, 128, proposalIndex, lineIndex, 'engineId');
      const mode = rawLine.mode;
      const candidate = candidates.get(engineId);
      if (!candidate) {
        editProjectLine(
          'ENGINE_UNAVAILABLE',
          'The selected model is not currently available.',
          proposalIndex,
          lineIndex,
          'engineId',
        );
      }
      if (
        candidate.surface !== 'video'
        || typeof mode !== 'string'
        || !VIDEO_MODES.has(mode as ProjectVideoMode)
        || !candidate.publicModes.includes(mode as ProjectVideoMode)
      ) {
        editProjectLine(
          'MODE_UNSUPPORTED',
          'The selected model does not support this video mode.',
          proposalIndex,
          lineIndex,
          'mode',
        );
      }
      if (engineId === 'minimax-h3-max' && mode === 'ref2v') {
        editProjectLine(
          'REFERENCE_REQUIRED',
          'MiniMax H3 Max reference pricing requires the actual owned media. Use prepare_generation with asset references for a fixed customer quote.',
          proposalIndex,
          lineIndex,
          'references',
        );
      }
      const referenceRoles = normalizeReferenceRoles(rawLine.referenceRoles, proposalIndex, lineIndex);
      const supportsImagesOnly = supportsImageOnlyReferenceBudget(engineId, mode);
      const imagesOnly = supportsImagesOnly && referenceRoles.length > 0
        && referenceRoles.every(role => role === 'reference_image');
      if ((engineId === 'wan-3' || engineId === 'wan-3-prime' || isHappyWanEngineId(engineId))
        && (mode === 'v2v' || mode === 'extend' || (mode === 'ref2v' && !referenceRoles.includes('reference_image')))) {
        editProjectLine(
          'REFERENCE_REQUIRED',
          supportsImagesOnly
            ? 'For an estimate with still images only, declare reference_image once per image (two photos: ["reference_image","reference_image"]). If the media type is unclear, ask. For audio or video use prepare_generation with actual assets. Keep the other lines.'
            : 'This price depends on verified input video duration. Use prepare_generation with actual asset references for a fixed quote.',
          proposalIndex,
          lineIndex,
          'references',
        );
      }
      if (referenceRoles.includes('reference_image') && (!imagesOnly || referenceRoles.length > HAPPYWAN_REFERENCE_LIMITS.image)) {
        editProjectLine(
          'REFERENCE_INVALID',
          'Use reference_image only for an all-photo estimate on a mode with imageOnlyBudgetRole. Check its image limit in get_model_details.',
          proposalIndex,
          lineIndex,
          'references',
        );
      }
      const settings = {
        ...klingV45GenerationDefaults(engineId, mode),
        ...normalizeSettings(rawLine.settings, proposalIndex, lineIndex),
      };
      // A redundant fixed sound choice is equivalent to omission. A conflicting
      // request must remain visible and cannot be priced as the opposite setting.
      if (settings.audio !== undefined) {
        const sound = projectAgentModelModeDetails(candidate, mode as ProjectVideoMode, false).audio;
        if (sound !== 'optional') {
          if (settings.audio !== (sound === 'always_generated')) {
            editProjectLine('PARAMETER_INVALID', sound === 'always_generated'
              ? 'This mode always generates audio. Ask before changing the requested silent output or the model.'
              : 'This mode cannot generate audio. Ask before changing the requested soundtrack or the model.',
              proposalIndex, lineIndex, 'audio');
          }
          delete settings.audio;
        }
      }
      if (seedance26RequiresOwnedMedia(engineId, mode)
        || (isSeedance25EngineId(engineId) && ['i2v', 'v2v', 'extend'].includes(mode))
        || (['seedance-2-0', 'seedance-2-0-fast', 'seedance-2-0-mini'].includes(engineId)
          && ['i2v', 'v2v', 'extend'].includes(mode) && ['auto', 'adaptive'].includes(settings.aspectRatio ?? ''))) {
        editProjectLine(
          'REFERENCE_REQUIRED',
          'Seedance pricing requires verified source framing and video timing. Use prepare_generation with owned asset references for a fixed customer quote.',
          proposalIndex,
          lineIndex,
          'references',
        );
      }
      const clipCount = requireLineInteger(
        rawLine.clipCount, 1, MAX_PROJECT_CLIPS_PER_LINE, proposalIndex, lineIndex, 'clipCount',
      );
      const attemptsPerClip = requireLineInteger(
        rawLine.attemptsPerClip,
        1,
        MAX_PROJECT_ATTEMPTS_PER_CLIP,
        proposalIndex,
        lineIndex,
        'attemptsPerClip',
      );
      const pricedAttempts = checkedMultiplyCents(clipCount, attemptsPerClip);
      totalAttempts = checkedAddCents(totalAttempts, pricedAttempts);
      if (totalAttempts > MAX_PROJECT_TOTAL_ATTEMPTS) {
        editProjectLine(
          'PARAMETER_INVALID',
          'The project includes too many priced attempts.',
          proposalIndex,
          lineIndex,
          'attemptsPerClip',
        );
      }
      const request: CanonicalGenerationRequest = {
        schemaVersion: 1,
        surface: 'video',
        engineId,
        mode: mode as ProjectVideoMode,
        prompt: PROJECT_PROMPT,
        settings,
        references: placeholdersFor(referenceRoles, proposalIndex, lineIndex),
        outputCount: 1,
      };
      try {
        validateCanonicalGenerationCapabilities(request, candidate, {
          allowUnverifiedReferenceDuration: true,
        });
      } catch (error) {
        mapCapabilityError(error, proposalIndex, lineIndex);
      }
      if (isKlingV4SubjectEngineId(engineId) && ['i2v', 'ref2v', 'v2v'].includes(mode) && referenceRoles.length > 0) {
        editProjectLine(
          'REFERENCE_REQUIRED',
          'Kling reference pricing requires actual owned media to verify reference types and video timing. Use prepare_generation with asset references for a fixed customer quote.',
          proposalIndex,
          lineIndex,
          'references',
        );
      }
      let unitPrice: BudgetMoney;
      try {
        unitPrice = validatePrice(
          await dependencies.priceGeneration(request, membershipTier, candidate),
          membershipTier,
        );
      } catch (error) {
        if (error instanceof AgentApiError) throw error;
        internalPricingError();
      }
      if (currency !== null && currency !== unitPrice.currency) internalPricingError();
      currency = unitPrice.currency;
      const baseAttempts = clipCount;
      const creativeAttempts = checkedMultiplyCents(clipCount, attemptsPerClip - 1);
      const baseCents = checkedMultiplyCents(unitPrice.amountCents, baseAttempts);
      const creativeCents = checkedMultiplyCents(unitPrice.amountCents, creativeAttempts);
      const totalCents = checkedAddCents(baseCents, creativeCents);
      const intendedOutputDurationSec = checkedMultiplyCents(settings.durationSec, clipCount);
      proposalBaseCents = checkedAddCents(proposalBaseCents, baseCents);
      proposalCreativeCents = checkedAddCents(proposalCreativeCents, creativeCents);
      proposalDurationSec = checkedAddCents(proposalDurationSec, intendedOutputDurationSec);
      lines.push({
        purpose, engineId, mode: request.mode as AgentProjectBudgetLine['mode'], settings, referenceCount: referenceRoles.length,
        ...(imagesOnly ? { referenceAssumption: 'images_only' as const } : {}),
        clipCount, attemptsPerClip, unitPrice,
        baseProduction: { amountCents: baseCents, currency: unitPrice.currency, attempts: baseAttempts },
        creativeAttempts: { amountCents: creativeCents, currency: unitPrice.currency, attempts: creativeAttempts },
        total: { amountCents: totalCents, currency: unitPrice.currency }, intendedOutputDurationSec,
      });
    }
    const outputCurrency = currency;
    if (!outputCurrency) internalPricingError();
    const proposalTotalCents = checkedAddCents(proposalBaseCents, proposalCreativeCents);
    proposals.push({
      name, lines,
      baseProduction: { amountCents: proposalBaseCents, currency: outputCurrency },
      creativeAttempts: { amountCents: proposalCreativeCents, currency: outputCurrency },
      total: { amountCents: proposalTotalCents, currency: outputCurrency },
      intendedOutputDurationSec: proposalDurationSec,
    });
  }
  if (!currency) internalPricingError();
  return {
    proposals,
    currency,
    membershipTier,
    catalogRevision,
    pricingScope: 'connected_environment',
    quoteRequired: true,
    nextAction: 'discuss_and_refine',
  };
}
