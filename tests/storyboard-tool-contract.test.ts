import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const storyboardPresetPath = join(root, 'frontend/app/(core)/(workspace)/app/image/_lib/image-workspace-storyboard.ts');
const queryHydrationHookPath = join(root, 'frontend/app/(core)/(workspace)/app/image/_hooks/useImageWorkspaceQueryHydration.ts');
const imageWorkspacePath = join(root, 'frontend/app/(core)/(workspace)/app/image/ImageWorkspace.tsx');
const previewActionsHookPath = join(root, 'frontend/app/(core)/(workspace)/app/image/_hooks/useImagePreviewActions.ts');
const displayStateHookPath = join(root, 'frontend/app/(core)/(workspace)/app/image/_hooks/useImageWorkspaceDisplayState.ts');
const composerSurfacePath = join(root, 'frontend/app/(core)/(workspace)/app/image/_components/ImageWorkspaceComposerSurface.tsx');
const videoComposerSurfacePath = join(root, 'frontend/app/(core)/(workspace)/app/_components/WorkspaceComposerSurface.tsx');
const previewDockPath = join(root, 'frontend/components/groups/ImageCompositePreviewDock.tsx');
const toolsPagePath = join(root, 'frontend/src/components/tools/ToolsWorkspacePage.tsx');
const storyboardRoutePath = join(root, 'frontend/app/(core)/(workspace)/app/tools/storyboard/page.tsx');
const storyboardWorkspacePath = join(root, 'frontend/src/components/tools/StoryboardWorkspace.tsx');
const storyboardPricingHookPath = join(
  root,
  'frontend/src/components/tools/storyboard/_hooks/useStoryboardPricing.ts'
);
const storyboardWorkspaceConfigPath = join(
  root,
  'frontend/src/components/tools/storyboard/_lib/storyboard-workspace-config.ts'
);
const storyboardKlingStoragePath = join(
  root,
  'frontend/src/components/tools/storyboard/_lib/storyboard-kling-first-frame-storage.ts'
);
const storyboardCopyPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-workspace-copy.ts');
const storyboardPromptPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-prompt.ts');
const storyboardTargetPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-target.ts');
const storyboardReferenceImagePath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-reference-image.ts');
const storyboardShotPlanPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-shot-plan.ts');
const storyboardReferenceLibraryPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-reference-library.ts');
const storyboardFirstFramePath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-first-frame.ts');
const storyboardTemplatesPath = join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-templates.ts');
const storyboardGeneratorHandoffPath = join(root, 'frontend/lib/storyboard-generator-handoff.ts');
const workspaceStoryboardHandoffPath = join(root, 'frontend/app/(core)/(workspace)/app/_lib/workspace-storyboard-handoff.ts');
const workspaceVideoSettingsHookPath = join(root, 'frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceVideoSettings.ts');
const recentOutputsRoutePath = join(root, 'frontend/app/api/media-library/recent-outputs/route.ts');
const jobOutputsServerPath = join(root, 'frontend/server/media-library/job-outputs.ts');
const storyboardRecentOutputsHookPath = join(root, 'frontend/src/components/tools/storyboard/_hooks/useStoryboardRecentOutputs.ts');
const storyboardReferencesHookPath = join(root, 'frontend/src/components/tools/storyboard/_hooks/useStoryboardReferences.ts');
const storyboardBuilderPanelPath = join(
  root,
  'frontend/src/components/tools/storyboard/_components/StoryboardBuilderPanel.tsx'
);
const storyboardShotMapPath = join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardShotMap.tsx');
const storyboardResultPanelPath = join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardResultPanel.tsx');
const storyboardRecentRailPath = join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardRecentRail.tsx');
const storyboardReferenceLibraryModalPath = join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardReferenceLibraryModal.tsx');
const storyboardTemplate4Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-4.png');
const storyboardTemplate6Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-6.png');
const storyboardTemplate8Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-8.png');
const storyboardTemplatePortrait4Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-portrait-4.png');
const storyboardTemplatePortrait6Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-portrait-6.png');
const storyboardTemplatePortrait8Path = join(root, 'frontend/public/storyboard/templates/storyboard-template-portrait-8.png');

test('storyboard tool exposes a focused image workspace preset for GPT Image 2.6 Sunburst', async () => {
  assert.equal(existsSync(storyboardPresetPath), true, 'storyboard preset helper should live under image _lib');

  const module = await import('../frontend/app/(core)/(workspace)/app/image/_lib/image-workspace-storyboard.ts');
  const preset = module.IMAGE_STORYBOARD_PRESET as {
    tool: string;
    engineId: string;
    mode: string;
    librarySource: string;
    prompt: string;
  };

  assert.equal(preset.tool, 'storyboard');
  assert.equal(preset.engineId, 'gpt-image-2-6-sunburst');
  assert.equal(preset.mode, 't2i');
  assert.equal(preset.librarySource, 'storyboard');
  assert.match(preset.prompt, /storyboard/i);
  assert.match(preset.prompt, /faces/i);
  assert.match(preset.prompt, /products/i);
  assert.doesNotMatch(preset.prompt, /no real people|Kling instead/i);
});

test('image workspace hydrates storyboard tool query and keeps result actions route-local', () => {
  const queryHydrationHookSource = readFileSync(queryHydrationHookPath, 'utf8');
  const imageWorkspaceSource = readFileSync(imageWorkspacePath, 'utf8');
  const previewActionsHookSource = readFileSync(previewActionsHookPath, 'utf8');
  const displayStateHookSource = readFileSync(displayStateHookPath, 'utf8');
  const composerSurfaceSource = readFileSync(composerSurfacePath, 'utf8');
  const previewDockSource = readFileSync(previewDockPath, 'utf8');

  assert.match(queryHydrationHookSource, /IMAGE_STORYBOARD_PRESET/);
  assert.match(queryHydrationHookSource, /requestedTool/);
  assert.match(queryHydrationHookSource, /setPrompt\(IMAGE_STORYBOARD_PRESET\.prompt\)/);
  assert.match(queryHydrationHookSource, /setEngineId\(engineMatch\.id\)/);

  assert.match(imageWorkspaceSource, /librarySource/);
  assert.match(imageWorkspaceSource, /suppressDefaultPreview:\s*librarySource === 'storyboard'/);
  assert.match(imageWorkspaceSource, /handleEditSelectedPreview/);
  assert.match(imageWorkspaceSource, /const composerActionProps = guardComposerActions\(\{[\s\S]*?\bhandleEditSelectedPreview\b[\s\S]*?\}\);/);
  assert.match(imageWorkspaceSource, /<ImageWorkspaceComposerSurface[\s\S]*?\{\.\.\.composerActionProps\}/);
  assert.doesNotMatch(imageWorkspaceSource, /saveImageToLibrary/, 'library saves should stay in useImagePreviewActions');

  assert.match(previewActionsHookSource, /librarySource/);
  assert.match(previewActionsHookSource, /source:\s*librarySource/);
  assert.match(previewActionsHookSource, /buildMediaLibraryAssetsKey\(\{/);
  assert.match(previewActionsHookSource, /originUrl:\s*selectedPreviewUrl/);
  assert.match(displayStateHookSource, /suppressDefaultPreview/);
  assert.match(displayStateHookSource, /if \(suppressDefaultPreview && !selectedPreviewEntryId\) return undefined;/);

  assert.match(composerSurfaceSource, /handleEditSelectedPreview/);
  assert.match(composerSurfaceSource, /onEditImage=\{handleEditSelectedPreview\}/);
  assert.match(previewDockSource, /onEditImage/);
});

test('storyboard tool is reachable from the tools hub as its own workspace', () => {
  assert.equal(existsSync(storyboardRoutePath), true, 'storyboard tool route should exist');
  assert.equal(existsSync(storyboardWorkspacePath), true, 'storyboard workspace should be a dedicated app tool');
  assert.equal(existsSync(storyboardPricingHookPath), true, 'storyboard pricing should have one hook owner');
  assert.equal(existsSync(storyboardWorkspaceConfigPath), true, 'storyboard static config should stay colocated');
  assert.equal(existsSync(storyboardKlingStoragePath), true, 'storyboard Kling first-frame storage should stay colocated');
  assert.equal(existsSync(storyboardCopyPath), true, 'storyboard copy should stay colocated');
  assert.equal(existsSync(storyboardPromptPath), true, 'storyboard prompt building should stay colocated');
  assert.equal(existsSync(storyboardTargetPath), true, 'storyboard target recommendation rules should stay colocated');
  assert.equal(existsSync(storyboardReferenceImagePath), true, 'storyboard reference upload helper should stay colocated');
  assert.equal(existsSync(storyboardReferenceLibraryPath), true, 'storyboard reference library helpers should stay colocated');
  assert.equal(existsSync(storyboardTemplatesPath), true, 'storyboard template helpers should stay colocated');
  assert.equal(existsSync(storyboardGeneratorHandoffPath), true, 'storyboard-to-generator handoff should be shared');
  assert.equal(existsSync(workspaceStoryboardHandoffPath), true, 'video workspace should own storyboard handoff form mapping');
  assert.equal(existsSync(storyboardRecentOutputsHookPath), true, 'storyboard recent output loading should stay colocated');
  assert.equal(existsSync(storyboardReferencesHookPath), true, 'storyboard references should have one hook owner');
  assert.equal(existsSync(storyboardBuilderPanelPath), true, 'storyboard builder should have a focused component');
  assert.equal(existsSync(storyboardShotPlanPath), true, 'storyboard shot planner should stay colocated');
  assert.equal(existsSync(storyboardShotMapPath), true, 'storyboard shot map component should stay colocated');
  assert.equal(existsSync(storyboardResultPanelPath), true, 'storyboard result panel component should stay colocated');
  assert.equal(existsSync(storyboardRecentRailPath), true, 'storyboard recent rail should stay colocated');
  assert.equal(existsSync(storyboardReferenceLibraryModalPath), true, 'storyboard library modal wrapper should stay colocated');
  assert.equal(existsSync(storyboardTemplate4Path), true, '4-panel storyboard structure template should exist');
  assert.equal(existsSync(storyboardTemplate6Path), true, '6-panel storyboard structure template should exist');
  assert.equal(existsSync(storyboardTemplate8Path), true, '8-panel storyboard structure template should exist');
  assert.equal(existsSync(storyboardTemplatePortrait4Path), true, '4-panel portrait storyboard structure template should exist');
  assert.equal(existsSync(storyboardTemplatePortrait6Path), true, '6-panel portrait storyboard structure template should exist');
  assert.equal(existsSync(storyboardTemplatePortrait8Path), true, '8-panel portrait storyboard structure template should exist');

  const routeSource = readFileSync(storyboardRoutePath, 'utf8');
  const toolsPageSource = readFileSync(toolsPagePath, 'utf8');
  const workspaceSource = readFileSync(storyboardWorkspacePath, 'utf8');
  const pricingHookSource = readFileSync(storyboardPricingHookPath, 'utf8');
  const configSource = readFileSync(storyboardWorkspaceConfigPath, 'utf8');
  const klingStorageSource = readFileSync(storyboardKlingStoragePath, 'utf8');
  const promptSource = readFileSync(storyboardPromptPath, 'utf8');
  const targetSource = readFileSync(storyboardTargetPath, 'utf8');
  const referenceImageSource = readFileSync(storyboardReferenceImagePath, 'utf8');
  const referenceLibrarySource = readFileSync(storyboardReferenceLibraryPath, 'utf8');
  const templatesSource = readFileSync(storyboardTemplatesPath, 'utf8');
  const generatorHandoffSource = readFileSync(storyboardGeneratorHandoffPath, 'utf8');
  const workspaceStoryboardHandoffSource = readFileSync(workspaceStoryboardHandoffPath, 'utf8');
  const workspaceVideoSettingsHookSource = readFileSync(workspaceVideoSettingsHookPath, 'utf8');
  const recentOutputsRouteSource = readFileSync(recentOutputsRoutePath, 'utf8');
  const jobOutputsServerSource = readFileSync(jobOutputsServerPath, 'utf8');
  const recentOutputsHookSource = readFileSync(storyboardRecentOutputsHookPath, 'utf8');
  const referencesHookSource = readFileSync(storyboardReferencesHookPath, 'utf8');
  const builderPanelSource = readFileSync(storyboardBuilderPanelPath, 'utf8');
  const shotPlanSource = readFileSync(storyboardShotPlanPath, 'utf8');
  const shotMapSource = readFileSync(storyboardShotMapPath, 'utf8');
  const resultPanelSource = readFileSync(storyboardResultPanelPath, 'utf8');
  const transferSource = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_hooks/useStoryboardVideoTransfer.ts'), 'utf8');
  assert.match(workspaceSource, /useStoryboardVideoTransfer/);
  assert.doesNotMatch(workspaceSource, /window\.sessionStorage/);
  const recentRailSource = readFileSync(storyboardRecentRailPath, 'utf8');
  const referenceLibraryModalSource = readFileSync(storyboardReferenceLibraryModalPath, 'utf8');
  const firstFrameSource = readFileSync(storyboardFirstFramePath, 'utf8');
  const workspaceLineCount = workspaceSource.split('\n').length;

  assert.equal(existsSync(storyboardBuilderPanelPath), true, 'storyboard builder should have a focused component');
  assert.ok(workspaceLineCount < 500, `StoryboardWorkspace.tsx should stay below 500 audit lines, received ${workspaceLineCount}`);
  assert.match(workspaceSource, /resolveStoryboardWorkspaceCopy\(t\('workspace\.storyboard'\)\)/);
  assert.match(workspaceSource, /StoryboardBuilderPanel/);
  assert.match(builderPanelSource, /AssetDropzone/);
  assert.match(builderPanelSource, /copy\.subjectStepTitle/);
  assert.match(builderPanelSource, /onOptionalFieldToggle/);
  assert.match(builderPanelSource, /aria-pressed/);
  assert.match(builderPanelSource, /STORYBOARD_LENGTH_PRESETS\.map/);
  assert.match(builderPanelSource, /STORYBOARD_TIER_OPTIONS\.map/);
  assert.doesNotMatch(builderPanelSource, /StoryboardTargetLogo|recognizablePeople/);
  assert.match(builderPanelSource, /STORYBOARD_STYLE_OPTIONS\.map/);
  assert.match(builderPanelSource, /onError:\s*\(message: string\) => void;/);
  assert.match(builderPanelSource, /onError=\{references\.onError\}/);
  assert.match(workspaceSource, /onError:\s*setError/);
  assert.doesNotMatch(builderPanelSource, /authFetch|runImageGeneration|saveImageToLibrary/);
  assert.doesNotMatch(builderPanelSource, /useState|useEffect|localStorage|sessionStorage/);
  assert.doesNotMatch(workspaceSource, /function BuilderStep|function ChoiceButton|function TierButton/);
  assert.doesNotMatch(routeSource, /redirect\(/);
  assert.match(routeSource, /StoryboardWorkspace/);
  assert.match(toolsPageSource, /ToolboxCatalogue/);
  const catalogueSource = readFileSync(join(process.cwd(), 'frontend/src/lib/toolbox/catalogue.ts'), 'utf8');
  assert.match(catalogueSource, /id: 'storyboard'.*href: '\/app\/tools\/storyboard'/);
  assert.match(workspaceSource, /runImageGeneration/);
  assert.match(workspaceSource, /runStoryboard/);
  assert.match(workspaceSource, /saveImageToLibrary/);
  assert.match(workspaceSource, /saveSelectedImage/);
  assert.match(transferSource, /router\.push/);
  assert.match(workspaceSource, /useStoryboardPricing/);
  assert.match(workspaceSource, /storyboard-workspace-config/);
  assert.match(workspaceSource, /storyboard-kling-first-frame-storage/);
  assert.match(configSource, /STORYBOARD_STYLE_OPTIONS/);
  const videoPanel = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardVideoPrompt.client.tsx'), 'utf8');
  const destinationPanel = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardDestination.client.tsx'), 'utf8');
  const exportPanel = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardExport.client.tsx'), 'utf8');
  assert.match(videoPanel, /<StoryboardDestination/);
  assert.match(exportPanel, /<StoryboardDestination/);
  assert.match(destinationPanel, /STORYBOARD_DESTINATIONS/);
  assert.match(destinationPanel, /supportsStoryboardResolution/);
  assert.doesNotMatch(exportPanel, /runVideoGeneration|api\/generate/);
  assert.match(transferSource, /replaceStoryboardJob/);
  assert.doesNotMatch(configSource, /STORYBOARD_TARGET_LOGOS/);
  assert.match(configSource, /maxCount:\s*STORYBOARD_REFERENCE_SLOT_COUNT/);
  assert.match(configSource, /STORYBOARD_REFERENCE_FIELD/);
  assert.match(configSource, /STORYBOARD_REFERENCE_ENGINE/);
  assert.doesNotMatch(configSource, /useState|useEffect|authFetch|localStorage/);
  assert.match(klingStorageSource, /KLING_FIRST_FRAME_STORAGE_KEY/);
  assert.match(klingStorageSource, /readStoredKlingFirstFrames/);
  assert.match(klingStorageSource, /writeStoredKlingFirstFrame/);
  assert.match(klingStorageSource, /getStoredKlingFirstFrame/);
  assert.match(klingStorageSource, /buildKlingFirstFrameFromRecentOutput/);
  assert.doesNotMatch(workspaceSource, /maxvideoai\.storyboard\.klingFirstFrames\.v1/);
  assert.doesNotMatch(workspaceSource, /window\.localStorage|JSON\.parse/);
  assert.doesNotMatch(workspaceSource, /const STYLE_OPTIONS|const TARGET_OPTIONS/);
  assert.doesNotMatch(workspaceSource, /const STORYBOARD_REFERENCE_FIELD|const STORYBOARD_REFERENCE_ENGINE/);
  assert.match(workspaceSource, /STORYBOARD_SOURCE/);
  assert.match(workspaceSource, /STORYBOARD_EDIT_SOURCE/);
  assert.match(workspaceSource, /source:\s*edit \? STORYBOARD_EDIT_SOURCE : STORYBOARD_SOURCE/);
  assert.match(workspaceSource, /source:\s*STORYBOARD_SOURCE/);
  assert.match(pricingHookSource, /authFetch\('\/api\/images\/estimate'/);
  assert.match(pricingHookSource, /STORYBOARD_SOURCE/);
  assert.match(pricingHookSource, /STORYBOARD_EDIT_SOURCE/);
  assert.match(pricingHookSource, /metadata:\s*\{ storyboard:\s*\{ role: 'board', targetModel \} \}/);
  assert.match(pricingHookSource, /referenceImageCount,/);
  assert.match(workspaceSource, /getStoryboardKlingFirstFrameJobId\(storyboardJobId\)/);
  assert.doesNotMatch(pricingHookSource, /resolveStoryboardVisiblePrice|klingFirstFramePrice/);
  assert.match(pricingHookSource, /getStoryboardOutputConfig/);
  assert.match(pricingHookSource, /getStoryboardEditOutputConfig/);
  assert.doesNotMatch(workspaceSource, /authFetch\('\/api\/images\/estimate'/);
  assert.doesNotMatch(workspaceSource, /const \[tierPrices|const \[editPrice/);
  assert.doesNotMatch(pricingHookSource, /pricePer|fallbackPrice|hardcodedPrice/);
  assert.match(workspaceSource, /storyboardTier/);
  assert.match(workspaceSource, /storyboardOrientation/);
  assert.match(workspaceSource, /setStoryboardOrientation/);
  assert.match(workspaceSource, /previewingTemplate/);
  assert.match(workspaceSource, /setPreviewingTemplate/);
  assert.match(workspaceSource, /editRate\(panels\?\.length \?\? 0\)/);
  assert.match(workspaceSource, /rate\.selection && \{ render: 'selection'/);
  assert.match(pricingHookSource, /storyboardRetouchLayout/);
  assert.match(workspaceSource, /lengthPresetId/);
  assert.match(workspaceSource, /visualNotes/);
  assert.match(workspaceSource, /getStoryboardTemplateSize\(storyboardOrientation, brief\.layout, frameCount\)/);
  assert.match(pricingHookSource, /getStoryboardTemplateSize\(storyboardOrientation, layout, frameCount\)/);
  assert.doesNotMatch(workspaceSource, /recognizablePeople/);
  assert.match(workspaceSource, /handleBundleChange/);
  assert.doesNotMatch(workspaceSource, /targetExperimentalLabel/);
  assert.doesNotMatch(workspaceSource, /getTierMeta/);
  assert.match(workspaceSource, /getStoryboardOutputConfig/);
  assert.match(pricingHookSource, /getStoryboardEditOutputConfig/);
  assert.match(workspaceSource, /getAbsoluteStoryboardTemplateUrl/);
  assert.match(templatesSource, /getStoryboardTemplatePath/);
  assert.match(workspaceSource, /useStoryboardRecentOutputs/);
  assert.match(workspaceSource, /buildStoryboardShotPlan/);
  assert.match(workspaceSource, /const shotPlan = useMemo/);
  assert.match(workspaceSource, /StoryboardResultPanel/);
  assert.match(workspaceSource, /useStoryboardBrief/);
  assert.match(workspaceSource, /recentOutputs/);
  assert.match(workspaceSource, /selectedRecentOutput/);
  assert.match(workspaceSource, /handleSelectRecentOutput/);
  assert.match(workspaceSource, /function showTemplatePreview/);
  assert.match(workspaceSource, /function handleLengthPresetSelect/);
  assert.match(workspaceSource, /function handleOrientationSelect/);
  assert.match(workspaceSource, /setLengthPresetId\(presetId\)/);
  assert.match(workspaceSource, /setStoryboardOrientation\(orientation\)/);
  assert.match(workspaceSource, /activeRecentOutputId=\{previewingTemplate \? null : selectedRecentOutput\?\.id \?\? recentOutputs\.find\(row => row\.jobId === selectedImageJobId\)/);
  assert.match(workspaceSource, /StoryboardReferenceLibraryModal/);
  assert.match(configSource, /export \{ STORYBOARD_REFERENCE_SLOT_COUNT \}/);
  assert.match(configSource, /STORYBOARD_REFERENCE_FIELD/);
  assert.match(configSource, /STORYBOARD_REFERENCE_ENGINE/);
  assert.match(workspaceSource, /useStoryboardReferences/);
  assert.match(referencesHookSource, /uploadStoryboardReferenceImage/);
  assert.match(referencesHookSource, /cleanupStoryboardReferenceImage/);
  assert.match(referencesHookSource, /createStoryboardReferenceImageFromLibraryAsset/);
  assert.match(referencesHookSource, /resolveStoryboardReferenceLibrarySlotIndex/);
  assert.match(referencesHookSource, /URL\.createObjectURL/);
  assert.doesNotMatch(workspaceSource, /uploadStoryboardReferenceImage|cleanupStoryboardReferenceImage/);
  assert.doesNotMatch(workspaceSource, /URL\.createObjectURL/);
  assert.doesNotMatch(workspaceSource, /createStoryboardReferenceImageFromLibraryAsset/);
  assert.doesNotMatch(workspaceSource, /resolveStoryboardReferenceLibrarySlotIndex/);
  assert.match(referencesHookSource, /referenceImages/);
  assert.match(workspaceSource, /libraryModal/);
  assert.match(workspaceSource, /openReferenceLibrary/);
  assert.match(workspaceSource, /handleReferenceLibrarySelect/);
  assert.match(workspaceSource, /readyReferenceImages/);
  assert.match(transferSource, /STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY/);
  assert.match(transferSource, /buildStoryboardGeneratorHandoff/);
  assert.match(transferSource, /buildStoryboardGeneratorHandoffUrl/);
  assert.match(workspaceSource, /buildKlingStoryboardFirstFramePrompt/);
  assert.match(workspaceSource, /klingFirstFrame/);
  assert.match(workspaceSource, /buildKlingFirstFrameFromRecentOutput/);
  assert.match(workspaceSource, /role: 'kling_first_frame'/);
  assert.match(workspaceSource, /parentJobId:\s*storyboardJobId/);
  assert.match(transferSource, /openingOnly \|\| getStoryboardDestination\(destination\)\?\.opening\) \? selectedKlingFirstFrame/);
  assert.match(transferSource, /startFrameImageUrl/);
  assert.match(generatorHandoffSource, /start_image_url/);
  assert.match(generatorHandoffSource, /startFrameFieldId:\s*startFrameImageUrl \? 'image_url' : null/);
  assert.match(workspaceStoryboardHandoffSource, /buildStoryboardStartFrameAsset/);
  assert.match(workspaceSource, /applySelectedImageToGenerator/);
  assert.match(workspaceSource, /selectedRecentOutput \? selectedRecentOutput\.storyboard : snapshot/);
  assert.match(transferSource, /targetModel: openingOnly \? STORYBOARD_OPENING_DESTINATION\.id : destination/);
  assert.match(transferSource, /\.\.\.selectedBoard/);
  assert.match(workspaceSource, /onApplyToGenerator=\{applySelectedImageToGenerator\}/);
  assert.match(workspaceSource, /edit \? storyboardRevisionPrompt[\s\S]+templateReference:\s*true/);
  assert.match(workspaceSource, /orientation:\s*storyboardOrientation/);
  assert.match(workspaceSource, /mode:\s*'i2i'/);
  assert.match(firstFrameSource, /Create one clean full-frame opening image/);
  assert.match(firstFrameSource, /Use the storyboard board reference to extract Panel 1/);
  assert.match(workspaceSource, /imageUrls:\s*sourceImages\.map\(\(image\) => image\.url\)/);
  assert.match(workspaceSource, /referenceImageSizes:\s*sourceImages\.map/);
  assert.match(workspaceSource, /const outputConfig = edit \? editOutputConfig : tierConfig/);
  assert.match(workspaceSource, /customImageSize:\s*outputConfig\.customImageSize/);
  assert.match(referencesHookSource, /copy\.referenceImageLabel/);
  assert.match(referencesHookSource, /copy\.referenceImageBody/);
  assert.match(workspaceSource, /dialogue/);
  assert.match(workspaceSource, /Save to Storyboard library/);
  assert.doesNotMatch(workspaceSource, /promptField/);
  assert.match(promptSource, /buildStoryboardPrompt/);
  assert.match(promptSource, /STORYBOARD_PANEL_METADATA_FIELDS/);
  assert.match(promptSource, /STORYBOARD_THUMBNAIL_ASPECT_LABELS/);
  assert.match(promptSource, /shotPlan/);
  assert.match(promptSource, /Panel \$\{shot\.panel\}/);
  assert.match(promptSource, /Metadata rows: Shot type:/);
  assert.match(promptSource, /dialogue/);
  assert.match(promptSource, /Dialogue\/audio direction/);
  assert.match(promptSource, /visualNotes/);
  assert.match(promptSource, /Scene notes and constraints/);
  assert.match(promptSource, /templateReference/);
  assert.match(promptSource, /blank \$\{orientation\} storyboard structure template/);
  assert.match(promptSource, /metadata rows below each thumbnail/);
  assert.match(promptSource, /Under every thumbnail, fill exactly these metadata rows/);
  assert.match(promptSource, /no captions inside thumbnails/);
  assert.match(promptSource, /Portrait 9:16/);
  assert.match(promptSource, /Landscape 16:9/);
  assert.match(promptSource, /referenceImageCount/);
  assert.match(promptSource, /uploaded reference images/);
  assert.doesNotMatch(promptSource, /non-identifiable|no real people/);
  assert.match(promptSource, /Kling/);
  assert.doesNotMatch(promptSource, /Kling experimental/);
  assert.match(promptSource, /durationSec/);
  assert.match(targetSource, /storyboardLaunchOptions/);
  assert.match(targetSource, /getStoryboardDestination/);
  assert.match(referenceImageSource, /prepareImageFileForUpload/);
  assert.match(referenceImageSource, /\/api\/uploads\/image/);
  assert.match(referenceImageSource, /cleanupStoryboardReferenceImage/);
  assert.match(referenceLibrarySource, /CLOSED_STORYBOARD_LIBRARY_MODAL/);
  assert.match(referenceLibrarySource, /resolveStoryboardReferenceLibrarySlotIndex/);
  assert.match(referenceLibrarySource, /createStoryboardReferenceImageFromLibraryAsset/);
  assert.match(templatesSource, /STORYBOARD_LENGTH_PRESETS/);
  assert.match(templatesSource, /StoryboardTier = 'hd' \| '4k' \| 'ultra'/);
  assert.match(templatesSource, /STORYBOARD_TIER_OPTIONS: StoryboardTier\[\] = \['hd', '4k', 'ultra'\]/);
  assert.match(templatesSource, /DEFAULT_STORYBOARD_TIER: StoryboardTier = '4k'/);
  assert.match(workspaceSource, /useState<StoryboardTier>\(DEFAULT_STORYBOARD_TIER\)/);
  assert.match(templatesSource, /StoryboardOrientation/);
  assert.match(templatesSource, /STORYBOARD_ORIENTATION_OPTIONS/);
  assert.match(templatesSource, /STORYBOARD_PANEL_METADATA_FIELDS/);
  assert.match(templatesSource, /Shot type/);
  assert.match(templatesSource, /Camera/);
  assert.match(templatesSource, /Action/);
  assert.match(templatesSource, /Dialogue/);
  assert.match(templatesSource, /STORYBOARD_THUMBNAIL_ASPECT_LABELS/);
  assert.match(templatesSource, /STORYBOARD_TEMPLATE_SIZES/);
  assert.match(templatesSource, /STORYBOARD_OUTPUT_CONFIG/);
  assert.match(templatesSource, /STORYBOARD_EDIT_OUTPUT_CONFIG/);
  assert.match(templatesSource, /resolution: 'auto'/);
  assert.match(templatesSource, /quality: 'medium'/);
  assert.match(templatesSource, /quality: 'high'/);
  assert.match(templatesSource, /getStoryboardOutputConfig/);
  assert.match(templatesSource, /getStoryboardEditOutputConfig/);
  assert.match(templatesSource, /storyboard-template-4\.png/);
  assert.match(templatesSource, /storyboard-template-6\.png/);
  assert.match(templatesSource, /storyboard-template-8\.png/);
  assert.match(templatesSource, /storyboard-template\$\{orientationSegment\}-\$\{normalizedFrameCount\}\.png/);
  assert.match(templatesSource, /getAbsoluteStoryboardTemplateUrl/);
  assert.match(generatorHandoffSource, /buildStoryboardGeneratorHandoff/);
  assert.match(generatorHandoffSource, /extractStoryboardGeneratorDraftFromPrompt/);
  assert.match(generatorHandoffSource, /engineId:\s*StoryboardVideoTarget\['id'\]/);
  assert.match(generatorHandoffSource, /referenceFieldId:\s*destination\.field/);
  assert.match(generatorHandoffSource, /Follow the uploaded storyboard reference image/);
  assert.match(generatorHandoffSource, /Do not reproduce storyboard labels/);
  assert.match(generatorHandoffSource, /\/app\?/);
  assert.match(workspaceStoryboardHandoffSource, /buildWorkspaceStoryboardHandoffState/);
  assert.match(workspaceStoryboardHandoffSource, /coerceFormState/);
  assert.match(workspaceStoryboardHandoffSource, /\[handoff\.referenceFieldId\]/);
  assert.match(workspaceVideoSettingsHookSource, /parseStoryboardGeneratorHandoff/);
  assert.match(workspaceVideoSettingsHookSource, /buildWorkspaceStoryboardHandoffState/);
  assert.match(workspaceVideoSettingsHookSource, /searchString\.includes\('storyboard=1'\)/);
  assert.match(workspaceVideoSettingsHookSource, /setInputAssets/);
  assert.match(workspaceVideoSettingsHookSource, /params\.delete\('storyboard'\)/);
  assert.match(recentOutputsHookSource, /\/api\/media-library\/recent-outputs\?limit=18&kind=image&surface=storyboard/);
  assert.match(recentOutputsHookSource, /authFetch/);
  assert.match(recentOutputsHookSource, /storyboard\?:/);
  assert.match(recentOutputsHookSource, /klingFirstFrame\?:/);
  assert.match(recentOutputsRouteSource, /listStoryboardKlingFirstFrameOutputs/);
  assert.match(recentOutputsRouteSource, /klingFirstFrame:/);
  assert.match(jobOutputsServerSource, /listStoryboardKlingFirstFrameOutputs/);
  assert.match(jobOutputsServerSource, /storyboard_kling_first_frame_%/);
  assert.match(jobOutputsServerSource, /parentJobId/);
  assert.match(shotPlanSource, /buildStoryboardShotPlan/);
  assert.match(shotPlanSource, /StoryboardShotPlan/);
  assert.match(shotMapSource, /StoryboardDialogue/);
  const cut = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_lib/storyboard-cut.ts'), 'utf8');
  assert.match(cut, /shot\.dialogueBeat/);
  assert.match(workspaceSource, /storyboardImagePrompt\(plan\)/);
  assert.match(workspaceSource, /prompt, storyboardScript,/);
  assert.match(shotMapSource, /shot\.direction/);
  assert.match(shotMapSource, /onChange\(index/);
  assert.match(resultPanelSource, /StoryboardRecentRail/);
  assert.match(resultPanelSource, /StoryboardOrientation/);
  assert.match(resultPanelSource, /orientation === 'portrait'/);
  assert.match(resultPanelSource, /StoryboardPanelEditor/);
  const panelEditor = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardPanelEditor.client.tsx'), 'utf8');
  const stage = readFileSync(join(root, 'frontend/src/components/tools/storyboard/_components/StoryboardStage.client.tsx'), 'utf8');
  assert.match(stage, /output\?\.width/);
  assert.match(stage, /storyboardGrid\(count, portrait\)/);
  assert.match(stage, /<StoryboardTiming/);
  assert.match(resultPanelSource, /StoryboardStage/);
  assert.match(resultPanelSource, /useStoryboardUndo/);
  assert.match(panelEditor, /selectedShotEdits/);
  assert.match(panelEditor, /onApply\(panels, script.cuts, changes\)/);
  assert.match(resultPanelSource, /onSelectRecentOutput/);
  assert.match(resultPanelSource, /StoryboardShotMap/);
  assert.match(resultPanelSource, /onApplyEdit/);
  assert.match(resultPanelSource, /onApplyToGenerator/);
  assert.match(resultPanelSource, /<StoryboardVideoPrompt/);
  assert.match(videoPanel, /onExport/);
  assert.match(exportPanel, /await save\.save\(savedScript\)/);
  assert.match(exportPanel, /copy\.applyToGenerator/);
  assert.match(resultPanelSource, /props.onApplyToGenerator\(cut\.attached, cut\.firstOnly, cut\.prompt, cut\.generateAudio, cut\.resolution\)/);
  assert.match(resultPanelSource, /klingFirstFrame/);
  assert.match(destinationPanel, /copy\.klingFirstFrameTitle/);
  assert.match(resultPanelSource, /editPriceLabel/);
  assert.match(recentRailSource, /export function StoryboardRecentRail/);
  assert.match(recentRailSource, /onSelect\(output\)/);
  assert.match(referenceLibraryModalSource, /ImageLibraryModal/);
  assert.match(referenceLibraryModalSource, /STORYBOARD_REFERENCE_SUPPORTED_FORMATS/);
});

test('launch options keep video choice independent of the legacy image bundle', async () => {
  const { storyboardLaunchOptions } = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-target.ts');
  assert.deepEqual(storyboardLaunchOptions(''), { bundle: 'seedance', destination: 'seedance-2-6', example: false });
  assert.deepEqual(storyboardLaunchOptions('?target=kling'), { bundle: 'kling', destination: 'kling-o3-pro', example: false });
  assert.deepEqual(storyboardLaunchOptions('?target=kling-v4&example=high-tide'), { bundle: 'seedance', destination: 'kling-v4', example: true });
  assert.deepEqual(storyboardLaunchOptions('?example=high-tide&revision=rescue&orientation=portrait'), {
    bundle: 'seedance', destination: 'seedance-2-6', example: true, rescue: true, portrait: true,
  });
  assert.deepEqual(storyboardLaunchOptions('?job=user-board&example=high-tide&revision=rescue&orientation=portrait'), {
    bundle: 'seedance', destination: 'seedance-2-6', example: false, jobId: 'user-board',
  });
  assert.equal(storyboardLaunchOptions('?target=happywan').destination, 'happywan');
  assert.equal(storyboardLaunchOptions('?target=arbitrary').destination, 'seedance-2-6');
});

test('storyboard prompt carries dialogue into metadata rows without drawing thumbnail captions', async () => {
  const module = await import('../frontend/src/components/tools/storyboard/_lib/storyboard-prompt.ts');
  const prompt = module.buildStoryboardPrompt({
    subject: 'A chef presenting a product on a clean kitchen counter',
    action: 'Hands reveal the package, then point to the texture',
    dialogue: 'Chef: This sauce keeps the same rich texture.\\nVoiceover: Ready in thirty seconds.',
    style: 'realistic',
    targetModel: 'kling',
    orientation: 'portrait',
    durationSec: 10,
    frameCount: 6,
  });

  assert.match(prompt, /Portrait 9:16/);
  assert.match(prompt, /Dialogue\/audio direction:/);
  assert.match(prompt, /Under every thumbnail, fill exactly these metadata rows/);
  assert.match(prompt, /Chef: This sauce keeps the same rich texture/);
  assert.match(prompt, /Voiceover: Ready in thirty seconds/);
  assert.match(prompt, /Dialogue metadata row/);
  assert.match(prompt, /no captions inside thumbnails/);
});

test('video prompt keeps Storyboard in its dedicated tools workspace', () => {
  const composerSource = readFileSync(videoComposerSurfacePath, 'utf8');

  assert.doesNotMatch(composerSource, /storyboard-launch|StoryboardLaunchModal|storyboardLaunchAction/);
  assert.match(composerSource, /buildComposerPromotedActions/);
  assert.equal(existsSync(storyboardRoutePath), true);
  assert.equal(existsSync(storyboardWorkspacePath), true);
});
