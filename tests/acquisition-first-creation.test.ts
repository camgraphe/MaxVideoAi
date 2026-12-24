import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { safeInternalReturnTarget } from '../frontend/lib/auth-return-target';
import { stageGuestCreation, consumeGuestCreation } from '../frontend/lib/guest-creation-continuation';
import { canVisitorBrowseWorkspacePath, isOwnedWorkspaceResultLink } from '../frontend/lib/visitor-access';
import { activityLoadedJobs } from '../frontend/app/(core)/jobs/_lib/jobs-activity';
import type { Job } from '../frontend/types/jobs';
const read = (path: string) => readFileSync(path, 'utf8');

test('a guest result link requires login with its job, media kind and reuse selection intact', () => {
  for (const href of ['/app?job=portrait','/app/library?view=review&kind=image&job=portrait','/app/audio?job=sound&reuse=1']) {
    const url = new URL(href, 'https://maxvideoai.com');
    assert.equal(isOwnedWorkspaceResultLink(url.pathname, url.searchParams), true);
    assert.equal(safeInternalReturnTarget(url.pathname + url.search), href);
  }
  for (const href of ['/app','/app?engine=wan','/app/library?kind=video','/app/studio?job=preview']) {
    const url = new URL(href, 'https://maxvideoai.com');
    assert.equal(isOwnedWorkspaceResultLink(url.pathname, url.searchParams), false);
  }
});

test('continuations reject external and normalized authority redirects and retain legitimate context', () => {
  for (const candidate of ['//evil.test', '/\\evil.test', '/\n/evil.test', 'https://evil.test']) {
    assert.equal(safeInternalReturnTarget(candidate), '/app');
  }
  assert.equal(safeInternalReturnTarget('/app/audio?intent=sfx&job=abc#preview'), '/app/audio?intent=sfx&job=abc#preview');
  assert.equal(safeInternalReturnTarget('/app/../api/private'), '/api/private'); // callers apply route policy after canonicalization
});

test('guest creation handoff is explicit, same-surface, one-use and expires', () => {
  const values = new Map<string,string>();
  const store = { getItem: (k:string) => values.get(k) ?? null, setItem: (k:string,v:string) => { values.set(k,v); }, removeItem: (k:string) => {values.delete(k);} };
  assert.equal(stageGuestCreation(store, '/app/audio', '{"script":"My first voice"}', 'token', 100), true);
  assert.equal(consumeGuestCreation(store, '/app/audio', null, 200), null);
  assert.equal(consumeGuestCreation(store, '/app/image', 'token', 200), null);
  assert.equal(consumeGuestCreation(store, '/app/audio', 'different-token', 200), null);
  assert.equal(consumeGuestCreation(store, '/app/audio', 'token', 200), '{"script":"My first voice"}');
  assert.equal(consumeGuestCreation(store, '/app/audio', 'token', 201), null);
  stageGuestCreation(store, '/app', '{}', 'expired', 100);
  assert.equal(consumeGuestCreation(store, '/app', 'expired', 1_800_101), null);
  assert.equal(stageGuestCreation(store, '/app', 'a'.repeat(100_001), 'oversized'), false);
});

test('Studio opens its public demonstration while conversation and account routes remain protected', () => {
  assert.equal(canVisitorBrowseWorkspacePath('/app/studio/projects'), true);
  assert.equal(canVisitorBrowseWorkspacePath('/app/studio'),true);
  for (const path of ['/app/studio/projects/private', '/app/studio/conversation/private', '/app/studio/workspace', '/app/studio/workspace/private', '/api/studio/projects']) assert.equal(canVisitorBrowseWorkspacePath(path), false);
  const entry = read('frontend/app/(core)/(workspace)/app/studio/page.tsx');
  const conversation = read('frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/page.tsx');
  for (const source of [entry, conversation]) {
    assert.match(source, /await resolveStudioPageAccess\(\)/);
    assert.match(source, /if\s*\(!access.ok\s*&&\s*access.status\s*===\s*404\)\s*notFound\(\)/);
    assert.doesNotMatch(source, /if \(FEATURES.studio.adminOnly\)/);
  }
  assert.match(entry, /access.status===401\?<StudioGuestDemo/);
  assert.match(conversation, /const project = access.ok\s*\? await readImageConversationProject\(access.userId, projectId\)/);
  assert.match(conversation, /access.ok && project \? \(/);
  assert.match(conversation, /visitor=\{!access.ok && access.status === 401\}/);

  const retiredCanvas = read('frontend/app/(core)/(workspace)/app/studio/workspace/page.tsx');
  assert.match(retiredCanvas, /redirect\('\/app\/studio'\)/);
  const retiredProject = read('frontend/app/(core)/(workspace)/app/studio/workspace/[projectId]/page.tsx');
  assert.match(retiredProject, /if\s*\(!access.ok\)\s*redirect\('\/app\/studio'\)/);
  assert.match(retiredProject, /readStudioConversationProjectId\(access.userId,\s*projectId\)/);
  assert.match(retiredProject, /redirect\(connectedProjectId/);

  const preview = read('frontend/app/(core)/(workspace)/app/studio/_components/StudioPreviewAccess.client.tsx');
  assert.doesNotMatch(preview, /\/api\/studio|WorkspacePage|StudioProjectsPageClient/);
  assert.doesNotMatch(preview, /invitation|invited|invitación|invité/i);
  assert.match(preview, /buildAuthReturnTarget\(pathname \?\? '\/app\/studio', continuationParams\)/);
  assert.match(preview, /continuationParams\.delete\('preview'\)/);
  assert.match(preview, /buildLoginHref\(\{ mode: 'signin', nextPath \}\)/);
  assert.match(preview, /const unavailable = !visitor && !available/);
  assert.match(preview, /onClick=\{\(\) => router\.refresh\(\)\}/);
});

test('Activity separates starter examples from owned jobs without discarding real history', () => {
  const sample = { jobId:'sample', curated:true } as Job;
  const owned = { jobId:'owned', curated:false } as Job;
  assert.deepEqual(activityLoadedJobs([{ok:true,jobs:[sample,owned],nextCursor:null}], []), [owned]);
  assert.deepEqual(activityLoadedJobs([{ok:true,jobs:[sample],nextCursor:null}], []), []);
});

test('Media empty actions belong to the selected category and never seed a fake personal library', () => {
  const source = read('frontend/app/(core)/(workspace)/app/library/_components/LibraryPageClient.tsx');
  assert.match(source, /activeSource === 'all' && !activeJobId && !hasMore/);
  assert.match(source, /<MediaEmptyState[\s\S]*kind=\{activeKind\}/);
  assert.match(source, /key=\{user\?\.id \?\? 'guest'\}/);
  const state = read('frontend/components/library/MediaEmptyState.tsx');
  assert.match(state, /saved \?/);
  assert.doesNotMatch(state, /fetch\(|saveAsset|playlist|onboardingDone/);
});

test('Image draft reads are account-scoped and its entire state retires on account change', () => {
  const owner = read('frontend/app/(core)/(workspace)/app/image/_components/ImageWorkspaceSession.client.tsx');
  const persistence = read('frontend/app/(core)/(workspace)/app/image/_hooks/useImageComposerPersistence.ts');
  assert.match(owner, /ImageWorkspace key=\{user\?\.id \?\? 'guest'\}/);
  assert.match(persistence, /IMAGE_COMPOSER_STORAGE_KEY\}:\$\{accountId \?\? 'guest'\}/);
  assert.doesNotMatch(persistence, /getItem\(IMAGE_COMPOSER_STORAGE_KEY\)/);
});

test('visitors can explore all released creator workspaces, with private recoveries still routed through login', () => {
  for (const id of ['lip-sync', 'motion-transfer', 'product-photo-editor', 'product-video-editor', 'video-focus-fix', 'subtitles']) {
    const path = '/app/tools/' + id;
    assert.equal(canVisitorBrowseWorkspacePath(path), true);
    assert.equal(canVisitorBrowseWorkspacePath(path + '/private'), false);
    assert.equal(isOwnedWorkspaceResultLink(path, new URLSearchParams()), false);
    for (const key of ['operation', 'document', 'revision', 'project', 'sequence', 'sequenceRevision', 'job', 'asset']) {
      assert.equal(isOwnedWorkspaceResultLink(path + '/', new URLSearchParams({ [key]: 'private' })), true);
    }
  }
  assert.equal(canVisitorBrowseWorkspacePath('/api/tools/creator/prepare'), false);
  assert.equal(canVisitorBrowseWorkspacePath('/app/tools/other'), false);
});
