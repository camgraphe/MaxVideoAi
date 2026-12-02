import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('workspace gallery actions are owned by a route-local hook', () => {
  const appSource = fs.readFileSync(
    path.join(process.cwd(), 'frontend/app/(core)/(workspace)/app/AppClient.tsx'),
    'utf8'
  );
  const hookPath = path.join(
    process.cwd(),
    'frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceGalleryActions.ts'
  );
  assert.equal(fs.existsSync(hookPath), true);

  const hookSource = fs.readFileSync(hookPath, 'utf8');

  assert.match(appSource, /import \{ useWorkspaceGalleryActions \} from '\.\/_hooks\/useWorkspaceGalleryActions';/);
  assert.match(appSource, /useWorkspaceGalleryActions\(\{/);
  assert.doesNotMatch(appSource, /const handleQuadTileAction = useCallback/);
  assert.doesNotMatch(appSource, /const handleGalleryGroupAction = useCallback/);
  assert.doesNotMatch(appSource, /const handleGalleryFeedStateChange = useCallback/);
  assert.doesNotMatch(appSource, /const openGuidedSampleAt = useCallback/);

  assert.match(hookSource, /export function useWorkspaceGalleryActions/);
  assert.match(hookSource, /const handleQuadTileAction = useCallback/);
  assert.match(hookSource, /const handleGalleryGroupAction = useCallback/);
  assert.match(hookSource, /const handleGalleryFeedStateChange = useCallback/);
  assert.match(hookSource, /const openGuidedSampleAt = useCallback/);
  assert.match(hookSource, /buildQuadTileFromRender/);
  assert.match(hookSource, /buildQuadTileFromGroupMember/);
  assert.match(hookSource, /haveSameGroupOrder/);
});

test('guest starter boot and explicit guided selection use the gallery action owner', () => {
  const appSource = fs.readFileSync(
    path.join(process.cwd(), 'frontend/app/(core)/(workspace)/app/AppClient.tsx'),
    'utf8'
  );
  const hookSource = fs.readFileSync(
    path.join(process.cwd(), 'frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceGalleryActions.ts'),
    'utf8'
  );

  assert.doesNotMatch(hookSource, /handleGalleryGroupAction\(guidedSampleGroups\[0\], 'open'\)/);
  assert.doesNotMatch(hookSource, /suppressGuidedSampleAutoApply/);
  assert.doesNotMatch(appSource, /suppressGuidedSampleAutoApply/);
  assert.match(hookSource, /handleGalleryGroupAction\(target, 'open', \{ autoPlayPreview: true \}\)/);
  assert.match(hookSource, /handleGalleryGroupAction\(firstSample, 'open', \{ automaticStarter: true \}\)/);
  assert.match(appSource, /guestStarterReady: !app\.creatorMode && app.authStatus === 'loggedOut' && activeDraft.ready/);
  assert.match(appSource, /!draft.hasStoredFormRef.current && !draft.fromVideoId && !draft.requestedJobId/);
  assert.match(appSource, /!draft.effectiveRequestedEngineId/);
  assert.match(appSource, /!draft.effectiveRequestedEngineToken && !draft.effectiveRequestedMode/);
  assert.match(appSource, /initialPreviewGroup,\s+prompt: routeForm.prompt/);
});
