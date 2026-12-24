import assert from 'node:assert/strict';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { getModelFamilyDefinition } from '../frontend/config/model-families.ts';
import published from '../frontend/config/gallery-public-links.json';
import { galleryWatchPath } from '../frontend/lib/examples/gallery-watch-path.ts';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding.ts';
import { getExampleFamilyCurrentModelSlugs, getExampleFamilyModelSlugs } from '../frontend/lib/model-families.ts';
import { buildSeoMetadata } from '../frontend/lib/seo/metadata.ts';

const root = process.cwd();
const pagePath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/page.tsx');
const modelPagePath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/[model]/page.tsx');
const utilsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-route-utils.ts');
const copyPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy.ts');
const enMessagesPath = join(root, 'frontend/messages/en.json');
const pageDataPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-data.ts');
const hrefsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-hrefs.ts');
const jsonLdPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-jsonld.ts');
const pageViewPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-page-view.tsx');
const mainVideoFeaturePath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-main-video-feature.tsx');
const engineFilterNavPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-engine-filter-nav.tsx');
const jsonLdScriptsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-jsonld-scripts.tsx');
const routeSectionsPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-route-sections.tsx');

const pageSource = readFileSync(pagePath, 'utf8');
const modelPageSource = readFileSync(modelPagePath, 'utf8');
const utilsSource = readFileSync(utilsPath, 'utf8');
const copySource = readFileSync(copyPath, 'utf8');
const enMessages = JSON.parse(readFileSync(enMessagesPath, 'utf8')) as {
  gallery?: { meta?: { title?: string; description?: string } };
};
const pageDataSource = readFileSync(pageDataPath, 'utf8');
const hrefsSource = readFileSync(hrefsPath, 'utf8');
const jsonLdSource = readFileSync(jsonLdPath, 'utf8');
const pageViewSource = readFileSync(pageViewPath, 'utf8');
const mainVideoFeatureSource = readFileSync(mainVideoFeaturePath, 'utf8');
const engineFilterNavSource = readFileSync(engineFilterNavPath, 'utf8');
const jsonLdScriptsSource = readFileSync(jsonLdScriptsPath, 'utf8');
const routeSectionsSource = readFileSync(routeSectionsPath, 'utf8');

test('examples route delegates URL, filter, and gallery helper logic', () => {
  assert.ok(existsSync(pagePath), 'examples route page should exist');
  assert.ok(existsSync(utilsPath), 'examples route helper module should exist');
  assert.ok(existsSync(copyPath), 'examples route copy helper module should exist');
  assert.ok(existsSync(pageDataPath), 'examples page data helper module should exist');
  assert.ok(existsSync(hrefsPath), 'examples href helper module should exist');
  assert.ok(existsSync(jsonLdPath), 'examples JSON-LD builder module should exist');
  assert.ok(existsSync(pageViewPath), 'examples page view component should exist');
  assert.ok(existsSync(mainVideoFeaturePath), 'examples main video feature should exist');
  assert.ok(existsSync(engineFilterNavPath), 'examples engine filter nav should exist');
  assert.ok(existsSync(jsonLdScriptsPath), 'examples JSON-LD scripts should exist');
  assert.ok(existsSync(routeSectionsPath), 'examples route sections should exist');

  assert.match(pageSource, /from '\.\/_components\/examples-page-view'/, 'route should import page view');
  assert.match(pageSource, /from '\.\/_lib\/examples-route-utils'/, 'route should import examples helpers');
  assert.match(pageSource, /from '\.\/_lib\/examples-page-copy'/, 'route should import examples copy helpers');
  assert.match(pageSource, /from '\.\/_lib\/examples-page-data'/, 'route should import examples data builders');
  assert.match(pageSource, /prepareCurrentExamplesGalleryData\(/, 'server gallery preparation should use its route-local data owner');
  assert.doesNotMatch(pageSource, /await prepareCurrentExamplesGalleryData\(/, 'exact price reads must not gate the poster gallery');
  assert.match(pageSource, /priceSlots=\{buildExamplesPriceSlots\(initialExamples, \{ currentPrices, locale: appLocale \}\)\}/);
  const currentGallerySource = readFileSync(join(dirname(pagePath), '_lib/current-examples-gallery-data.ts'), 'utf8');
  assert.match(currentGallerySource, /from '@\/server\/current-example-price'/);
  assert.match(currentGallerySource, /quoteCurrentExamplePrices\(input\.allVideos\)/);
  assert.doesNotMatch(currentGallerySource, /await quoteCurrentExamplePrices/);
  const priceSlotsSource = readFileSync(join(dirname(pagePath), '_components/examples-gallery-prices.tsx'), 'utf8');
  assert.match(priceSlotsSource, /<Suspense key=\{id\} fallback=\{null\}>/);
  assert.match(priceSlotsSource, /formatCurrentExamplePrice\(\(await currentPrices\)\.get\(id\), locale\)/);
  assert.doesNotMatch(priceSlotsSource, /ExamplesGalleryGrid|buildExamplesGalleryData|use client/);
  assert.doesNotMatch(pageDataSource, /import \{[^}]*quoteCurrentExamplePrices|\bgetDb\(|\bsql`/);
  assert.match(pageSource, /from '\.\/_lib\/examples-page-hrefs'/, 'route should import href builders');
  assert.match(pageSource, /from '\.\/_lib\/examples-page-jsonld'/, 'route should import JSON-LD builders');
  assert.match(pageSource, /export async function generateMetadata/, 'route should keep metadata orchestration');
  assert.match(pageSource, /export default async function ExamplesPage/, 'route should keep page orchestration');

  assert.doesNotMatch(pageSource, /listFalEngines\(\)/, 'route should not rebuild engine maps inline');
  assert.doesNotMatch(pageSource, /buildSlugMap\('/, 'route should not rebuild localized slug maps inline');
  assert.doesNotMatch(pageSource, /normalizeEngineId\(/, 'route should not own engine alias normalization');
  assert.doesNotMatch(pageSource, /orderExamplesHubFamilyIds/, 'route should not own family ordering maps');
  assert.doesNotMatch(pageSource, /function serializeJsonLd\(/, 'JSON-LD serialization belongs in helper module');
  assert.doesNotMatch(pageSource, /function getSort\(/, 'sort parsing belongs in helper module');
  assert.doesNotMatch(pageSource, /const rawNextStepLinks =/, 'model landing next-step copy belongs in copy helper module');
  assert.doesNotMatch(pageSource, /const galleryUiCopy =\s*locale ===/, 'localized gallery UI copy belongs in copy helper module');
  assert.doesNotMatch(pageSource, /ExamplesHeroVideo/, 'main video hero rendering belongs in ExamplesMainVideoFeature');
  assert.doesNotMatch(pageSource, /DeferredSourcePrompt/, 'main video prompt disclosure belongs in ExamplesMainVideoFeature');
  assert.doesNotMatch(pageSource, /mainVideoCopy\.openExample/, 'main video CTAs belong in ExamplesMainVideoFeature');
  assert.doesNotMatch(pageSource, /sticky top-16 z-\[35\]/, 'engine filter nav markup belongs in ExamplesEngineFilterNav');
  assert.doesNotMatch(pageSource, /dangerouslySetInnerHTML/, 'JSON-LD script rendering belongs in ExamplesJsonLdScripts');
  assert.doesNotMatch(pageSource, /halo-hero stack-gap-sm/, 'intro hero markup belongs in ExamplesIntroHero');
  assert.doesNotMatch(pageSource, /Aller plus loin/, 'next-step section markup belongs in ExamplesNextStepsSection');
  assert.doesNotMatch(pageSource, /<ExamplesGalleryGrid/, 'gallery section rendering belongs in ExamplesGallerySection');
  assert.doesNotMatch(pageSource, /usesCurrentAndSupportedBlocks \? currentModelPagesLabel : modelPagesLabel/, 'model link section copy belongs in ExamplesModelLinksSection');
  assert.doesNotMatch(pageSource, /rel="prev"/, 'pagination previous link markup belongs in ExamplesPaginationNav');
  assert.doesNotMatch(pageSource, /rel="next"/, 'pagination next link markup belongs in ExamplesPaginationNav');
  assert.doesNotMatch(pageSource, /<details key=\{item\.question\}/, 'FAQ disclosure markup belongs in ExamplesFaqSection');
  assert.doesNotMatch(pageSource, /const engineFilterMap =/, 'engine filter state belongs in examples page data helpers');
  assert.doesNotMatch(pageSource, /const filteredEntries =/, 'gallery entry projection belongs in examples page data helpers');
  assert.doesNotMatch(pageSource, /const buildPaginationHref =/, 'pagination href building belongs in examples href helpers');
  assert.doesNotMatch(pageSource, /const buildEngineFilterHref = \(engineId: string \| null\): string => \{/, 'filter href details belong in examples href helpers');
  assert.doesNotMatch(pageSource, /BreadcrumbList/, 'breadcrumb schema building belongs in examples JSON-LD helpers');
  assert.doesNotMatch(pageSource, /FAQPage/, 'FAQ schema building belongs in examples JSON-LD helpers');
  assert.doesNotMatch(pageSource, /ItemListOrderAscending/, 'item list schema building belongs in examples JSON-LD helpers');
  assert.doesNotMatch(pageSource, /pickFirstPlayableVideo\(clientVideos\)/, 'hero video selection belongs in examples page data helpers');
  assert.doesNotMatch(pageSource, /<ExamplesMainVideoFeature/, 'route view should render the main video feature');
  assert.doesNotMatch(pageSource, /<ExamplesGallerySection/, 'route view should render the gallery section');

  const lineCount = pageSource.split('\n').length;
  assert.ok(lineCount <= 400, `examples page should stay below 400 lines after route extraction, got ${lineCount}`);
});

test('examples hub metadata sends visitors to detail pages for current prices', () => {
  const title = 'AI Video Examples: Prompts, Models & Current Prices';
  const description =
    'Browse real AI video examples, then open a video to inspect its prompt, settings, duration and current model price before recreating it.';

  assert.equal(enMessages.gallery?.meta?.title, title);
  assert.equal(enMessages.gallery?.meta?.description, description);
  assert.match(pageSource, /titleBranding:\s*locale === 'en' \? 'none' : 'auto'/);

  const metadata = buildSeoMetadata({
    locale: 'en',
    title,
    description,
    englishPath: '/examples',
    titleBranding: 'none',
  });

  assert.equal(typeof metadata.title === 'object' ? metadata.title.absolute : metadata.title, title);
  assert.equal(metadata.description, description);
});

test('Kling examples landing owns motion-focused CTR metadata without a site-name suffix', () => {
  const title = 'Kling AI Video Examples: Prompts, Motion & Product Shots';
  const description =
    'Explore Kling video examples from current and earlier versions. Find the exact model, original prompt, settings and current price estimates.';
  const landing = getExampleModelLanding('en', 'kling');

  assert.ok(landing);
  assert.equal(landing.metaTitle, title);
  assert.equal(landing.metaDescription, description);
  assert.equal(landing.heroTitle, 'Kling video examples and prompts');
  assert.match(modelPageSource, /UNBRANDED_EXAMPLE_MODEL_TITLE_SLUGS[\s\S]*'kling'/);

  const metadata = buildSeoMetadata({
    locale: 'en',
    title: landing.metaTitle,
    description: landing.metaDescription,
    englishPath: '/examples/kling',
    titleBranding: 'none',
  });

  assert.equal(typeof metadata.title === 'object' ? metadata.title.absolute : metadata.title, title);
  assert.equal(metadata.description, description);
});

test('Seedance family opening stays stable while keeping 2.5 guidance and historical identities', () => {
  const title = 'Seedance AI Video Examples and Prompts | MaxVideoAI';
  const landing = getExampleModelLanding('en', 'seedance');
  const family = getModelFamilyDefinition('seedance');

  assert.ok(landing);
  assert.ok(family);
  assert.equal(landing.metaTitle, title);
  assert.match(landing.metaDescription, /^Explore Seedance video examples from current and earlier versions/);
  assert.equal(landing.heroTitle, 'Seedance video examples and prompts');
  assert.match(landing.intro, /Each Seedance video/);
  const newExamples = ['seedance-2-6', 'seedance-2-6-flash']
    .filter(id => getRuntimeModelById(id)?.publication.examples.published);
  assert.ok(landing.summary);
  assert.match(landing.summary, /Seedance 2\.5 supports 4–30 second videos up to 4K/);
  assert.match(landing.summary, /Earlier 1\.5 Pro videos remain labeled, although new 1\.5 generations are closed/);
  assert.doesNotMatch(landing.intro, /every example|all examples.*2\.5/i);
  assert.equal(family.defaultModelSlug, 'seedance-2-0');
  assert.deepEqual(family.routeAliases, ['seedance-1-5-pro', 'seedance-2-0', 'seedance-2-0-fast', 'dreamina-seedance-2-0-mini']);
  assert.deepEqual(getExampleFamilyModelSlugs('seedance'), [
    'seedance-2-5',
    'seedance-2-5-flash',
    'seedance-2-0',
    'seedance-2-0-fast',
    'dreamina-seedance-2-0-mini',
    'seedance-1-5-pro',
    ...newExamples,
  ]);
  assert.deepEqual(getExampleFamilyCurrentModelSlugs('seedance').slice(0, 3), [
    'seedance-2-5',
    'seedance-2-5-flash',
    'seedance-2-0',
  ]);

  const localizedLeadPatterns = {
    en: /Each Seedance video/,
    fr: /historiques de Seedance/,
    es: /anteriores de Seedance/,
  } as const;
  const localizedMetaTitles = {
    en: 'Seedance AI Video Examples and Prompts | MaxVideoAI',
    fr: 'Exemples vidéo Seedance et prompts | MaxVideoAI',
    es: 'Ejemplos de video de Seedance y prompts | MaxVideoAI',
  } as const;

  for (const locale of ['en', 'fr', 'es'] as const) {
    const localizedLanding = getExampleModelLanding(locale, 'seedance');
    assert.ok(localizedLanding);
    assert.equal(localizedLanding.metaTitle, localizedMetaTitles[locale]);
    assert.match(localizedLanding.metaDescription, /Seedance/);
    assert.match(localizedLanding.heroTitle, /Seedance/);
    assert.match(localizedLanding.intro, localizedLeadPatterns[locale]);
    assert.ok(localizedLanding.summary);
    assert.match(localizedLanding.summary, newExamples.length ? /^Seedance 2\.6/ : /^Seedance 2\.5/);
    assert.match(localizedLanding.summary, /Seedance 2\.5/);
    assert.equal(localizedLanding.summary.includes('2.6 Flash'), newExamples.includes('seedance-2-6-flash'));
    assert.match(localizedLanding.heroSubtitle, /earlier|histor|anteriores/i);
    assert.match(
      [localizedLanding.intro, localizedLanding.summary, ...localizedLanding.sections.map(section => section.body)].join(' '),
      /1080p/i,
    );

    const localizedMetadata = buildSeoMetadata({
      locale,
      title: localizedLanding.metaTitle,
      description: localizedLanding.metaDescription,
      englishPath: '/examples/seedance',
    });
    const renderedTitle =
      typeof localizedMetadata.title === 'object' ? localizedMetadata.title.absolute : localizedMetadata.title;

    assert.equal(renderedTitle, localizedMetaTitles[locale]);
    assert.doesNotMatch(renderedTitle ?? '', /\|…/);
  }

  const metadata = buildSeoMetadata({
    locale: 'en',
    title: landing.metaTitle,
    description: landing.metaDescription,
    englishPath: '/examples/seedance',
  });

  assert.equal(metadata.description, landing.metaDescription);
  assert.equal(metadata.alternates?.canonical, 'https://maxvideoai.com/examples/seedance');
  assert.deepEqual(metadata.alternates?.languages, {
    en: 'https://maxvideoai.com/examples/seedance',
    fr: 'https://maxvideoai.com/fr/galerie/seedance',
    es: 'https://maxvideoai.com/es/galeria/seedance',
    'x-default': 'https://maxvideoai.com/examples/seedance',
  });
});

test('examples helper module exposes the route contract', () => {
  for (const exportName of [
    'ENGINE_META',
    'SITE',
    'GALLERY_SLUG_MAP',
    'DEFAULT_SORT',
    'EXAMPLES_PAGE_SIZE',
    'HUB_INITIAL_DESKTOP_GALLERY_BATCH',
    'FAMILY_INITIAL_DESKTOP_GALLERY_BATCH',
    'INITIAL_MOBILE_GALLERY_BATCH',
    'ALLOWED_QUERY_KEYS',
    'PREFERRED_ENGINE_ORDER',
    'ENGINE_MODEL_LINKS_BY_GROUP',
    'CURRENT_ENGINE_MODEL_LINKS_BY_GROUP',
    'ENGINE_MODEL_LINKS',
  ]) {
    assert.match(utilsSource, new RegExp(`export const ${exportName}`), `${exportName} should be exported`);
  }

  for (const exportName of [
    'resolveEngineLinkId',
    'getEngineAccentOutlineStyle',
    'getPlaceholderPoster',
    'buildModelHref',
    'buildCompareHref',
    'buildPricingHref',
    'formatModelSlugLabel',
    'isTrackingParam',
    'appendTrackingParams',
    'toAbsoluteUrl',
    'serializeJsonLd',
    'resolveCanonicalEngineParam',
    'resolveEngineLabel',
    'getSort',
    'formatPromptExcerpt',
    'compactLeadCopy',
    'buildMainVideoHeroLine',
    'buildLocalizedExampleLabel',
    'getAspectRatioStyle',
    'isPortraitAspectRatio',
    'getVideoMimeType',
    'resolveFilterDescriptor',
  ]) {
    assert.match(utilsSource, new RegExp(`export function ${exportName}`), `${exportName} should be exported`);
  }

  assert.match(utilsSource, /export const normalizeFilterId/, 'normalizeFilterId should be exported');
  assert.match(utilsSource, /export type EngineFilterOption/, 'EngineFilterOption should be exported');
});

test('examples page data helper owns filter, model link, and gallery projections', () => {
  for (const exportName of [
    'buildExamplesEngineFilterState',
    'buildExamplesModelLinks',
    'buildExamplesGalleryData',
    'buildExamplesGalleryPresentation',
    'buildExamplesMainVideoFeatureData',
  ]) {
    assert.match(pageDataSource, new RegExp(`export function ${exportName}\\(`), `${exportName} should be exported`);
  }

  assert.match(pageDataSource, /const engineFilterMap =/, 'page data helper should own engine filter state');
  assert.match(pageDataSource, /PREFERRED_ENGINE_ORDER/, 'page data helper should own preferred family ordering');
  assert.match(pageDataSource, /buildExamplePosterProjection/, 'page data helper should use the shared poster projection');
  assert.match(pageDataSource, /formatPromptExcerpt/, 'page data helper should own client prompt display shaping');
  assert.match(pageDataSource, /const initialExamples = clientVideos/, 'the full logical page must be rendered, including its opening');
  assert.match(pageDataSource, /buildMainVideoHeroLine/, 'page data helper should own main video hero copy shaping');
  assert.match(
    pageDataSource,
    /const poster =\s*mainVideo\?\.card\.rawPosterUrl \?\? mainVideo\?\.card\.heroPosterUrl/s,
    'main video poster should stay raw before next/image renders it'
  );
  assert.match(pageDataSource, /export type ExamplesModelLink/, 'page data helper should export model link shape');
});

test('examples href and JSON-LD helpers expose route contracts', () => {
  for (const exportName of [
    'buildExamplesEngineFilterHref',
    'buildExamplesPaginationHref',
    'buildExamplesQueryParams',
    'buildExamplesNormalizedRedirectTarget',
  ]) {
    assert.match(hrefsSource, new RegExp(`export function ${exportName}\\(`), `${exportName} should be exported`);
  }

  assert.match(jsonLdSource, /export function buildExamplesJsonLd\(/, 'JSON-LD builder should be exported');
  assert.match(jsonLdSource, /BreadcrumbList/, 'JSON-LD builder should own breadcrumb schema');
  assert.match(jsonLdSource, /FAQPage/, 'JSON-LD builder should own FAQ schema');
  assert.match(jsonLdSource, /ItemListOrderAscending/, 'JSON-LD builder should own item list ordering');
  assert.match(jsonLdSource, /numberOfItems/, 'JSON-LD builder should preserve item list counts');
});

test('examples page copy helper exposes localized route copy builders', () => {
  for (const exportName of [
    'getExamplesBrowseByModelLabel',
    'getExamplesGalleryUiCopy',
    'getExamplesLongDescription',
    'getKlingExamplesSectionTitles',
    'getExamplesModelPageLabels',
    'buildExamplesNextStepLinks',
    'getExamplesMainVideoCopy',
  ]) {
    assert.match(copySource, new RegExp(`export function ${exportName}`), `${exportName} should be exported`);
  }
});

test('examples main video feature owns the hero media card', () => {
  assert.match(mainVideoFeatureSource, /export function ExamplesMainVideoFeature/, 'main video feature should be exported');
  assert.match(mainVideoFeatureSource, /ExamplesHeroVideo/, 'main video feature should own hero video rendering');
  assert.match(mainVideoFeatureSource, /DeferredSourcePrompt/, 'main video feature should own prompt disclosure');
});

test('examples route components own nav and JSON-LD rendering', () => {
  assert.match(pageViewSource, /export function ExamplesPageView/, 'page view should be exported');
  assert.match(pageViewSource, /ExamplesEngineFilterNav/, 'page view should compose engine filter nav');
  assert.doesNotMatch(pageViewSource, /<ExamplesMainVideoFeature/, 'opening cards own the critical poster without a competing hero');
  assert.match(pageViewSource, /ExamplesGallerySection/, 'page view should compose the gallery section');
  const gallerySectionIndex = pageViewSource.indexOf('<ExamplesGallerySection');
  const nextStepsIndex = pageViewSource.indexOf('<ExamplesNextStepsSection');
  assert.ok(gallerySectionIndex >= 0);
  assert.ok(nextStepsIndex > gallerySectionIndex);
  assert.match(
    pageViewSource,
    /<ExamplesIntroHero[\s\S]*?heroTitle=\{heroTitle\}/,
  );
  assert.match(pageViewSource, /detailsCtaLabel=\{galleryUiCopy\.detailsCta\}/);
  assert.match(pageViewSource, /ExamplesJsonLdScripts/, 'page view should compose JSON-LD scripts');
  assert.match(pageViewSource, /<ExamplesFamilyIntro body=\{heroBody\}/, 'family context should be visible after the gallery');
  assert.doesNotMatch(pageViewSource, /Family notes/, 'family context should no longer be hidden in a disclosure');
  assert.match(engineFilterNavSource, /export function ExamplesEngineFilterNav/, 'engine filter nav should be exported');
  assert.match(engineFilterNavSource, /sticky top-16 z-\[35\]/, 'engine filter nav should own sticky filter markup');
  assert.match(engineFilterNavSource, /getEngineAccentOutlineStyle/, 'engine filter nav should own active brand outline styling');
  assert.match(engineFilterNavSource, /ExamplesModelRail/, 'the server-rendered family links use the scroll control island');
  const modelRailSource = readFileSync(join(dirname(engineFilterNavPath), 'examples-model-rail.client.tsx'), 'utf8');
  assert.match(modelRailSource, /overflow-x-auto overscroll-x-contain/, 'the expanded family rail should scroll instead of squeezing labels');
  assert.match(engineFilterNavSource, /flex w-max min-w-full/, 'family filters should keep their natural label width');
  assert.match(pageSource, /compactLeadCopy\(heroBody, modelLanding \? 220 : 152\)/, 'family landing heroes should stay concise above the fold');
  assert.match(jsonLdScriptsSource, /export function ExamplesJsonLdScripts/, 'JSON-LD scripts component should be exported');
  assert.match(jsonLdScriptsSource, /dangerouslySetInnerHTML/, 'JSON-LD scripts component should own JSON-LD script rendering');
  assert.match(jsonLdScriptsSource, /serializeJsonLd/, 'JSON-LD scripts component should serialize via route helper');
  assert.match(routeSectionsSource, /export function ExamplesIntroHero/, 'intro hero section should be exported');
  assert.match(routeSectionsSource, /export function ExamplesNextStepsSection/, 'next steps section should be exported');
  assert.match(routeSectionsSource, /export function ExamplesModelLinksSection/, 'model links section should be exported');
  assert.match(routeSectionsSource, /resolveExamplesPricingCallout/, 'model landing links should own compact pricing callouts');
  assert.match(routeSectionsSource, /ltx-2-5-fast-pricing/, 'LTX examples pricing should target the current generation');
  assert.match(routeSectionsSource, /kling-o3-pro-pricing/, 'Kling examples pricing should retain its existing pricing anchor');
  assert.match(routeSectionsSource, /export function ExamplesModelLandingCardsSection/, 'model landing cards section should be exported');
  assert.match(routeSectionsSource, /export function ExamplesGallerySection/, 'gallery section should be exported');
  assert.match(routeSectionsSource, /export function ExamplesPaginationNav/, 'pagination nav should be exported');
  assert.match(routeSectionsSource, /export function ExamplesSummarySection/, 'summary section should be exported');
  assert.match(routeSectionsSource, /export function ExamplesFaqSection/, 'FAQ section should be exported');
  assert.match(routeSectionsSource, /Aller plus loin/, 'next steps section should own localized heading fallback');
  assert.match(routeSectionsSource, /<ExamplesGalleryGrid/, 'gallery section should own gallery grid rendering');
  assert.match(routeSectionsSource, /detailsCtaLabel=\{detailsCtaLabel\}/);
  assert.match(routeSectionsSource, /rel="prev"/, 'pagination nav should own previous link markup');
  assert.match(routeSectionsSource, /rel="next"/, 'pagination nav should own next link markup');
  assert.match(routeSectionsSource, /<details key=\{item\.question\}/, 'FAQ section should own FAQ disclosure markup');
});

test('public_routes_keep_seo_and_media_owners', () => {
  assert.match(pageSource, /buildSeoMetadata/);
  assert.match(pageSource, /canonicalOverride: metadataUrls.canonical/);
  assert.match(pageSource, /buildExamplesJsonLd/);
  assert.match(pageSource, /listExampleFamilyPage/);
  assert.match(pageSource, /listExamplesPage/);
  assert.match(pageViewSource, /ExamplesJsonLdScripts/);
  const galleryPaths = readFileSync(join(root, 'frontend/lib/examples/gallery-watch-path.ts'), 'utf8');
  assert.match(galleryPaths, /return buildVideoWatchPath\(id,/);
  const watchEntries = Object.entries(published.watchSlugs);
  assert.ok(watchEntries.length > 0);
  for (const [id, slug] of watchEntries) {
    assert.equal(galleryWatchPath(id), `/video/${encodeURIComponent(slug)}`);
  }
  assert.match(jsonLdSource, /const detailPath = galleryWatchPath\(video\.id\)/);
  assert.match(pageDataSource, /href: video\.previewReviewHref \?\? galleryWatchPath\(video\.id\)/);
  const examplesApi = readFileSync(join(root, 'frontend/app/api/examples/route.ts'), 'utf8');
  assert.match(examplesApi, /href: video\.previewReviewHref \?\? galleryWatchPath\(video\.id\)/);
  for (const source of [pageSource, modelPageSource, pageViewSource, jsonLdSource]) {
    assert.doesNotMatch(source, /playlists\/destinations|curation-service|saveCuration|loadPlaylistDestinations/);
  }
  const watch = readFileSync(join(root, 'frontend/app/(public-watch)/video/[id]/page.tsx'), 'utf8');
  assert.match(watch, /getVideoWatchPageDataById/);
  const card = readFileSync(join(root, 'frontend/components/examples/ExampleGalleryCard.tsx'), 'utf8');
  assert.match(card, /useExampleCardPlayback/);
});

test('version prompt links follow the complete gallery and pagination', () => {
  const pagination = pageViewSource.indexOf('<ExamplesPaginationNav');
  const editorial = pageViewSource.indexOf('<div className={styles.editorial}>');
  const prompts = pageViewSource.indexOf('<ExamplesPromptStarters');
  assert.ok(pagination > pageViewSource.indexOf('<ExamplesGallerySection'));
  assert.ok(editorial > pagination);
  assert.ok(prompts > editorial, 'version links belong with the guidance below all videos');
  assert.doesNotMatch(pageViewSource, /openingDetails=/, 'no duplicated prompt block may interrupt browsing');
});

test('family metadata delegates preview selection while keeping route SEO ownership', () => {
  assert.match(modelPageSource, /await selectFamilyMetadataVideo\(canonical,/);
  assert.doesNotMatch(modelPageSource, /listExampleFamilyPage|EXAMPLES_HERO_SELECTION_LIMIT|pickFirstPlayableVideo/);
  assert.match(modelPageSource, /toAbsoluteUrl\(heroVideo\?\.thumbUrl\)/);
  assert.match(modelPageSource, /buildSeoMetadata\(/);
  const metadataSelector = readFileSync(join(dirname(modelPagePath), '_lib/family-metadata-video.ts'), 'utf8');
  assert.match(metadataSelector, /from '@\/server\/videos'/);
  assert.doesNotMatch(metadataSelector, /\bgetDb\(|\bsql`|\.catch\(|\bcache\(/);
});
