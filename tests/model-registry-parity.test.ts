import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildLocalizedModelPath } from '../frontend/config/model-registry.ts';
import {
  createRuntimeModelResolver,
  getRuntimeModelByCanonicalSlug,
  getRuntimeModelById,
  getRuntimeModelSuccessor,
  isRuntimeModelRecommendedByDefault,
  listRuntimeModels,
  resolveRuntimeEngineInput,
  resolveRuntimePublicSlug,
  toLegacyModelSurfaces,
} from '../frontend/config/model-runtime.ts';
import { buildModelRuntimeProjection } from '../scripts/lib/model-runtime-projection.mjs';
import {
  canonicalizeFalModelSlug,
  getFalEngineBySlug,
  listFalEngines,
} from '../frontend/src/config/falEngines.ts';
import { normalizeEngineId } from '../frontend/src/lib/engine-alias.ts';
import {
  getCanonicalSlug,
  getEngineIdFromSlug,
} from '../frontend/src/lib/model-slugs.ts';
import {
  MODEL_FAMILIES,
  getModelFamilyExamplesPageConfig,
} from '../frontend/config/model-families.ts';

const baseline = JSON.parse(readFileSync('tests/fixtures/model-registry-baseline.json', 'utf8'));
const APPROVED_SUCCESSORS = {
  'gpt-image-2': 'gpt-image-2-5-flare',
  'nano-banana-2': 'nano-banana-3',
  'ltx-2-3': 'ltx-2-5-pro',
  'ltx-2-3-fast': 'ltx-2-5-fast',
  'ltx-2': 'ltx-2-5-pro',
  'ltx-2-fast': 'ltx-2-5-fast',
  'wan-2-6': 'wan-3',
  'wan-2-5': 'wan-3',
} as const;

test('runtime model projection matches every baseline identity and surface', () => {
  const runtimeById = new Map(listRuntimeModels().map((model) => [model.id, model]));
  const reciprocalSeedance25PairOwners = new Set([
    'kling-3-pro',
    'seedance-2-0',
    'veo-3-1',
  ]);
  const reciprocalMinimaxH3PairOwners = new Set([
    'kling-o3-pro',
    'seedance-2-5',
    'veo-3-1',
  ]);
  const reciprocalP0PairByOwner = new Map([
    ['sora-2', 'grok-imagine-video-1-5'],
    ['ltx-2-3', 'ltx-2-5-pro'],
    ['ltx-2-3-fast', 'ltx-2-5-fast'],
    ['wan-2-6', 'wan-3'],
  ]);
  const reciprocalLaterPairByOwner = new Map([
    ['gemini-omni-flash', 'kling-3-turbo-pro'],
    ['wan-3', 'happywan'],
    ['seedance-2-5', 'happywan'],
  ]);
  for (const expected of baseline.models) {
    const actual = runtimeById.get(expected.id);
    assert.ok(actual, `missing runtime model ${expected.id}`);
    assert.equal(actual.slug, expected.slug);
    assert.equal(actual.family, expected.family);
    assert.equal(actual.category, expected.category);
    const archived = ['sora-2', 'sora-2-pro', 'seedance-1-5-pro', 'pika-text-to-video'].includes(expected.id);
    const demoted = ['gpt-image-2', 'nano-banana-2'].includes(expected.id);
    assert.equal(actual.lifecycle, archived ? 'deep_legacy' : demoted ? 'legacy' : expected.lifecycle);
    assert.equal(
      actual.successorId,
      APPROVED_SUCCESSORS[expected.id as keyof typeof APPROVED_SUCCESSORS] ?? expected.successorId,
    );
    const actualPublication = toLegacyModelSurfaces(actual);
    if (['seedance-2-5', 'seedance-2-0-fast', 'kling-v4-flash', 'veo-3-1-fast', 'ltx-2-5-fast', 'minimax-h3'].includes(expected.id)) {
      for (const key of ['suggestOpponents', 'publishedPairs'] as const) {
        assert.equal(actualPublication.compare[key].filter(slug => slug === 'seedance-2-5-flash').length, 1, expected.id);
        actualPublication.compare[key] = actualPublication.compare[key].filter(slug => slug !== 'seedance-2-5-flash');
      }
    }

    if (reciprocalSeedance25PairOwners.has(expected.id)) {
      assert.equal(
        actualPublication.compare.publishedPairs.filter((slug) => slug === 'seedance-2-5').length,
        1,
        expected.id,
      );
      actualPublication.compare.publishedPairs = actualPublication.compare.publishedPairs.filter(
        (slug) => slug !== 'seedance-2-5',
      );
    }
    if (reciprocalMinimaxH3PairOwners.has(expected.id)) {
      assert.equal(
        actualPublication.compare.publishedPairs.filter((slug) => slug === 'minimax-h3').length,
        1,
        expected.id,
      );
      actualPublication.compare.publishedPairs = actualPublication.compare.publishedPairs.filter(
        (slug) => slug !== 'minimax-h3',
      );
    }
    const reciprocalP0Pair = reciprocalP0PairByOwner.get(expected.id);
    if (reciprocalP0Pair) {
      assert.equal(
        actualPublication.compare.suggestOpponents.filter((slug) => slug === reciprocalP0Pair).length,
        1,
        expected.id,
      );
      assert.equal(
        actualPublication.compare.publishedPairs.filter((slug) => slug === reciprocalP0Pair).length,
        1,
        expected.id,
      );
      actualPublication.compare.suggestOpponents = actualPublication.compare.suggestOpponents.filter(
        (slug) => slug !== reciprocalP0Pair,
      );
      actualPublication.compare.publishedPairs = actualPublication.compare.publishedPairs.filter(
        (slug) => slug !== reciprocalP0Pair,
      );
    }
    const reciprocalLaterPair = reciprocalLaterPairByOwner.get(expected.id);
    if (reciprocalLaterPair) {
      assert.equal(
        actualPublication.compare.suggestOpponents.filter((slug) => slug === reciprocalLaterPair).length,
        1,
        expected.id,
      );
      assert.equal(
        actualPublication.compare.publishedPairs.filter((slug) => slug === reciprocalLaterPair).length,
        1,
        expected.id,
      );
      actualPublication.compare.suggestOpponents = actualPublication.compare.suggestOpponents.filter(
        (slug) => slug !== reciprocalLaterPair,
      );
      actualPublication.compare.publishedPairs = actualPublication.compare.publishedPairs.filter(
        (slug) => slug !== reciprocalLaterPair,
      );
    }
    if (expected.id === 'gemini-omni-flash') {
      assert.deepEqual(actualPublication.examples, {
        includeInFamilyResolver: true,
        includeInFamilyCopy: true,
      });
      actualPublication.examples = expected.publication.examples;
    }
    assert.deepEqual(actualPublication, archived ? {
      ...expected.publication, app: { enabled: false }, pricing: { includeInEstimator: false },
      examples: { ...expected.publication.examples, ...(['seedance-1-5-pro', 'pika-text-to-video'].includes(expected.id) ? { includeInFamilyCopy: false } : {}) },
    } : expected.publication);
  }
});

test('runtime projection derives successor slugs without changing identity or public routing', () => {
  const registry = JSON.parse(readFileSync('frontend/config/model-registry.json', 'utf8'));
  const source = structuredClone(registry.models.find((model: any) => model.id === 'happy-horse-1-0'));
  const target = structuredClone(registry.models.find((model: any) => model.id === 'happy-horse-1-1'));
  source.lifecycle = 'legacy';
  source.successorId = target.id;
  target.lifecycle = 'current';
  target.successorId = null;
  const runtime = buildModelRuntimeProjection({ schemaVersion: 2, models: [source, target], tombstones: [] });
  const resolver = createRuntimeModelResolver(runtime);
  const projectedSource = resolver.getById(source.id);

  assert.equal(projectedSource?.successorId, target.id);
  assert.equal(projectedSource?.successorSlug, target.slug);
  assert.equal(resolver.getSuccessor(source.id)?.id, target.id);
  assert.equal(resolver.isRecommendedByDefault(source.id), false);
  assert.equal(resolver.isRecommendedByDefault(target.id), true);
  assert.equal(resolver.resolveEngineInput(source.id)?.id, source.id);
  assert.equal(resolver.resolvePublicSlug(source.slug)?.id, source.id);
  assert.equal(Object.hasOwn(projectedSource!, 'publicTargetId'), false);
});

test('runtime lifecycle helpers and Fal materialization share canonical recommendation policy', () => {
  const runtimeById = new Map(listRuntimeModels().map((model) => [model.id, model]));
  for (const engine of listFalEngines()) {
    const model = runtimeById.get(engine.id);
    assert.ok(model, engine.id);
    assert.equal(engine.lifecycle, model.lifecycle, engine.id);
    assert.equal(engine.successorId, model.successorId, engine.id);
    assert.equal(engine.successorSlug, model.successorSlug, engine.id);
    assert.equal(engine.isLegacy, model.lifecycle !== 'current', engine.id);
    assert.equal(isRuntimeModelRecommendedByDefault(model), model.lifecycle === 'current', engine.id);
    assert.equal(getRuntimeModelSuccessor(model)?.id ?? null, model.successorId, engine.id);
  }
});

test('generated catalog and rosters project registry lifecycle and successor identity consistently', () => {
  const registry = JSON.parse(readFileSync('frontend/config/model-registry.json', 'utf8'));
  const catalog = JSON.parse(readFileSync('frontend/config/engine-catalog.json', 'utf8'));
  const frontendRoster = JSON.parse(readFileSync('frontend/config/model-roster.json', 'utf8'));
  const docsRoster = JSON.parse(readFileSync('docs/model-roster.json', 'utf8'));
  const docsRosterCsv = readFileSync('docs/model-roster.csv', 'utf8');
  const registryById = new Map(registry.models.map((model: any) => [model.id, model]));

  assert.deepEqual(frontendRoster, docsRoster);
  assert.match(
    docsRosterCsv,
    /^engineId,marketingName,brandId,modelSlug,family,lifecycle,successorId,successorSlug,/,
  );
  assert.match(docsRosterCsv, /^happy-horse-1-0,[^\n]*,legacy,,,/m);
  assert.match(
    docsRosterCsv,
    /^ltx-2,LTX Video 2\.0 Pro,lightricks,ltx-2,ltx,deep_legacy,ltx-2-5-pro,ltx-2-5-pro,/m,
  );
  for (const entry of [...catalog, ...frontendRoster]) {
    const source = registryById.get(entry.engineId) as any;
    assert.ok(source, entry.engineId);
    assert.equal(entry.lifecycle, source.lifecycle, entry.engineId);
    assert.equal(entry.successorId, source.successorId, entry.engineId);
    assert.equal(
      entry.successorSlug,
      source.successorId ? registryById.get(source.successorId)?.slug ?? null : null,
      entry.engineId,
    );
  }
});

test('canonical lifecycle classifies every approved non-current model and authors only approved successors', () => {
  const nonCurrent = Object.fromEntries(
    listRuntimeModels()
      .filter((model) => model.lifecycle !== 'current')
      .map((model) => [model.id, model.lifecycle]),
  );
  assert.deepEqual(nonCurrent, {
    'gpt-image-2': 'legacy',
    'happy-horse-1-0': 'legacy',
    'kling-2-5-turbo': 'legacy',
    'kling-2-6-pro': 'legacy',
    'ltx-2': 'deep_legacy',
    'ltx-2-3': 'legacy',
    'ltx-2-3-fast': 'legacy',
    'ltx-2-fast': 'deep_legacy',
    lumaRay2: 'legacy',
    lumaRay2_flash: 'legacy',
    'nano-banana': 'legacy',
    'nano-banana-2': 'legacy',
    'pika-text-to-video': 'deep_legacy',
    'seedance-1-5-pro': 'deep_legacy',
    'sora-2': 'deep_legacy',
    'sora-2-pro': 'deep_legacy',
    'wan-2-5': 'deep_legacy',
    'wan-2-6': 'legacy',
  });
  assert.deepEqual(
    Object.fromEntries(
      listRuntimeModels()
        .filter((model) => model.successorId !== null)
        .map((model) => [model.id, model.successorId]),
    ),
    APPROVED_SUCCESSORS,
  );
});

test('legacy app projection preserves registry-owned launch metadata', () => {
  const model = getRuntimeModelById('seedance-2-5');
  assert.ok(model);
  assert.equal(model.publication.app.launchBadge, 'new');
  assert.deepEqual(toLegacyModelSurfaces(model).app, {
    enabled: true,
    discoveryRank: -3,
    variantGroup: 'seedance-2-0',
    variantLabel: '2.5',
    launchBadge: 'new',
  });
});

test('every published runtime model has canonical localized paths', () => {
  for (const model of listRuntimeModels().filter((entry) => entry.publication.model.published)) {
    assert.equal(buildLocalizedModelPath('en', model.slug), `/models/${model.slug}`);
    assert.equal(buildLocalizedModelPath('fr', model.slug), `/fr/modeles/${model.slug}`);
    assert.equal(buildLocalizedModelPath('es', model.slug), `/es/modelos/${model.slug}`);
  }
});

test('runtime projection resolves every frozen explicit alias', () => {
  for (const row of baseline.internalAliases) {
    assert.equal(resolveRuntimeEngineInput(row.alias)?.id, row.targetId, row.alias);
  }
  for (const row of baseline.publicSlugAliases) {
    assert.equal(resolveRuntimePublicSlug(row.alias)?.slug, row.targetSlug, row.alias);
  }
});

test('runtime projection keeps engine and public aliases in separate namespaces', () => {
  assert.equal(resolveRuntimeEngineInput('veo3')?.id, 'veo-3-1-fast');
  assert.equal(resolveRuntimePublicSlug('veo3')?.id, 'veo-3-1');
});

test('runtime facade normalizes canonical lookups and rejects missing inputs', () => {
  assert.equal(getRuntimeModelById(' VEO-3-1 ')?.id, 'veo-3-1');
  assert.equal(getRuntimeModelByCanonicalSlug(' VEO-3-1-FAST ')?.slug, 'veo-3-1-fast');
  assert.equal(getRuntimeModelById('missing-model'), null);
  assert.equal(getRuntimeModelByCanonicalSlug('missing-model'), null);
  assert.equal(resolveRuntimeEngineInput(undefined), null);
  assert.equal(resolveRuntimeEngineInput('  '), null);
  assert.equal(resolveRuntimePublicSlug('missing-model'), null);
});

test('generated runtime document excludes registry-only replacement and tombstone data', () => {
  const runtime = JSON.parse(readFileSync('frontend/config/model-runtime.json', 'utf8'));
  const registry = JSON.parse(readFileSync('frontend/config/model-registry.json', 'utf8'));
  const registryById = new Map(registry.models.map((model: any) => [model.id, model]));
  assert.equal(Object.hasOwn(runtime, 'tombstones'), false);
  assert.equal(runtime.models.every((model: object) => !Object.hasOwn(model, 'replacement')), true);
  for (const model of runtime.models) {
    const source = registryById.get(model.id) as any;
    assert.equal(Object.hasOwn(model, 'publicTargetId'), Boolean(source.replacement), model.id);
  }
});

test('legacy facades resolve the frozen registry compatibility matrix', () => {
  for (const row of baseline.internalAliases) {
    assert.equal(normalizeEngineId(row.alias), row.targetId, row.alias);
  }
  for (const row of baseline.publicSlugAliases) {
    assert.equal(canonicalizeFalModelSlug(row.alias), row.targetSlug, row.alias);
    assert.equal(getFalEngineBySlug(row.alias)?.modelSlug, row.targetSlug, row.alias);
  }
  for (const model of baseline.models) {
    assert.equal(getCanonicalSlug(model.id), model.slug);
    assert.equal(getEngineIdFromSlug(model.slug), model.id);
  }
});

test('family membership and current variants preserve baseline with explicit lifecycle updates', () => {
  for (const expected of baseline.familyDefinitions) {
    const actual = MODEL_FAMILIES.find((family) => family.id === expected.id);
    assert.ok(actual, expected.id);
    assert.equal(
      actual.defaultModelSlug,
      expected.id === 'hailuo'
        ? 'minimax-h3'
        : expected.id === 'ltx'
          ? 'ltx-2-5-pro'
          : expected.id === 'wan'
            ? 'wan-3-prime'
            : expected.defaultModelSlug,
    );
    const expectedRouteAliases = expected.id === 'kling'
      ? ['kling-3-turbo-pro', 'kling-3-turbo-standard', ...expected.routeAliases]
      : expected.id === 'hailuo'
      ? ['minimax-h3', 'minimax-h3-max', ...expected.routeAliases]
      : expected.id === 'ltx'
        ? ['ltx-2-5-pro', 'ltx-2-5-fast', ...expected.routeAliases]
        : expected.id === 'wan'
          ? ['wan-3-prime', 'wan-3', 'wan-2-6', 'wan-2-5']
          : expected.routeAliases;
    assert.deepEqual(actual.routeAliases, expectedRouteAliases);
    const seedanceLaunch = ['seedance-2-6', 'seedance-2-6-flash'].filter(id => getRuntimeModelById(id)?.publication.model.published);
    const expectedPublishedModelSlugs = expected.id === 'seedance'
      ? ['seedance-2-5', 'seedance-2-5-flash', ...(expected.examplesPage?.publishedModelSlugs ?? []), ...seedanceLaunch]
      : expected.id === 'kling'
        ? ['kling-v4-5-preview', 'kling-v4', 'kling-v4-flash', 'kling-3-turbo-pro', 'kling-3-turbo-standard', ...(expected.examplesPage?.publishedModelSlugs ?? [])]
      : expected.id === 'hailuo'
        ? ['minimax-h3', 'minimax-h3-max', ...(expected.examplesPage?.publishedModelSlugs ?? [])]
        : expected.id === 'veo'
          ? [...(expected.examplesPage?.publishedModelSlugs ?? []), 'gemini-omni-flash']
        : expected.id === 'ltx'
          ? ['ltx-2-5-pro', 'ltx-2-5-fast', ...(expected.examplesPage?.publishedModelSlugs ?? [])]
        : expected.id === 'wan'
            ? ['wan-3-prime', 'wan-3', 'wan-2-6', 'wan-2-5']
        : expected.examplesPage?.publishedModelSlugs ?? [];
    const baselineCurrentModelSlugs = expected.examplesPage?.currentModelSlugs?.length
      ? expected.examplesPage.currentModelSlugs
      : expected.examplesPage?.publishedModelSlugs ?? [];
    const expectedCurrentModelSlugs = expected.id === 'seedance'
      ? ['seedance-2-5', 'seedance-2-5-flash', ...baselineCurrentModelSlugs, ...seedanceLaunch]
      : expected.id === 'kling'
        ? ['kling-v4-5-preview', 'kling-v4', 'kling-v4-flash', 'kling-3-turbo-pro', 'kling-3-turbo-standard', ...baselineCurrentModelSlugs]
      : expected.id === 'hailuo'
        ? ['minimax-h3', 'minimax-h3-max']
        : expected.id === 'veo'
          ? [...baselineCurrentModelSlugs, 'gemini-omni-flash']
        : expected.id === 'ltx'
          ? ['ltx-2-5-pro', 'ltx-2-5-fast']
          : expected.id === 'wan'
            ? ['wan-3-prime', 'wan-3']
          : ['sora', 'pika'].includes(expected.id)
            ? []
        : baselineCurrentModelSlugs;
    assert.deepEqual(
      getModelFamilyExamplesPageConfig(expected.id)?.publishedModelSlugs,
      expectedPublishedModelSlugs,
    );
    assert.deepEqual(
      getModelFamilyExamplesPageConfig(expected.id)?.currentModelSlugs,
      expectedCurrentModelSlugs,
    );
  }
});
