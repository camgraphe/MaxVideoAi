import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { buildModelExamplesHref } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-decision-data.ts';
import {
  extractMaxResolution,
  getCatalogBySlug,
  loadEngineKeySpecs,
} from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-utils.ts';

const root = process.cwd();
const pagePath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/ModelsCatalogPage.tsx');
const cardsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-cards.ts');
const utilsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-utils.ts');
const copyPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-copy.ts');
const valueCopyPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-value-copy.ts');
const sectionsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-sections.ts');
const decisionDataPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-decision-data.ts');
const jsonLdLibPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-jsonld.ts');
const heroPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogHero.tsx');
const gallerySectionPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogGallerySection.tsx');
const jsonLdScriptsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogJsonLdScripts.tsx');
const topPicksPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogTopPicksPanel.tsx');
const useCaseStripPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogUseCaseStrip.tsx');
const recommendedPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogRecommendedSection.tsx');
const popularComparisonsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogPopularComparisons.tsx');
const pricingLimitsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogPricingLimitsSection.tsx');
const decisionFaqPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/models/_components/ModelsCatalogDecisionFaq.tsx');

const pageSource = readFileSync(pagePath, 'utf8');
const cardsSource = readFileSync(cardsPath, 'utf8');
const utilsSource = readFileSync(utilsPath, 'utf8');
const copySource = readFileSync(copyPath, 'utf8');
const valueCopySource = readFileSync(valueCopyPath, 'utf8');
const sectionsSource = readFileSync(sectionsPath, 'utf8');
const decisionDataSource = readFileSync(decisionDataPath, 'utf8');
const jsonLdLibSource = readFileSync(jsonLdLibPath, 'utf8');
const heroSource = readFileSync(heroPath, 'utf8');
const gallerySectionSource = readFileSync(gallerySectionPath, 'utf8');
const jsonLdScriptsSource = readFileSync(jsonLdScriptsPath, 'utf8');
const topPicksSource = readFileSync(topPicksPath, 'utf8');
const useCaseStripSource = readFileSync(useCaseStripPath, 'utf8');
const recommendedSource = readFileSync(recommendedPath, 'utf8');
const popularComparisonsSource = readFileSync(popularComparisonsPath, 'utf8');
const pricingLimitsSource = readFileSync(pricingLimitsPath, 'utf8');
const decisionFaqSource = readFileSync(decisionFaqPath, 'utf8');

test('models catalog route delegates catalog helper logic', () => {
  assert.ok(existsSync(pagePath), 'models catalog route component should exist');
  assert.ok(existsSync(cardsPath), 'models catalog card data module should exist');
  assert.ok(existsSync(utilsPath), 'models catalog helper module should exist');
  assert.ok(existsSync(copyPath), 'models catalog localized copy module should exist');
  assert.ok(existsSync(valueCopyPath), 'models catalog value copy module should exist');
  assert.ok(existsSync(sectionsPath), 'models catalog section data module should exist');
  assert.ok(existsSync(decisionDataPath), 'models catalog decision data should live in a route-local helper');
  assert.ok(existsSync(jsonLdLibPath), 'models catalog JSON-LD builders should live in a route-local helper');
  assert.ok(existsSync(heroPath), 'models catalog hero should live in a route-local component');
  assert.ok(existsSync(gallerySectionPath), 'models catalog gallery section should live in a route-local component');
  assert.ok(existsSync(jsonLdScriptsPath), 'models catalog JSON-LD scripts should live in a route-local component');
  assert.ok(existsSync(topPicksPath), 'models catalog top picks panel should live in a route-local component');
  assert.ok(existsSync(useCaseStripPath), 'models catalog use-case strip should live in a route-local component');
  assert.ok(existsSync(recommendedPath), 'models catalog recommended section should live in a route-local component');
  assert.ok(existsSync(popularComparisonsPath), 'models catalog popular comparisons should live in a route-local component');
  assert.ok(existsSync(pricingLimitsPath), 'models catalog pricing and limits section should live in a route-local component');
  assert.ok(existsSync(decisionFaqPath), 'models catalog decision FAQ should live in a route-local component');

  assert.match(pageSource, /from '\.\/_lib\/models-catalog-utils'/, 'route should import catalog helpers');
  assert.match(pageSource, /from '\.\/_lib\/models-catalog-cards'/, 'route should import catalog card builder');
  assert.match(pageSource, /from '\.\/_lib\/models-catalog-sections'/, 'route should import section builders');
  assert.match(pageSource, /from '\.\/_lib\/models-catalog-decision-data'/);
  assert.match(pageSource, /from '\.\/_lib\/models-catalog-jsonld'/);
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogHero'/, 'route should import the hero component');
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogGallerySection'/, 'route should import the gallery section component');
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogJsonLdScripts'/, 'route should import the JSON-LD script component');
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogUseCaseStrip'/);
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogRecommendedSection'/);
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogPopularComparisons'/);
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogPricingLimitsSection'/);
  assert.match(pageSource, /from '\.\/_components\/ModelsCatalogDecisionFaq'/);
  assert.match(heroSource, /from '\.\/ModelsCatalogTopPicksPanel'/);
  assert.match(pageSource, /export async function generateModelsMetadata/, 'route should keep metadata orchestration');
  assert.match(pageSource, /export default async function ModelsCatalogPage/, 'route should keep page orchestration');

  assert.doesNotMatch(pageSource, /from 'node:path'/, 'route should not own benchmark file path resolution');
  assert.doesNotMatch(pageSource, /promises as fs/, 'route should not read benchmark files directly');
  assert.doesNotMatch(pageSource, /listFalEngines/, 'route should not own raw engine catalog iteration');
  assert.doesNotMatch(pageSource, /computeMarketingPriceRange/, 'route should not own card pricing projections');
  assert.doesNotMatch(pageSource, /getEngineLocalized/, 'route should not own per-card model localization');
  assert.doesNotMatch(pageSource, /getEnginePictogram/, 'route should not own card pictogram derivation');
  assert.doesNotMatch(pageSource, /loadEngineScores/, 'route should not own model score loading');
  assert.doesNotMatch(pageSource, /buildSlugMap\('models'\)/, 'route should not rebuild localized slug maps inline');
  assert.doesNotMatch(pageSource, /applyDisplayedPriceMarginCents/, 'route should not own pricing display math');
  assert.doesNotMatch(pageSource, /const MODELS_SCOPE_DEFAULTS =/, 'localized scope defaults belong in the helper module');
  assert.doesNotMatch(pageSource, /const USE_CASE_MAP =/, 'model value sentence maps belong in the helper module');
  assert.doesNotMatch(pageSource, /Texte→image/, 'localized outcome tiles belong in the section data module');
  assert.doesNotMatch(pageSource, /const fallbackFaqItemsByScope =/, 'fallback FAQ data belongs in the section data module');
  assert.doesNotMatch(pageSource, /const fallbackReliabilityItemsByScope =/, 'fallback reliability data belongs in the section data module');
  assert.doesNotMatch(pageSource, /lg:min-h-\[430px\]/, 'hero layout belongs in ModelsCatalogHero.tsx');
  assert.doesNotMatch(pageSource, /id="models-grid"/, 'gallery section markup belongs in ModelsCatalogGallerySection.tsx');
  assert.doesNotMatch(pageSource, /models-breadcrumb-jsonld/, 'JSON-LD script tags belong in ModelsCatalogJsonLdScripts.tsx');
  assert.doesNotMatch(pageSource, /'@type': 'BreadcrumbList'/, 'breadcrumb schema belongs in models-catalog-jsonld');
  assert.doesNotMatch(pageSource, /'@type': 'FAQPage'/, 'FAQ schema belongs in models-catalog-jsonld');
  assert.doesNotMatch(pageSource, /'@type': 'ItemList'/, 'item list schema belongs in models-catalog-jsonld');

  const lineCount = pageSource.split('\n').length;
  assert.ok(lineCount <= 500, `ModelsCatalogPage should stay below 500 lines after card data extraction, got ${lineCount}`);

  const utilsLineCount = utilsSource.split('\n').length;
  assert.ok(utilsLineCount <= 500, `models-catalog-utils should stay below 500 lines after copy split, got ${utilsLineCount}`);
});

test('models catalog decision hub sections stay route-local and focused', () => {
  assert.match(decisionDataSource, /export function buildModelsCatalogDecisionData/);
  assert.match(topPicksSource, /export function ModelsCatalogTopPicksPanel/);
  assert.match(useCaseStripSource, /export function ModelsCatalogUseCaseStrip/);
  assert.match(recommendedSource, /export function ModelsCatalogRecommendedSection/);
  assert.match(recommendedSource, /BenchmarkMethodologyLink/);
  assert.match(pageSource, /locale=\{activeLocale\}/);
  assert.match(popularComparisonsSource, /export function ModelsCatalogPopularComparisons/);
  assert.match(pricingLimitsSource, /export function ModelsCatalogPricingLimitsSection/);
  assert.match(decisionFaqSource, /export function ModelsCatalogDecisionFaq/);

  assert.match(decisionDataSource, /ltx-2-3-fast/, 'LTX 2.3 Fast should be promoted in decision data');
  assert.match(decisionDataSource, /seedance-2-0-vs-seedance-2-0-fast/, 'popular Seedance comparison should be linked');
  assert.match(decisionDataSource, /pricingLimits/, 'pricing and limits copy should be derived outside the page');
  assert.doesNotMatch(pageSource, /Recommended AI video models/, 'section copy should not bloat the route orchestrator');

  assert.ok(topPicksSource.split('\n').length <= 180, 'top picks panel should stay focused');
  assert.ok(useCaseStripSource.split('\n').length <= 200, 'use-case strip should stay focused');
  assert.ok(recommendedSource.split('\n').length <= 220, 'recommended section should stay focused');
  assert.ok(popularComparisonsSource.split('\n').length <= 180, 'popular comparisons should stay focused');
  assert.ok(pricingLimitsSource.split('\n').length <= 180, 'pricing limits section should stay focused');
  assert.ok(decisionFaqSource.split('\n').length <= 180, 'decision FAQ should stay focused');
});

test('Seedance 2.5 model cards link to the shared Seedance examples family', () => {
  assert.deepEqual(buildModelExamplesHref('seedance-2-5'), {
    pathname: '/examples/[model]',
    params: { model: 'seedance' },
  });
});

test('Seedance 2.5 model cards project the current 4K capability over older editorial ceilings', async () => {
  const keySpecs = await loadEngineKeySpecs();
  const catalogEntry = getCatalogBySlug().get('seedance-2-5');
  const authoredResolution = keySpecs.get('seedance-2-5')?.maxResolution;
  const maxResolution = extractMaxResolution(
    authoredResolution as string | undefined,
    catalogEntry?.engine.resolutions,
  );

  assert.deepEqual(maxResolution, { label: '4K', value: 2160 });
});

test('models catalog JSON-LD helper owns schema payload construction', () => {
  assert.match(jsonLdLibSource, /export function buildModelsCatalogBreadcrumbJsonLd/);
  assert.match(jsonLdLibSource, /export function buildModelsCatalogItemListJsonLd/);
  assert.match(jsonLdLibSource, /export function buildModelsCatalogFaqJsonLd/);
  assert.match(jsonLdLibSource, /'@type': 'BreadcrumbList'/);
  assert.match(jsonLdLibSource, /'@type': 'ItemList'/);
  assert.match(jsonLdLibSource, /'@type': 'FAQPage'/);
});

test('models catalog helper module exposes the route contract', () => {
  assert.match(cardsSource, /export async function buildModelsCatalogCards/, 'card module should export catalog card builder');
  assert.match(cardsSource, /MODELS_CATALOG_PRIORITY_ORDER/, 'card module should own featured model ordering');
  assert.match(cardsSource, /listFalEngines/, 'card module should own raw engine catalog iteration');
  assert.match(cardsSource, /computeMarketingPriceRange/, 'card module should own card pricing projections');
  assert.match(cardsSource, /getEngineLocalized/, 'card module should own per-card localization');
  assert.match(cardsSource, /getEnginePictogram/, 'card module should own pictogram derivation');

  assert.match(utilsSource, /from '\.\/models-catalog-copy'/, 'utils should re-export localized page copy');
  assert.match(utilsSource, /from '\.\/models-catalog-value-copy'/, 'utils should re-export value sentence copy');

  for (const exportName of [
    'MODELS_HERO_IMAGE_URL',
    'MODELS_SCOPE_NAV_LABELS',
    'MODELS_SLUG_MAP',
    'DEFAULT_ENGINE_TYPE_LABELS',
  ]) {
    assert.match(copySource, new RegExp(`export const ${exportName}`), `${exportName} should be exported from copy module`);
  }

  for (const exportName of [
    'DEFAULT_VALUE_SENTENCE_BY_LOCALE',
    'MODEL_CARD_DESCRIPTION_OVERRIDES',
    'USE_CASE_MAP',
  ]) {
    assert.match(valueCopySource, new RegExp(`export const ${exportName}`), `${exportName} should be exported from value copy module`);
  }

  for (const exportName of [
    'DEFAULT_SCORE_LABEL_MAP',
    'SCORE_LABEL_KEYS',
  ]) {
    assert.match(utilsSource, new RegExp(`export const ${exportName}`), `${exportName} should be exported`);
  }

  for (const exportName of [
    'getModelsScopeEnglishPath',
    'getModelsScopePath',
    'getScopeDefaults',
  ]) {
    assert.match(copySource, new RegExp(`export function ${exportName}`), `${exportName} should be exported from copy module`);
  }

  assert.match(utilsSource, /export \{ resolvePublishedOverall as computeOverall \} from '@\/lib\/benchmark-overall'/);
  for (const exportName of [
    'loadEngineKeySpecs',
    'loadEngineScores',
    'getCatalogBySlug',
    'resolveSupported',
    'extractMaxResolution',
    'extractMaxDuration',
    'getMinPricePerSecond',
    'deriveStrengths',
    'buildValueSentence',
    'getEngineTypeKey',
    'getEngineDisplayName',
    'splitModelsHeroTitle',
    'splitHeroAccentTitle',
  ]) {
    assert.match(utilsSource, new RegExp(`export (async )?function ${exportName}`), `${exportName} should be exported`);
  }

  assert.match(utilsSource, /export type \{ ModelsPageScope, ScopePageDefaults \} from '\.\/models-catalog-copy';/, 'utils should re-export copy types');
  assert.match(copySource, /export type ModelsPageScope/, 'ModelsPageScope should be owned by copy module');
  assert.match(utilsSource, /export type EngineScore/, 'EngineScore should be exported');
  assert.match(copySource, /export type ScopePageDefaults/, 'ScopePageDefaults should be owned by copy module');
  assert.match(copySource, /const MODELS_SCOPE_DEFAULTS/, 'copy module should own localized scope defaults');
  assert.match(valueCopySource, /export const USE_CASE_MAP/, 'value copy module should own model use-case copy');

  for (const exportName of [
    'buildModelsOutcomeTiles',
    'buildModelsFaqItems',
    'buildModelsReliabilityItems',
  ]) {
    assert.match(sectionsSource, new RegExp(`export function ${exportName}`), `${exportName} should be exported`);
  }
  assert.match(sectionsSource, /export type ModelsOutcomeTile/, 'ModelsOutcomeTile should be exported');
  assert.match(sectionsSource, /Texte→image/, 'section module should own localized outcome fallback data');
  assert.match(sectionsSource, /FALLBACK_FAQ_ITEMS_BY_SCOPE/, 'section module should own fallback FAQ data');
  assert.match(heroSource, /export function ModelsCatalogHero/, 'hero component should be exported');
  assert.match(heroSource, /catalog-editorial-hero/, 'catalog hero should own its editorial layout');
  assert.doesNotMatch(heroSource, /MODELS_HERO_IMAGE_URL|priority/, 'decorative image must not compete with catalog content');
  assert.match(heroSource, /lg:min-h-\[430px\]/, 'hero component should own hero layout');
  assert.match(gallerySectionSource, /export function ModelsCatalogGallerySection/, 'gallery section should be exported');
  assert.match(gallerySectionSource, /id="models-grid"/, 'gallery section should own gallery markup');
  assert.match(gallerySectionSource, /ModelsGallery/, 'gallery section should compose ModelsGallery');
  assert.match(jsonLdScriptsSource, /export function ModelsCatalogJsonLdScripts/, 'JSON-LD script component should be exported');
  assert.match(jsonLdScriptsSource, /models-breadcrumb-jsonld/, 'JSON-LD script component should own breadcrumb schema script');
});


test('catalogue initial hero metadata is narrow and exact-price sections share one server boundary', () => {
  assert.match(cardsSource, /export async function prepareModelsCatalogCards/);
  assert.match(cardsSource, /heroCards: ModelsCatalogHeroCard\[\]/);
  assert.match(decisionDataSource, /Pick<ModelGalleryCard, 'id' \| 'label' \| 'overallScore' \| 'scoreReview' \| 'launchReview' \| 'href'>/);
  assert.match(pageSource, /await prepareModelsCatalogCards/);
  assert.match(pageSource, /buildModelsCatalogHeroData/);
  assert.match(pageSource, /<Suspense fallback=\{<div className="min-h-screen" aria-hidden="true" \/>\}>/);
  assert.match(pageSource, /<ModelsCatalogSections \/>/);
  assert.match(pageSource, /<ModelsCatalogAnchorRestore \/>/);
  assert.doesNotMatch(pageSource, /await buildModelsCatalogCards/);
});
