'use client';

import { useStoryboardReview } from './storyboard/_hooks/useStoryboardReview';
import { useStoryboardVideoTransfer } from './storyboard/_hooks/useStoryboardVideoTransfer';
import { useMemo, useState } from 'react';
import { linkedStoryboardSequence, validBoardJobId, type StoryboardOperation } from '@/lib/storyboard-sequence';
import { isGridCount } from '@/lib/storyboard-grid';
import { StoryboardLoadingShell, StoryboardWorkspaceShell } from './storyboard/_components/StoryboardWorkspaceShell';
import { FEATURES } from '@/content/feature-flags';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { hideJob, runImageGeneration, saveImageToLibrary } from '@/lib/api';
import { suggestDownloadFilename, triggerAppDownload } from '@/lib/download';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { STORYBOARD_EDIT_SOURCE, STORYBOARD_IMAGE_ENGINE_ID, STORYBOARD_SOURCE, getStoryboardKlingFirstFrameJobId } from '@/lib/storyboard-pricing';
import type { ImageGenerationResponse } from '@/types/image-generation';
import { StoryboardAuthModal } from './storyboard/_components/StoryboardAuthModal';
import { StoryboardReferenceLibraryModal } from './storyboard/_components/StoryboardReferenceLibraryModal';
import { StoryboardResultPanel } from './storyboard/_components/StoryboardResultPanel';
import { StoryboardBuilderPanel } from './storyboard/_components/StoryboardBuilderPanel';
import { useStoryboardReferences } from './storyboard/_hooks/useStoryboardReferences';
import { useStoryboardAccountScope } from './storyboard/_hooks/useStoryboardAccountScope';
import { useStoryboardPricing } from './storyboard/_hooks/useStoryboardPricing';
import { useStoryboardRecentOutputs, type StoryboardRecentOutput } from './storyboard/_hooks/useStoryboardRecentOutputs';
import { resolveStoryboardWorkspaceCopy } from './storyboard/_lib/storyboard-workspace-copy';
import { buildKlingStoryboardFirstFramePrompt } from './storyboard/_lib/storyboard-first-frame';
import { resolveStoryboardImageSubmission } from './storyboard/_lib/storyboard-image-submission';
import { buildKlingFirstFrameFromRecentOutput, getStoredKlingFirstFrame, writeStoredKlingFirstFrame, type KlingFirstFrameState } from './storyboard/_lib/storyboard-kling-first-frame-storage';
import { getStoryboardDestination, DEFAULT_STORYBOARD_DESTINATION, type StoryboardDestinationId } from '@/lib/storyboard-destinations';
import { extractStoryboardGeneratorDraftFromPrompt, type StoryboardGeneratorHandoffDraft } from '@/lib/storyboard-generator-handoff';
import { useStoryboardGuestDraft } from './storyboard/_hooks/useStoryboardGuestDraft';
import { useStoryboardBrief } from './storyboard/_hooks/useStoryboardBrief';
import { storyboardLaunchOptions } from './storyboard/_lib/storyboard-target';
import { canApplyStoryboardEdit, storyboardRevisionPrompt, storyboardSnapshot, type ShotEdits } from './storyboard/_lib/storyboard-revision';
import { buildStoryboardPrompt, type StoryboardTargetModel } from './storyboard/_lib/storyboard-prompt';
import { buildStoryboardShotPlan } from './storyboard/_lib/storyboard-shot-plan';
import { STORYBOARD_REFERENCE_ENGINE } from './storyboard/_lib/storyboard-workspace-config';
import { DEFAULT_STORYBOARD_TIER, getStoryboardTemplateSize, getAbsoluteStoryboardTemplateUrl, getStoryboardOutputConfig, getStoryboardLengthPreset, type StoryboardLengthPresetId, type StoryboardOrientation, type StoryboardTier } from './storyboard/_lib/storyboard-templates';

export default function StoryboardWorkspace() {
  const auth = useRequireAuth({ redirectIfLoggedOut: false });
  if (auth.loading && !auth.user) return <StoryboardLoadingShell />;
  return <OwnedStoryboardWorkspace key={auth.user?.id ?? 'guest'} auth={auth} />;
}

function OwnedStoryboardWorkspace({ auth }: { auth: ReturnType<typeof useRequireAuth> }) {
  const { loading: authLoading, user, session } = auth;
  const captureAccountRequest = useStoryboardAccountScope(session?.access_token ?? null);
  const { locale, t } = useI18n();
  const copy = resolveStoryboardWorkspaceCopy(t('workspace.storyboard'));
  const [launch] = useState(() => storyboardLaunchOptions(typeof window === 'undefined' ? '' : window.location.search));
  const [targetModel, setTargetModel] = useState<StoryboardTargetModel>(launch.bundle);
  const [destination, setDestination] = useState<StoryboardDestinationId>(launch.destination);
  const [snapshot, setSnapshot] = useState<StoryboardGeneratorHandoffDraft | null>(null);
  const [lengthPresetId, setLengthPresetId] = useState<StoryboardLengthPresetId>('medium');
  const [storyboardOrientation, setStoryboardOrientation] = useState<StoryboardOrientation>('landscape');
  const [storyboardTier, setStoryboardTier] = useState<StoryboardTier>(DEFAULT_STORYBOARD_TIER);
  const [editInstruction, setEditInstruction] = useState('');
  const [result, setResult] = useState<ImageGenerationResponse | null>(null);
  const [previewingTemplate, setPreviewingTemplate] = useState(false);
  const [klingFirstFrame, setKlingFirstFrame] = useState<KlingFirstFrameState | null>(null);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedRecentOutput, setSelectedRecentOutput] = useState<StoryboardRecentOutput | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    outputs: recentOutputs,
    loading: recentOutputsLoading,
    refresh: refreshRecentOutputs, older, locate, error: historyError,
  } = useStoryboardRecentOutputs(captureAccountRequest);
  const {
    readyReferenceImages,
    referenceUploading,
    storyboardReferenceField,
    storyboardReferenceAssets,
    libraryModal,
    handleReferenceFile,
    handleRemoveReferenceSlot,
    openReferenceLibrary,
    closeReferenceLibrary,
    handleReferenceLibrarySelect,
  } = useStoryboardReferences({
    authenticated: Boolean(user),
    captureAccountRequest,
    copy,
    onAuthRequired: () => setAuthModalOpen(true),
    onError: setError,
    onFeedbackReset: () => {
      setError(null);
      setMessage(null);
    },
  });

  const lengthPreset = useMemo(() => getStoryboardLengthPreset(lengthPresetId), [lengthPresetId]);
  const durationSec = lengthPreset.durationSec;
  const frameCount = lengthPreset.frameCount;
  const brief = useStoryboardBrief(locale, frameCount, launch.example);
  const { prompt: { subject, action, dialogue, visualNotes }, directions, style } = brief;
  useStoryboardGuestDraft(user?.id, {
    ...brief.draft, length: lengthPresetId, orientation: storyboardOrientation, tier: storyboardTier, bundle: targetModel, destination,
  }, (draft) => {
    brief.restore(draft);
    setLengthPresetId(draft.length);
    setStoryboardOrientation(draft.orientation);
    setStoryboardTier(draft.tier);
    setTargetModel(draft.bundle);
    setDestination(getStoryboardDestination(draft.destination)!.id);
  });
  const [continuation, setContinuation] = useState<{
    source: StoryboardRecentOutput & { jobId: string };
    board: ReturnType<typeof storyboardSnapshot>;
    draft: typeof brief.draft;
    orientation: StoryboardOrientation;
    length: StoryboardLengthPresetId;
  } | null>(null);
  const sceneReferences = continuation ? [continuation.source, ...readyReferenceImages] : readyReferenceImages;
  const overCapacity = sceneReferences.length > 4;
  const generatedImage = result?.images[0] ?? null;
  const selectedRecentImage = selectedRecentOutput ? { url: selectedRecentOutput.url, thumbUrl: selectedRecentOutput.thumbUrl ?? selectedRecentOutput.previewUrl ?? null, width: selectedRecentOutput.width, height: selectedRecentOutput.height, mimeType: selectedRecentOutput.mime } : null;
  const selectedImage = previewingTemplate ? null : selectedRecentImage ?? generatedImage;
  const selectedImageJobId = previewingTemplate ? null : selectedRecentOutput ? selectedRecentOutput.jobId : result?.jobId ?? null;
  const review = useStoryboardReview(selectedImageJobId ?? selectedImage?.url ?? null);
  const selectedBoard = storyboardSnapshot(selectedRecentOutput ? selectedRecentOutput.storyboard : snapshot,
    (selectedImage?.height ?? 0) > (selectedImage?.width ?? 0));
  const { priceUnavailable, editPriceUnavailable, retryPrice, activePrice, editOutputConfig, editPriceLabel, tierConfig, tierPriceLabels, generationPricingSnapshot, editPricingSnapshot } = useStoryboardPricing({
    locale, frameCount, layout: brief.layout, storyboardOrientation, storyboardTier, targetModel, selectedImage, enabled: Boolean(user) && !overCapacity,
    referenceImageCount: 1 + sceneReferences.length,
  });
  const selectedKlingFirstFrame = useMemo(() => {
    if (!selectedImage?.url || previewingTemplate) return null;
    if (selectedRecentOutput) {
      const recentFirstFrame = buildKlingFirstFrameFromRecentOutput(selectedRecentOutput);
      if (recentFirstFrame) return recentFirstFrame;
    }
    if (
      klingFirstFrame?.image?.url &&
      klingFirstFrame.storyboardUrl === selectedImage.url &&
      (!selectedImageJobId || klingFirstFrame.storyboardJobId === selectedImageJobId)
    ) {
      return klingFirstFrame;
    }
    return user ? getStoredKlingFirstFrame(selectedImageJobId, selectedImage.url, undefined, user.id) : null;
  }, [klingFirstFrame, previewingTemplate, selectedImage?.url, selectedImageJobId, selectedRecentOutput, user]);

  const shotPlan = useMemo(
    () =>
      buildStoryboardShotPlan({
        subject,
        directions,
        action,
        dialogue,
        style,
        targetModel,
        durationSec,
        frameCount,
        referenceImageCount: sceneReferences.length,
      }),
    [action, dialogue, directions, durationSec, frameCount, sceneReferences.length, style, subject, targetModel]
  );
  const [miloBlocked, setMiloBlocked] = useState(false);
  const canRun = !overCapacity && !miloBlocked && Boolean(subject.trim()) && !running && !referenceUploading && (!user || Boolean(generationPricingSnapshot));
  const saveLabel = copy.saveToLibrary ?? 'Save to Storyboard library';

  function handleBundleChange(next: StoryboardTargetModel) {
    setTargetModel(next);
    if (next === 'kling' && !getStoryboardDestination(destination)?.opening) setDestination('kling-v4');
    if (next === 'seedance' && getStoryboardDestination(destination)?.opening) setDestination(DEFAULT_STORYBOARD_DESTINATION.id);
  }

  function handleSelectRecentOutput(output: StoryboardRecentOutput) {
    if (continuation) {
      brief.restore(continuation.draft);
      setStoryboardOrientation(continuation.orientation);
      setLengthPresetId(continuation.length);
      setContinuation(null);
    }
    setPreviewingTemplate(false);
    setSelectedRecentOutput(output);
    setEditInstruction('');
    setDestination(review.destinationFor(output.jobId ?? output.url) ?? (output.klingFirstFrame || output.storyboard?.targetModel === 'kling' ? 'kling-v4' : launch.destination));
    setKlingFirstFrame(buildKlingFirstFrameFromRecentOutput(output) ?? (user ? getStoredKlingFirstFrame(output.jobId, output.url, undefined, user.id) : null));
    setError(null);
    setMessage(null);
  }

  function showTemplatePreview() {
    setPreviewingTemplate(true);
    setSelectedRecentOutput(null);
    setKlingFirstFrame(null);
    setEditInstruction('');
    setError(null);
    setMessage(null);
  }

  function handleLengthPresetSelect(presetId: StoryboardLengthPresetId) {
    setLengthPresetId(presetId);
    showTemplatePreview();
  }

  function handleOrientationSelect(orientation: StoryboardOrientation) {
    setStoryboardOrientation(orientation);
    showTemplatePreview();
  }

  const hasBoard = Boolean(selectedBoard.structured && validBoardJobId(selectedImageJobId) && isGridCount(selectedBoard.frameCount));
  function startNextBoard() {
    if (!selectedImage?.url || !hasBoard || !selectedImageJobId || !user || running) return;
    const source = selectedRecentOutput ?? recentOutputs.find(row => row.jobId === selectedImageJobId) ?? {
      id: selectedImageJobId, jobId: selectedImageJobId, url: selectedImage.url, thumbUrl: selectedImage.thumbUrl ?? null,
      previewUrl: null, width: selectedImage.width ?? null, height: selectedImage.height ?? null, mime: 'image/png',
      createdAt: null, isSaved: false, storyboard: snapshot,
    };
    setContinuation({ source: { ...source, jobId: selectedImageJobId }, board: selectedBoard, draft: brief.draft,
      orientation: storyboardOrientation, length: lengthPresetId });
    brief.startNext(selectedBoard.layout);
    setStoryboardOrientation(selectedBoard.orientation);
    setLengthPresetId(selectedBoard.frameCount === 8 ? 'long' : selectedBoard.frameCount === 4 ? 'short' : 'medium');
    showTemplatePreview();
    window.requestAnimationFrame?.(() => document.getElementById('storyboard-scene')?.focus());
  }

  async function runStoryboard(edit = false, panels?: number[], videoCuts?: number[], edits?: ShotEdits) {
    const request = captureAccountRequest();
    if (!user || !request) {
      setAuthModalOpen(true);
      return;
    }
    if (!edit && (miloBlocked || overCapacity)) return;
    if (panels && (!edit || !hasBoard || !panels.length)) return;
    if (!edit && !subject.trim()) {
      setError(copy.missingSubject);
      return;
    }
    if (edit && (!selectedImage?.url || !canApplyStoryboardEdit(editInstruction, panels, edits))) return;
    const displayedPricing = edit ? editPricingSnapshot : generationPricingSnapshot;
    if (!displayedPricing) return;

    setRunning(true);
    setError(null);
    setMessage(null);
    try {
      const templateReference = {
        url: getAbsoluteStoryboardTemplateUrl(frameCount, storyboardOrientation, window.location.origin, brief.layout),
        ...getStoryboardTemplateSize(storyboardOrientation, brief.layout, frameCount),
      };
      const operation: StoryboardOperation | undefined = edit
        ? hasBoard && selectedImageJobId ? { kind: 'edit', parentJobId: selectedImageJobId, ...(panels ? { panels } : {}) } : undefined
        : continuation ? { kind: 'continue', parentJobId: continuation.source.jobId } : undefined;
      const sourceImages = edit && selectedImage ? [selectedImage] : [templateReference, ...sceneReferences];
      const outputConfig = edit ? editOutputConfig : tierConfig;
      const prompt = edit ? storyboardRevisionPrompt({ ...selectedBoard, cuts: videoCuts ?? selectedBoard.cuts }, editInstruction, panels, edits) : buildStoryboardPrompt({
        subject,
        action,
        dialogue,
        visualNotes,
        style,
        targetModel,
        orientation: storyboardOrientation,
        durationSec,
        frameCount,
        templateReference: true,
        layout: brief.layout, cuts: brief.cuts,
        continuation: continuation ? {
          frameCount: continuation.board.frameCount, subject: continuation.board.subject,
          lastDirection: continuation.board.directions.at(-1) || continuation.board.plannedFraming?.[continuation.board.frameCount - 1],
        } : undefined,
        referenceImageCount: sceneReferences.length,
        shotPlan,
      });
      const jobId = `storyboard_${crypto.randomUUID()}`;
      const response = await resolveStoryboardImageSubmission(runImageGeneration({
        jobId,
        engineId: STORYBOARD_IMAGE_ENGINE_ID,
        mode: 'i2i',
        prompt,
        numImages: 1,
        imageUrls: sourceImages.map((image) => image.url),
        referenceImageSizes: sourceImages.map((image) => ({ width: image.width ?? null, height: image.height ?? null })),
        resolution: outputConfig.resolution,
        customImageSize: outputConfig.customImageSize,
        quality: outputConfig.quality,
        outputFormat: 'png',
        source: edit ? STORYBOARD_EDIT_SOURCE : STORYBOARD_SOURCE,
        ...(operation ? { storyboardOperation: operation } : {}),
        metadata: edit ? undefined : { storyboard: { role: 'board', targetModel } },
      }, displayedPricing, request), jobId, captureAccountRequest, copy.generationFailed);
      if (!request.isCurrent()) return;
      const storyboardImage = response.images[0];
      if (!storyboardImage?.url) throw new Error(copy.generationFailed);
      setResult({ ...response, jobId: response.jobId ?? jobId });
      window.requestAnimationFrame?.(() => {
        if (request.isCurrent() && window.matchMedia?.('(max-width: 1023px)').matches) {
          document.getElementById('storyboard-render')?.scrollIntoView?.({ block: 'start' });
        }
      });
      const parent = continuation?.board ?? selectedBoard;
      const sequence = operation ? linkedStoryboardSequence(operation, parent.durationSec, parent.sequence) : undefined;
      setSnapshot({ ...extractStoryboardGeneratorDraftFromPrompt(prompt), ...(sequence ? { sequence } : {}) });
      setContinuation(null);
      if (!edit && targetModel === 'kling' && !getStoryboardDestination(destination)?.opening) setDestination('kling-v4');
      setPreviewingTemplate(false);
      setSelectedRecentOutput(null);
      setKlingFirstFrame(null);

      if (!edit && targetModel === 'kling') {
        const firstFrameConfig = getStoryboardOutputConfig('hd', storyboardOrientation);
        const storyboardJobId = response.jobId ?? jobId;
        const firstFrameJobId = getStoryboardKlingFirstFrameJobId(storyboardJobId);
        const firstFrameSourceImages = [storyboardImage, ...sceneReferences];
        const firstFrameRequest = captureAccountRequest();
        if (!request.isCurrent() || !firstFrameRequest) return;
        const firstFrameResponse = await resolveStoryboardImageSubmission(runImageGeneration({
          jobId: firstFrameJobId,
          engineId: STORYBOARD_IMAGE_ENGINE_ID,
          mode: 'i2i',
          prompt: buildKlingStoryboardFirstFramePrompt({
            subject,
            action,
            dialogue,
            visualNotes,
            style,
            orientation: storyboardOrientation,
            durationSec,
            frameCount,
            shotPlan,
            referenceImageCount: sceneReferences.length,
          }),
          numImages: 1,
          imageUrls: firstFrameSourceImages.map((image) => image.url),
          referenceImageSizes: firstFrameSourceImages.map((image) => ({
            width: image.width ?? null,
            height: image.height ?? null,
          })),
          resolution: firstFrameConfig.resolution,
          customImageSize: firstFrameConfig.customImageSize,
          quality: firstFrameConfig.quality,
          outputFormat: 'png',
          source: STORYBOARD_SOURCE,
          metadata: {
            storyboard: {
              role: 'kling_first_frame',
              parentJobId: storyboardJobId,
              targetModel: 'kling',
            },
          },
        }, response.pricing, firstFrameRequest), firstFrameJobId, captureAccountRequest, copy.generationFailed);
        if (!request.isCurrent()) return;
        const firstFrameImage = firstFrameResponse.images[0] ?? null;
        if (!firstFrameImage?.url) {
          throw new Error(copy.generationFailed);
        }
        const nextFirstFrame: KlingFirstFrameState = {
          storyboardJobId,
          storyboardUrl: storyboardImage.url,
          image: firstFrameImage,
          jobId: firstFrameResponse.jobId ?? firstFrameJobId,
        };
        setKlingFirstFrame(nextFirstFrame);
        writeStoredKlingFirstFrame(nextFirstFrame, undefined, user.id);
        const hideRequest = captureAccountRequest();
        if (firstFrameResponse.jobId && request.isCurrent() && hideRequest) {
          await hideJob(firstFrameResponse.jobId, hideRequest).catch(() => undefined);
        }
      }
      if (!request.isCurrent()) return;
      setMessage(`${copy.outputTitle} · ${edit ? editPriceLabel : activePrice}`);
      if (edit) setEditInstruction('');
      void refreshRecentOutputs();
    } catch (runError) {
      if (request.isCurrent()) {
        setError(runError instanceof Error ? runError.message : copy.generationFailed);
        void refreshRecentOutputs();
      }
    } finally {
      if (request.isCurrent()) setRunning(false);
    }
  }

  async function saveSelectedImage() {
    if (!selectedImage?.url) return;
    const request = captureAccountRequest();
    if (!user || !request) {
      setAuthModalOpen(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveImageToLibrary({
        url: selectedImage.url,
        jobId: selectedImageJobId,
        label: copy.outputTitle,
        source: STORYBOARD_SOURCE,
      }, request);
      if (request.isCurrent()) setMessage(copy.savedToLibrary);
    } catch (saveError) {
      if (request.isCurrent()) setError(saveError instanceof Error ? saveError.message : copy.generationFailed);
    } finally {
      if (request.isCurrent()) setSaving(false);
    }
  }

  const { applySelectedImageToGenerator, boardRef, openingRef } = useStoryboardVideoTransfer({
    owner: user?.id, captureAccountRequest, selectedBoard, selectedImage, selectedImageJobId, selectedRecentOutput,
    recentOutputs, selectedKlingFirstFrame, destination, onFailure: () => setError(copy.handoffFailed),
  });

  if (authLoading) return <StoryboardLoadingShell />;

  return (
    <StoryboardWorkspaceShell copy={copy} locale={locale} modals={<>
      {authModalOpen ? <StoryboardAuthModal locale={locale} copy={copy} example={brief.usingExample} onClose={() => setAuthModalOpen(false)} /> : null}
      <StoryboardReferenceLibraryModal
        libraryModal={libraryModal}
        onClose={closeReferenceLibrary}
        onSelect={handleReferenceLibrarySelect}
        toolsEnabled={FEATURES.workflows.toolsSection}
      />
    </>}>
        <StoryboardBuilderPanel
          copy={copy}
          continuing={Boolean(continuation)} overCapacity={overCapacity} prompt={brief.prompt}
          references={{ field: storyboardReferenceField, engine: STORYBOARD_REFERENCE_ENGINE, assets: storyboardReferenceAssets, onFile: handleReferenceFile, onRemove: handleRemoveReferenceSlot, onOpenLibrary: openReferenceLibrary, onError: setError }}
          target={{ targetModel, style, onTargetChange: handleBundleChange, onStyleChange: brief.setStyle }}
          output={{ layout: brief.layout, onLayoutChange: brief.setLayout, storyboardOrientation, lengthPresetId, storyboardTier, tierPriceLabels, onOrientationSelect: handleOrientationSelect, onLengthPresetSelect: handleLengthPresetSelect, onTierChange: setStoryboardTier }}
          submission={{ activePrice, signedIn: Boolean(user), priceUnavailable, retryPrice, canRun, running, error, message, onGenerate: () => void runStoryboard(false) }}
        />

      <StoryboardResultPanel
        activeRecentOutputId={previewingTemplate ? null : selectedRecentOutput?.id ?? recentOutputs.find(row => row.jobId === selectedImageJobId)?.id ?? null}
        activeJobId={selectedImageJobId} review={review}
        onLocate={jobId => void locate(jobId, handleSelectRecentOutput)} onOlder={older} historyError={Boolean(historyError)}
        onContinue={hasBoard ? startNextBoard : undefined}
        previous={continuation?.source}
        onCancelContinue={() => { if (continuation) handleSelectRecentOutput(continuation.source); }}
        copy={copy}
        milo={{ owner: user?.id, locale, onSignIn: () => setAuthModalOpen(true),
          onPlanBlocked: setMiloBlocked, onDirections: brief.setDirections, config: tierConfig,
          scene: { scene: subject, action, dialogue, style, notes: visualNotes, preceding: Boolean(continuation),
            board: continuation ? (continuation.board.sequence?.number ?? 1) + 1 : 1 },
          inputs: sceneReferences, boardRef, openingRef }}
        durationSec={selectedImage ? selectedBoard.durationSec : durationSec}
        board={selectedBoard}
        layout={brief.layout}
        editInstruction={editInstruction}
        editPriceLabel={editPriceLabel}
        editPricingReady={Boolean(editPricingSnapshot)}
        frameCount={selectedImage ? selectedBoard.frameCount : frameCount}
        orientation={selectedImage ? selectedBoard.orientation : storyboardOrientation}
        onApplyEdit={(panels, cuts, edits) => void runStoryboard(true, panels, cuts, edits)}
        onApplyToGenerator={applySelectedImageToGenerator}
        onDownload={() =>
          selectedImage && triggerAppDownload(selectedImage.url, suggestDownloadFilename(selectedImage.url, 'storyboard-reference'))
        }
        onEditInstructionChange={setEditInstruction}
        onSave={() => void saveSelectedImage()}
        onSelectRecentOutput={handleSelectRecentOutput}
        recentOutputs={recentOutputs}
        recentOutputsLoading={recentOutputsLoading}
        running={running}
        saveLabel={saveLabel}
        saving={saving}
        selectedImage={selectedImage}
        klingFirstFrame={selectedKlingFirstFrame?.image ?? null}
        canSendOpening={Boolean(selectedKlingFirstFrame?.jobId || selectedKlingFirstFrame?.ref)}
        destination={destination}
        onDestinationChange={value => { setDestination(value); review.change({ destination: value }); }}
        editPriceUnavailable={editPriceUnavailable}
        retryPrice={retryPrice}
        example={brief.example}
        usingExample={brief.usingExample}
        onToggleExample={brief.toggleExample}
        plan={shotPlan}
        cuts={brief.cuts} onCutsChange={brief.setCuts} onDirectionChange={brief.setDirection}
        onShowExample={showTemplatePreview}
      />
    </StoryboardWorkspaceShell>
  );
}
