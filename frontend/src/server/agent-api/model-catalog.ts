import { agentSeedanceWorkflowEnabled } from './seedance-workflow';
import { listFalEngines } from '@/config/falEngines';
import { getModelRegistryEntryById } from '@/config/model-registry';
import { HAPPYWAN_ENGINE_IDS, HAPPYWAN_MAX_DURATION_SEC, isHappyWanEngineId } from '@/lib/happywan';
import { listActiveVideoInputFields } from '@/lib/video-input-schema';
import {
  getRuntimeModelById,
  getRuntimeModelSuccessor,
  type RuntimeModelEntry,
} from '@/config/model-runtime';
import type { TransactionQueryExecutor } from '@/lib/db';
import {
  getReadOnlyConfiguredEnginesByCategory,
  getReadOnlyConfiguredEnginesByCategoryInExecutor,
  getReadOnlyConfiguredEngineIncludingHidden,
  getReadOnlyConfiguredEngineIncludingHiddenInExecutor,
  type ReadOnlyEngineCatalogDependencies,
} from './read-only-engine-catalog';
import {
  resolveAgentGenerationEngineExecutability,
  resolveAgentGenerationModeExecutability,
  isAgentGenerationEngineExecutable,
  isAgentGenerationModeExecutable,
  type AgentGenerationExecutabilityEnvironment,
} from '@/server/agent-runtime/model-executability';
import { normalizeVideoDurationOption } from '@/server/video-generation/execution-constraints';
import type { EngineCaps, EngineModeUiCaps, Mode } from '@/types/engines';
import { getPrivateRuntimeEngineById } from '@/server/video-generation/private-engine-registry';

import type { AgentGenerationMode, AgentModel, AgentModelFilter } from './types';
import { toCanonicalGenerationMode, toEngineGenerationMode } from './generation-mode-aliases';
import { isAgentModelRecommendationEligible } from './model-editorial-policy';
import {
  isPublicAgentEngine,
  listPublicAgentModes,
  type AgentPublicGenerationEngine,
} from './public-engine-policy';

export type { AgentPublicGenerationEngine } from './public-engine-policy';
export { isAgentGenerationEngineExecutable } from '@/server/agent-runtime/model-executability';

const SURFACE_BY_ENGINE_ID = new Map<string, 'video' | 'image'>(
  listFalEngines().flatMap((entry) => {
    const category = entry.category ?? 'video';
    return category === 'video' || category === 'image' ? [[entry.id, category]] : [];
  })
);
const MODE_CAPS_BY_ENGINE_ID = new Map<string, Partial<Record<AgentGenerationMode, EngineModeUiCaps>>>(
  listFalEngines().map((entry) => [
    entry.id,
    Object.fromEntries(
      entry.modes
        .flatMap((mode) => {
          const surface = entry.category === 'image' ? 'image' : 'video';
          const canonical = toCanonicalGenerationMode(entry.id, surface, mode.mode);
          return canonical ? [[canonical, mode.ui]] : [];
        }),
    ) as Partial<Record<AgentGenerationMode, EngineModeUiCaps>>,
  ]),
);

export type AgentModelCatalogDeps = {
  listEngines(): Promise<EngineCaps[]>;
  getEngineIncludingHidden?(engineId: string): Promise<EngineCaps | undefined>;
  surfaceByEngineId(engineId: string): 'video' | 'image' | null;
  isEngineExecutable?(engine: EngineCaps): boolean;
  isModeExecutable?(engine: EngineCaps, mode: Mode): boolean;
  isSeedanceWorkflowModeExecutable?(engine: EngineCaps, mode: Mode): boolean;
};

export type AgentModelAccessContext = Readonly<{
  allowedPrelaunchModelIds: ReadonlySet<string>;
}>;

export type AgentModelCandidate = {
  model: AgentModel;
  latencyTier: EngineCaps['latencyTier'];
  discoveryRank: number | null;
  selectionGroup: string;
};

export type AgentPublicCatalogEngine = AgentPublicGenerationEngine & {
  generationEnabled: boolean;
};

export function createAgentModelCatalogDeps(
  environment?: AgentGenerationExecutabilityEnvironment,
  readOnlyDependencies?: ReadOnlyEngineCatalogDependencies,
): AgentModelCatalogDeps {
  return {
    listEngines: () => getReadOnlyConfiguredEnginesByCategory('all', false, readOnlyDependencies),
    getEngineIncludingHidden: (engineId) =>
      getReadOnlyConfiguredEngineIncludingHidden(engineId, false, readOnlyDependencies)
        .then((engine) => engine ?? getPrivateRuntimeEngineById(engineId)),
    surfaceByEngineId(engineId) {
      const configured = SURFACE_BY_ENGINE_ID.get(engineId);
      if (configured) return configured;
      const runtime = getRuntimeModelById(engineId);
      return runtime?.category === 'video' || runtime?.category === 'image'
        ? runtime.category
        : null;
    },
    isEngineExecutable: environment
      ? (engine) => resolveAgentGenerationEngineExecutability(engine, environment).executable
      : isAgentGenerationEngineExecutable,
    isSeedanceWorkflowModeExecutable: (engine, mode) => resolveAgentGenerationModeExecutability(
      engine, mode, environment, { nativeSeedanceWorkflow: true }).executable,
    isModeExecutable: environment
      ? (engine, mode) => resolveAgentGenerationModeExecutability(engine, mode, environment).executable
      : isAgentGenerationModeExecutable,
  };
}

const defaultDeps: AgentModelCatalogDeps = createAgentModelCatalogDeps();

function referenceImagesSupported(engine: EngineCaps, modes: AgentGenerationMode[]): boolean {
  // A mode may accept an image alongside its primary source, including video edits.
  // Match get_model_details using the active required and optional fields.
  if (engine.inputSchema) {
    return modes.some((mode) =>
      listActiveVideoInputFields(engine.inputSchema, toEngineGenerationMode(engine.id, mode))
        .some((field) => field.type === 'image'),
    );
  }
  // Older descriptors without an input schema keep their conventional mode flags.
  return modes.some((mode) =>
    mode === 'i2v' || mode === 'i2v_standard' || mode === 'ref2v' || mode === 'fl2v' || mode === 'i2i'
  );
}

function maximumModeDurationSec(
  caps: EngineModeUiCaps,
  engine: Pick<EngineCaps, 'id' | 'maxDurationSec'>,
): number | null {
  const engineMaximumDurationSec = engine.maxDurationSec;
  if (caps.durationPolicy === 'source_video' && isHappyWanEngineId(engine.id)) {
    return Math.min(engineMaximumDurationSec, HAPPYWAN_MAX_DURATION_SEC);
  }
  if (!caps.duration) return null;
  if (!('options' in caps.duration)) return engineMaximumDurationSec;
  const numericOptions = caps.duration.options
    .map(normalizeVideoDurationOption)
    .filter((value): value is number => typeof value === 'number');
  if (!numericOptions.length) return null;
  return Math.min(engineMaximumDurationSec, Math.max(...numericOptions));
}

function toCandidate(
  engine: EngineCaps,
  surface: 'video' | 'image',
  modes: AgentGenerationMode[],
  generationEnabled: boolean,
  scopedMode?: Readonly<{ mode: AgentGenerationMode; caps: EngineModeUiCaps }>,
): AgentModelCandidate {
  const registryEntry = getModelRegistryEntryById(engine.id);
  const runtime = getRuntimeModelById(engine.id);
  const successor = runtime
    ? getRuntimeModelSuccessor(runtime)
      ?? (runtime.publicTargetId ? getRuntimeModelById(runtime.publicTargetId) : null)
    : null;
  const aspectRatios = scopedMode ? scopedMode.caps.aspectRatio ?? [] : engine.aspectRatios;
  const resolutions = scopedMode ? scopedMode.caps.resolution ?? [] : engine.resolutions;
  const maxDurationSec = surface === 'video'
    ? scopedMode
      ? maximumModeDurationSec(scopedMode.caps, engine)
      : engine.maxDurationSec
    : null;
  return {
    model: {
      id: engine.id,
      label: engine.label,
      surface,
      modes: scopedMode ? [scopedMode.mode] : modes,
      aspectRatios: [...aspectRatios],
      resolutions: [...resolutions],
      maxDurationSec,
      audio: surface === 'video' && engine.audio,
      referenceImages: referenceImagesSupported(engine, scopedMode ? [scopedMode.mode] : modes),
      availability: engine.availability,
      generationEnabled,
      lifecycle: runtime?.lifecycle ?? 'current',
      successor: successor ? { id: successor.id, slug: successor.slug } : null,
      recommendedByDefault: isAgentModelRecommendationEligible(engine.id, runtime?.lifecycle),
    },
    latencyTier: engine.latencyTier,
    discoveryRank: registryEntry?.publication.app.discoveryRank ?? null,
    selectionGroup:
      registryEntry?.family ?? registryEntry?.publication.app.variantGroup ?? engine.id,
  };
}

function isVisibleRuntimeModel(
  runtime: RuntimeModelEntry | null,
  exactId: string | undefined,
  access: AgentModelAccessContext | undefined,
  includeExecutableLegacy: boolean,
): boolean {
  if (!runtime) return true;
  if (!exactId) return runtime.publication.app.published
    && (runtime.lifecycle === 'current' || (includeExecutableLegacy && runtime.lifecycle === 'legacy'));
  if (runtime.publication.app.published) return true;
  if (runtime.lifecycle === 'deep_legacy' || runtime.lifecycle === 'retired') return true;
  return runtime.lifecycle === 'current' && access?.allowedPrelaunchModelIds.has(runtime.id) === true;
}

function isExecutableLifecycle(runtime: RuntimeModelEntry | null): boolean {
  return runtime?.lifecycle !== 'deep_legacy' && runtime?.lifecycle !== 'retired';
}

export async function listPublicAgentCatalogEngines(
  deps: AgentModelCatalogDeps = defaultDeps,
  options: Readonly<{
    exactId?: string;
    access?: AgentModelAccessContext;
    includeExecutableLegacy?: boolean;
  }> = {},
): Promise<AgentPublicCatalogEngine[]> {
  const listed = await deps.listEngines();
  const exactRuntime = options.exactId ? getRuntimeModelById(options.exactId) : null;
  const hidden = options.exactId
    && !listed.some((engine) => engine.id === options.exactId)
    && isVisibleRuntimeModel(exactRuntime, options.exactId, options.access, options.includeExecutableLegacy === true)
    ? await deps.getEngineIncludingHidden?.(options.exactId)
    : undefined;
  const engines = hidden ? [...listed, hidden] : listed;
  return engines.flatMap((engine) => {
    const runtime = getRuntimeModelById(engine.id);
    if (!isVisibleRuntimeModel(runtime, options.exactId, options.access, options.includeExecutableLegacy === true)) return [];
    const surface = deps.surfaceByEngineId(engine.id);
    if (!isPublicAgentEngine(engine, surface)) return [];
    const modes = listPublicAgentModes(engine, surface);
    const configuredModeCaps = (engine.modeCaps ?? {}) as Partial<
      Record<AgentGenerationMode, EngineModeUiCaps>
    >;
    const registryModeCaps = MODE_CAPS_BY_ENGINE_ID.get(engine.id) ?? {};
    const modeCaps = Object.fromEntries(
      modes.flatMap((mode) => {
        const engineMode = toEngineGenerationMode(engine.id, mode) as AgentGenerationMode;
        const caps = configuredModeCaps[mode] ?? configuredModeCaps[engineMode] ?? registryModeCaps[mode];
        return caps ? [[mode, caps]] : [];
      }),
    ) as AgentPublicGenerationEngine['modeCaps'];
    const configuredModes = modes.filter((mode) => Boolean(modeCaps[mode]));
    if (!configuredModes.length) return [];
    const executableModes = configuredModes.filter((mode) =>
      deps.isModeExecutable?.(engine, toEngineGenerationMode(engine.id, mode)) !== false
    );
    const seedanceWorkflowModes = engine.id === 'seedance-2-5' ? configuredModes.filter(mode =>
      ['t2v','i2v','ref2v','v2v','extend'].includes(mode)
      && (deps.isSeedanceWorkflowModeExecutable ?? deps.isModeExecutable)?.(engine, toEngineGenerationMode(engine.id, mode)) !== false) : undefined;
    const generationEnabled = isExecutableLifecycle(runtime)
      && ((deps.isEngineExecutable?.(engine) !== false && executableModes.length > 0)
        || (agentSeedanceWorkflowEnabled() && Boolean(seedanceWorkflowModes?.length)));
    return [{
      engine,
      surface,
      publicModes: executableModes,
      ...(seedanceWorkflowModes ? { seedanceWorkflowModes } : {}),
      modeCaps,
      generationEnabled,
    }];
  });
}

export async function listPublicAgentGenerationEngines(
  deps: AgentModelCatalogDeps = defaultDeps,
  access?: AgentModelAccessContext,
): Promise<AgentPublicGenerationEngine[]> {
  const listedEngines = await deps.listEngines();
  const cachedDeps: AgentModelCatalogDeps = {
    ...deps,
    listEngines: async () => listedEngines,
  };
  const publicCandidates = await listPublicAgentCatalogEngines(cachedDeps, { includeExecutableLegacy: true });
  const prelaunchCandidates: AgentPublicCatalogEngine[] = [];
  for (const exactId of access?.allowedPrelaunchModelIds ?? []) {
    prelaunchCandidates.push(...await listPublicAgentCatalogEngines(cachedDeps, { exactId, access }));
  }
  const byId = new Map([...publicCandidates, ...prelaunchCandidates].map((entry) => [entry.engine.id, entry]));
  return [...byId.values()].flatMap(({ generationEnabled, ...candidate }) => generationEnabled ? [candidate] : []);
}

export async function listPublicAgentGenerationEnginesInExecutor(
  executor: TransactionQueryExecutor,
  environment?: AgentGenerationExecutabilityEnvironment,
  access?: AgentModelAccessContext,
): Promise<AgentPublicGenerationEngine[]> {
  return listPublicAgentGenerationEngines({
    listEngines: () => getReadOnlyConfiguredEnginesByCategoryInExecutor('all', executor),
    getEngineIncludingHidden: (engineId) => getReadOnlyConfiguredEngineIncludingHiddenInExecutor(engineId, executor)
      .then((engine) => engine ?? getPrivateRuntimeEngineById(engineId)),
    surfaceByEngineId(engineId) {
      const configured = SURFACE_BY_ENGINE_ID.get(engineId);
      if (configured) return configured;
      const runtime = getRuntimeModelById(engineId);
      return runtime?.category === 'video' || runtime?.category === 'image'
        ? runtime.category
        : null;
    },
    isEngineExecutable: environment
      ? (engine) => resolveAgentGenerationEngineExecutability(engine, environment).executable
      : isAgentGenerationEngineExecutable,
    isSeedanceWorkflowModeExecutable: (engine, mode) => resolveAgentGenerationModeExecutability(
      engine, mode, environment, { nativeSeedanceWorkflow: true }).executable,
    isModeExecutable: environment
      ? (engine, mode) => resolveAgentGenerationModeExecutability(engine, mode, environment).executable
      : isAgentGenerationModeExecutable,
  }, access);
}

function matchesFilter(model: AgentModel, filter: AgentModelFilter): boolean {
  if (filter.id && model.id !== filter.id) return false;
  if (filter.surface && model.surface !== filter.surface) return false;
  if (filter.mode && !model.modes.includes(filter.mode)) return false;
  if (filter.aspectRatio && !model.aspectRatios.includes(filter.aspectRatio)) return false;
  if (filter.resolution && !model.resolutions.includes(filter.resolution)) return false;
  if (
    typeof filter.maxDurationSec === 'number' &&
    (model.maxDurationSec == null || model.maxDurationSec < filter.maxDurationSec)
  ) {
    return false;
  }
  if (typeof filter.audio === 'boolean' && model.audio !== filter.audio) return false;
  if (typeof filter.referenceImages === 'boolean' && model.referenceImages !== filter.referenceImages) return false;
  return true;
}

// A recommendation can require several constraints to hold in the same mode.
// Keep the public capability flags intact and report only matching modes' limits.
function combineMatchingModes(matches: AgentModelCandidate[]): AgentModelCandidate[] {
  if (matches.length < 2) return matches;
  const first = matches[0];
  const models = matches.map(({ model }) => model);
  const durations = models.flatMap(model => model.maxDurationSec == null ? [] : [model.maxDurationSec]);
  return [{
    ...first,
    model: {
      ...first.model,
      modes: models.flatMap(model => model.modes),
      aspectRatios: [...new Set(models.flatMap(model => model.aspectRatios))],
      resolutions: [...new Set(models.flatMap(model => model.resolutions))],
      maxDurationSec: durations.length ? Math.max(...durations) : null,
      referenceImages: models.some(model => model.referenceImages),
    },
  }];
}

export async function listAgentModelCandidates(
  filter: AgentModelFilter = {},
  deps: AgentModelCatalogDeps = defaultDeps,
  options: Readonly<{
    generationEnabledOnly?: boolean;
    matchesMode?: (entry: AgentPublicCatalogEngine, mode: AgentGenerationMode) => boolean;
  }> = {},
  access?: AgentModelAccessContext,
): Promise<AgentModelCandidate[]> {
  const engines = await listPublicAgentCatalogEngines(deps, { exactId: filter.id, access });
  return engines.flatMap(entry => {
    const { engine, surface, publicModes: modes, modeCaps, generationEnabled } = entry;
    if (options.generationEnabledOnly && !generationEnabled) return [];
    if (filter.mode && !modes.includes(filter.mode)) return [];
    const { matchesMode } = options;
    if (matchesMode) {
      const requestedModes = filter.mode ? [filter.mode] : modes;
      return combineMatchingModes(requestedModes.flatMap(mode => {
        const caps = modeCaps[mode];
        if (!caps) return [];
        const candidate = toCandidate(engine, surface, modes, generationEnabled, { mode, caps });
        return matchesFilter(candidate.model, filter) && matchesMode(entry, mode) ? [candidate] : [];
      }));
    }
    const selectedModeCaps = filter.mode ? modeCaps[filter.mode] : undefined;
    if (filter.mode && !selectedModeCaps) return [];
    const candidate = toCandidate(
      engine,
      surface,
      modes,
      generationEnabled,
      filter.mode && selectedModeCaps ? { mode: filter.mode, caps: selectedModeCaps } : undefined,
    );
    return matchesFilter(candidate.model, filter) ? [candidate] : [];
  });
}

export async function listAgentModels(
  filter: AgentModelFilter = {},
  deps: AgentModelCatalogDeps = defaultDeps
): Promise<AgentModel[]> {
  const models = (await listAgentModelCandidates(filter, deps)).map((candidate) => candidate.model);
  const promotedModels = HAPPYWAN_ENGINE_IDS.flatMap((id) =>
    models.filter((model) => model.id === id && model.generationEnabled),
  );
  if (promotedModels.length) {
    const firstPlacement = models.findIndex((model) => model.generationEnabled &&
      (isHappyWanEngineId(model.id) || model.id === 'wan-3' || model.id === 'wan-3-prime'));
    const remaining = models.filter((model) => !promotedModels.includes(model));
    remaining.splice(firstPlacement, 0, ...promotedModels);
    return filter.limit === undefined ? remaining : remaining.slice(0, filter.limit);
  }
  return filter.limit === undefined ? models : models.slice(0, filter.limit);
}
