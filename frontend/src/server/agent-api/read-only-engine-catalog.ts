import {
  cloneEngine,
  getBaseEngineIncludingHidden,
  getBaseEngines,
  getBaseEnginesByCategory,
  type EngineCategory,
} from '@/lib/engines';
import type { TransactionQueryExecutor } from '@/lib/db';
import {
  fetchEngineOverridesReadOnly,
  fetchEngineOverridesReadOnlyWithExecutor,
  fetchEngineSettingsReadOnly,
  fetchEngineSettingsReadOnlyWithExecutor,
  type EngineOverride,
  type EngineSettingsRecord,
} from '@/server/engine-configuration-read';
import {
  applyConfiguredEngineRuntimeOptions,
  projectConfiguredEngine,
  projectSandAiAvailability,
} from '@/server/engine-configuration-projection';
import type { EngineCaps } from '@/types/engines';
import { getPrivateRuntimeEngineById } from '@/server/video-generation/private-engine-registry';
import { projectSeededEngineSettings } from '@/server/engine-settings-defaults';

export type ReadOnlyEngineCatalogDependencies = Readonly<{
  databaseConfigured(): boolean;
  fetchSettings(): Promise<Map<string, EngineSettingsRecord>>;
  fetchOverrides(): Promise<Map<string, EngineOverride>>;
}>;

const defaultDependencies: ReadOnlyEngineCatalogDependencies = Object.freeze({
  databaseConfigured: () => Boolean(process.env.DATABASE_URL),
  fetchSettings: fetchEngineSettingsReadOnly,
  fetchOverrides: fetchEngineOverridesReadOnly,
});

async function projectReadOnlyEngines(
  baseEngines: EngineCaps[],
  includeDisabled: boolean,
  dependencies: ReadOnlyEngineCatalogDependencies,
  seededEngines: EngineCaps[] = getBaseEngines(),
): Promise<EngineCaps[]> {
  if (!dependencies.databaseConfigured()) return baseEngines.map((engine) => projectSandAiAvailability(cloneEngine(engine)));
  const [settings, overrides] = await Promise.all([
    dependencies.fetchSettings(),
    dependencies.fetchOverrides(),
  ]);
  const effectiveSettings = seededEngines.length ? projectSeededEngineSettings(seededEngines, settings) : settings;
  return baseEngines
    .map((engine) => projectConfiguredEngine(engine, effectiveSettings, overrides))
    .filter((entry) => includeDisabled || !entry.disabled)
    .map((entry) => applyConfiguredEngineRuntimeOptions(entry.engine));
}

export function getReadOnlyConfiguredEnginesByCategory(
  category: EngineCategory = 'video',
  includeDisabled = false,
  dependencies: ReadOnlyEngineCatalogDependencies = defaultDependencies,
): Promise<EngineCaps[]> {
  return projectReadOnlyEngines(getBaseEnginesByCategory(category), includeDisabled, dependencies);
}

export async function getReadOnlyConfiguredEngine(
  engineId: string,
  includeDisabled = false,
  dependencies: ReadOnlyEngineCatalogDependencies = defaultDependencies,
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const base = getBaseEngines().find((engine) => engine.id === engineId);
  if (!base) return undefined;
  const [configured] = await projectReadOnlyEngines([base], includeDisabled, dependencies, [base]);
  return configured;
}

export async function getReadOnlyConfiguredEngineIncludingHidden(
  engineId: string,
  includeDisabled = false,
  dependencies: ReadOnlyEngineCatalogDependencies = defaultDependencies,
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const base = getBaseEngineIncludingHidden(engineId);
  if (!base) return undefined;
  const [configured] = await projectReadOnlyEngines([base], includeDisabled, dependencies);
  return configured;
}

export async function getReadOnlyConfiguredEngineIncludingRuntimePrivate(
  engineId: string,
  includeDisabled = false,
  dependencies: ReadOnlyEngineCatalogDependencies = defaultDependencies,
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  // Only the public video population is refreshed by the generation seed.
  const publicBase = getBaseEngines().find((engine) => engine.id === engineId);
  const base = publicBase ?? getBaseEngineIncludingHidden(engineId) ?? getPrivateRuntimeEngineById(engineId);
  if (!base) return undefined;
  const [configured] = await projectReadOnlyEngines([base], includeDisabled, dependencies, publicBase ? [publicBase] : []);
  return configured;
}

async function readExecutorSnapshot(executor: TransactionQueryExecutor) {
  await executor.query('LOCK TABLE engine_settings, engine_overrides IN SHARE MODE');
  const [settings, overrides] = await Promise.all([
    fetchEngineSettingsReadOnlyWithExecutor(executor),
    fetchEngineOverridesReadOnlyWithExecutor(executor),
  ]);
  return { settings, overrides };
}

export async function getReadOnlyConfiguredEnginesByCategoryInExecutor(
  category: EngineCategory,
  executor: TransactionQueryExecutor,
): Promise<EngineCaps[]> {
  const { settings, overrides } = await readExecutorSnapshot(executor);
  const effectiveSettings = projectSeededEngineSettings(getBaseEngines(), settings);
  return getBaseEnginesByCategory(category)
    .map((engine) => projectConfiguredEngine(engine, effectiveSettings, overrides))
    .filter((entry) => !entry.disabled)
    .map((entry) => applyConfiguredEngineRuntimeOptions(entry.engine));
}

export async function getReadOnlyConfiguredEngineIncludingHiddenInExecutor(
  engineId: string,
  executor: TransactionQueryExecutor,
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const base = getBaseEngineIncludingHidden(engineId);
  if (!base) return undefined;
  const { settings, overrides } = await readExecutorSnapshot(executor);
  const effectiveSettings = projectSeededEngineSettings(getBaseEngines(), settings);
  const projected = projectConfiguredEngine(base, effectiveSettings, overrides);
  return projected.disabled ? undefined : applyConfiguredEngineRuntimeOptions(projected.engine);
}
