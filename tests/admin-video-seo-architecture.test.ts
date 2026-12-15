import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const pagePath = join(root, 'frontend/app/(core)/admin/video-seo/page.tsx');
const tablePath = join(root, 'frontend/app/(core)/admin/video-seo/_components/VideoSeoInventoryTable.tsx');
const candidateFormPath = join(root, 'frontend/app/(core)/admin/video-seo/_components/VideoSeoCandidateForm.client.tsx');
const editorPath = join(root, 'frontend/app/(core)/admin/video-seo/_components/VideoSeoEditorialEditor.client.tsx');
const removalButtonPath = join(root, 'frontend/app/(core)/admin/video-seo/_components/VideoSeoRolloutRemovalButton.client.tsx');
const thumbnailEditorPath = join(root, 'frontend/components/admin/VideoThumbnailEditor.client.tsx');
const helpersPath = join(root, 'frontend/app/(core)/admin/video-seo/_lib/video-seo-admin-helpers.ts');
const apiCreatePath = join(root, 'frontend/app/api/admin/video-seo/route.ts');
const apiEditPath = join(root, 'frontend/app/api/admin/video-seo/[videoId]/route.ts');
const serverEditorialPath = join(root, 'frontend/server/video-seo-editorial.ts');
const migrationPath = join(root, 'neon/migrations/23_video_seo_pages.sql');
const rolloutExclusionMigrationPath = join(root, 'neon/migrations/40_video_seo_rollout_exclusions.sql');

const pageSource = readFileSync(pagePath, 'utf8');
const tableSource = readFileSync(tablePath, 'utf8');
const checksSource = readFileSync(join(root, 'frontend/app/(core)/admin/video-seo/_components/VideoSeoChecks.tsx'), 'utf8');
const candidateFormSource = existsSync(candidateFormPath) ? readFileSync(candidateFormPath, 'utf8') : '';
const editorSource = existsSync(editorPath) ? readFileSync(editorPath, 'utf8') : '';
const removalButtonSource = existsSync(removalButtonPath) ? readFileSync(removalButtonPath, 'utf8') : '';
const thumbnailEditorSource = existsSync(thumbnailEditorPath) ? readFileSync(thumbnailEditorPath, 'utf8') : '';
const helpersSource = readFileSync(helpersPath, 'utf8');
const apiCreateSource = existsSync(apiCreatePath) ? readFileSync(apiCreatePath, 'utf8') : '';
const apiEditSource = existsSync(apiEditPath) ? readFileSync(apiEditPath, 'utf8') : '';
const serverEditorialSource = existsSync(serverEditorialPath) ? readFileSync(serverEditorialPath, 'utf8') : '';
const migrationSource = existsSync(migrationPath) ? readFileSync(migrationPath, 'utf8') : '';
const rolloutExclusionMigrationSource = existsSync(rolloutExclusionMigrationPath)
  ? readFileSync(rolloutExclusionMigrationPath, 'utf8')
  : '';

test('admin video SEO page delegates helpers and inventory table', () => {
  assert.ok(existsSync(pagePath), 'admin video SEO page should exist');
  assert.ok(existsSync(tablePath), 'video SEO inventory table should exist');
  assert.ok(existsSync(candidateFormPath), 'video SEO candidate form should exist');
  assert.ok(existsSync(helpersPath), 'video SEO helpers should exist');

  assert.match(pageSource, /from '\.\/_components\/VideoSeoInventoryTable'/, 'page should import inventory table');
  assert.match(pageSource, /from '\.\/_components\/VideoSeoCandidateForm\.client'/, 'page should import candidate form');
  assert.match(pageSource, /from '\.\/_lib\/video-seo-admin-helpers'/, 'page should import helper builders');
  assert.match(pageSource, /export const dynamic = 'force-dynamic'/, 'page should stay dynamic');
  assert.match(pageSource, /listSeoWatchVideoRows/, 'page should own server data fetch orchestration');
  assert.match(pageSource, /candidateRows/, 'page should expose the candidate/draft rollout lane');
  assert.match(pageSource, /indexedRows/, 'page should expose the indexed watch-page lane');

  assert.doesNotMatch(pageSource, /function buildWatchRow/, 'watch row shaping belongs in helper module');
  assert.doesNotMatch(pageSource, /function buildOverviewItems/, 'overview metrics belong in helper module');
  assert.doesNotMatch(pageSource, /function StatusPill/, 'status pills belong in table module');
  assert.doesNotMatch(pageSource, /function ScoreMeter/, 'score meter belongs in table module');
  assert.doesNotMatch(pageSource, /VideoThumbnailEditor/, 'thumbnail editor wiring belongs in table module');
  assert.doesNotMatch(pageSource, /VideoSeoEditorialEditor/, 'editor form wiring belongs in table module');
  assert.doesNotMatch(pageSource, /AdminDataTable/, 'inventory wall rendering belongs in inventory module');

  const lineCount = pageSource.split('\n').length;
  assert.ok(lineCount <= 120, `admin video SEO page should stay below 120 lines, got ${lineCount}`);
});

test('admin video SEO helpers expose row, summary, and formatting contracts', () => {
  assert.match(helpersSource, /export type WatchRow/, 'WatchRow should be exported');
  for (const exportName of [
    'buildWatchRows',
    'buildWatchRow',
    'compareWatchRows',
    'buildOverviewItems',
    'buildVideoSeoSummary',
    'splitVideoSeoRows',
    'buildWatchPath',
    'formatDate',
    'formatDateTime',
    'formatDuration',
  ]) {
    assert.match(helpersSource, new RegExp(`export function ${exportName}\\(`), `${exportName} should be exported`);
  }

  assert.match(helpersSource, /Number\(a\.isReady\) - Number\(b\.isReady\)/, 'sorting should keep blockers first');
  assert.match(helpersSource, /encodeURIComponent\(entry\.id\)/, 'audit path should URL-encode IDs');
  assert.match(helpersSource, /buildExpectedVideoCanonicalUrl/, 'watch URLs should use the production watch canonical helper');
  assert.match(helpersSource, /inVideoSitemap/, 'rows should expose computed sitemap presence');
  assert.match(helpersSource, /robots/, 'rows should expose effective robots state');
  assert.match(helpersSource, /promptWordCount/, 'rows should expose prompt length');
  assert.match(helpersSource, /previewSerpTitle/, 'rows should expose SERP title preview');
  assert.match(helpersSource, /modelPath/, 'rows should expose model links');
  assert.match(helpersSource, /examplesPath/, 'rows should expose examples links');
  assert.match(helpersSource, /stableVideoAsset/, 'rows should expose stable media eligibility');
  assert.match(helpersSource, /internalLinkTargets/, 'rows should expose internal link eligibility');
  assert.match(helpersSource, /editorialSourceLabel/, 'rows should expose editorial source labels');
  assert.match(helpersSource, /technicalEligibilityBlockers/, 'rows should separate technical blockers from editorial QA');
  assert.match(helpersSource, /sitemapEligibilityReasons/, 'rows should expose sitemap eligibility reasons');
  assert.match(helpersSource, /canonicalUrl/, 'rows should expose generated canonical URLs');
  assert.match(helpersSource, /expectedCanonicalUrl/, 'rows should expose expected canonical URLs');
  assert.match(helpersSource, /canonicalBlockers/, 'rows should expose canonical blockers');
});

test('admin video SEO inventory wall owns card and modal rendering surfaces', () => {
  assert.match(tableSource, /'use client'/, 'inventory wall should be a client component for modal selection');
  assert.match(tableSource, /export function VideoSeoInventoryTable/, 'inventory wall should keep the public export stable');
  assert.match(tableSource, /function VideoSeoVideoCard/, 'inventory wall should own compact video cards');
  assert.match(tableSource, /function VideoSeoDetailModal/, 'inventory wall should own the focused detail modal');
  assert.match(tableSource, /role="dialog"/, 'detail modal should expose dialog semantics');
  assert.match(tableSource, /aria-modal="true"/, 'detail modal should be modal for assistive tech');
  assert.match(tableSource, /function WatchPreview/, 'table should own preview rendering');
  assert.match(tableSource, /function StatusPill/, 'table should own status pills');
  assert.match(tableSource, /<VideoSeoChecks row=\{row\}/, 'details should compose the diagnostic');
  assert.match(checksSource, /function ScoreMeter/, 'diagnostic should own score meter');
  assert.match(tableSource, /searchInventory\(rows,filter,q\)/, 'the entire inventory should be searched');
  assert.match(tableSource, /filtered\.slice\(first,first\+limit\)/, 'only a window of cards should mount');
  assert.match(tableSource, /VideoThumbnailEditor/, 'table should own thumbnail editor wiring');
  assert.match(tableSource, /VideoSeoEditorialEditor/, 'table should own editorial editor wiring');
  assert.doesNotMatch(tableSource, /AdminDataTable/, 'video SEO inventory should no longer render a dense data table');
  assert.match(tableSource, /grid-cols-\[repeat\(auto-fill,minmax\(180px,1fr\)\)\]/, 'inventory wall should use a scannable responsive video grid');
  assert.match(tableSource, /object-contain/, 'video SEO thumbnails should preserve vertical media without cropping');
  assert.doesNotMatch(tableSource, /object-cover/, 'video SEO thumbnails should not crop vertical media');
  assert.match(thumbnailEditorSource, /className="aspect-video w-full object-contain"/, 'popup thumbnail video player should preserve vertical videos without cropping');
  assert.match(checksSource, /Aperçu du résultat de recherche/, 'table should render the SERP preview');
  assert.match(checksSource, /editorialQaErrors/, 'table should render editorial QA errors');
  assert.match(checksSource, /Sitemap/, 'table should render computed sitemap presence');
  assert.match(checksSource, /Robots/, 'table should render effective robots state');
  assert.match(checksSource, /Mots du prompt/, 'table should render prompt length');
  assert.match(checksSource, /DB override/, 'table should render database override source badges');
  assert.match(checksSource, /Configuration d’origine/, 'table should render config fallback source badges');
  assert.match(checksSource, /Erreurs éditoriales/, 'table should label editorial QA separately');
  assert.match(checksSource, /Blocages techniques/, 'table should label technical blockers separately');
  assert.match(checksSource, /Sitemap ·/, 'table should render sitemap eligibility summary');
  assert.match(checksSource, /Adresse vidéo stable/, 'table should show stable video URL eligibility');
  assert.match(checksSource, /Liens internes/, 'table should show internal link eligibility');
  assert.match(checksSource, /Adresse canonique/, 'table should show generated canonical URL state');
  assert.match(checksSource, /Missing canonical/, 'table should show missing canonical blockers');
  assert.match(checksSource, /Canonical mismatch/, 'table should show canonical mismatch blockers');
  assert.match(checksSource, /Canonical conflict/, 'table should show canonical conflict blockers');
  assert.match(checksSource, /Canonical target not indexable/, 'table should show noindex canonical target blockers');
});

test('admin video SEO editing uses a dedicated table and guarded API', () => {
  assert.ok(existsSync(migrationPath), 'video SEO page edits should have a dedicated migration');
  assert.match(migrationSource, /CREATE TABLE IF NOT EXISTS video_seo_pages/, 'migration should create video_seo_pages');
  assert.match(migrationSource, /seo_status TEXT NOT NULL/, 'migration should persist explicit SEO status');
  assert.match(migrationSource, /CHECK \(seo_status IN \(/, 'migration should constrain SEO statuses');
  assert.doesNotMatch(migrationSource, /include_?in_?sitemap/i, 'migration should not add a dangerous sitemap toggle');

  assert.ok(existsSync(serverEditorialPath), 'server editorial persistence module should exist');
  assert.match(serverEditorialSource, /listVideoSeoEditorialEntries/, 'server module should list editorial entries');
  assert.match(serverEditorialSource, /upsertVideoSeoEditorialEntry/, 'server module should save editorial entries');
  assert.match(serverEditorialSource, /validateVideoSeoEditorialUpdatePayload/, 'server module should validate editorial update payloads');
  assert.match(serverEditorialSource, /INSERT INTO video_seo_pages/, 'server module should persist to video_seo_pages');
  assert.match(serverEditorialSource, /buildDraftVideoSeoEditorialEntry/, 'server module should build safe draft candidates');

  assert.ok(existsSync(rolloutExclusionMigrationPath), 'rollout removals should have a dedicated migration');
  assert.match(
    rolloutExclusionMigrationSource,
    /rollout_excluded BOOLEAN NOT NULL DEFAULT FALSE/,
    'rollout exclusion must be persisted independently from SEO status'
  );

  assert.ok(existsSync(apiCreatePath), 'candidate creation API should exist');
  assert.ok(existsSync(apiEditPath), 'editor update API should exist');
  assert.match(apiCreateSource, /requireAdmin/, 'candidate API should require admin access');
  assert.match(apiCreateSource, /buildDraftVideoSeoEditorialEntry/, 'candidate API should create draft entries');
  assert.match(apiEditSource, /requireAdmin/, 'editor API should require admin access');
  assert.match(apiEditSource, /validateVideoSeoEditorialUpdatePayload/, 'editor API should use strict server-side validation');
  assert.match(apiEditSource, /upsertVideoSeoEditorialEntry/, 'editor API should save editorial entries');
  assert.match(apiEditSource, /export async function DELETE/, 'editor API should expose guarded rollout removal');
  assert.match(
    serverEditorialSource,
    /removeVideoSeoEditorialEntryFromRollout/,
    'server module should own rollout removal persistence and status guards'
  );
});

test('admin video SEO client forms expose status-based editing without sitemap toggles', () => {
  assert.ok(existsSync(candidateFormPath), 'candidate form should exist');
  assert.ok(existsSync(editorPath), 'editor form should exist');
  assert.match(candidateFormSource, /authFetch\('\/api\/admin\/video-seo'/, 'candidate form should call the candidate API');
  assert.match(editorSource, /seoStatus/, 'editor should expose SEO status');
  assert.match(editorSource, /targetKeyword/, 'editor should expose target keyword');
  assert.match(editorSource, /videoObjectName/, 'editor should expose VideoObject.name');
  assert.match(editorSource, /authFetch\(`\/api\/admin\/video-seo\/\$\{encodeURIComponent\(draft\.id\)\}`/, 'editor should call the update API');
  assert.doesNotMatch(candidateFormSource, /Include in sitemap/i, 'candidate form should not expose sitemap toggles');
  assert.doesNotMatch(editorSource, /Include in sitemap/i, 'editor form should not expose sitemap toggles');
});

test('admin video SEO exposes a dedicated non-destructive rollout removal action', () => {
  assert.ok(existsSync(removalButtonPath), 'rollout removal button should exist');
  assert.match(tableSource, /VideoSeoRolloutRemovalButton/, 'inventory details should wire the removal action');
  assert.match(
    tableSource,
    /function VideoSeoVideoCard[\s\S]*<article[\s\S]*<VideoSeoRolloutRemovalButton[\s\S]*compact[\s\S]*<\/article>/,
    'candidate cards should expose the removal action directly on each thumbnail'
  );
  assert.match(removalButtonSource, /compact\?: boolean/, 'removal action should support the thumbnail treatment');
  assert.match(removalButtonSource, /Retirer la candidature/, 'button should name the scoped rollout action');
  assert.match(removalButtonSource, /method: 'DELETE'/, 'button should call the guarded removal API');
  assert.match(removalButtonSource, /router\.refresh\(\)/, 'successful removal should refresh the server inventory');
  assert.doesNotMatch(
    removalButtonSource,
    /\/visibility|\/thumbnail|indexable|noindex/i,
    'rollout removal must not mutate video visibility, assets, or robots state'
  );
});
