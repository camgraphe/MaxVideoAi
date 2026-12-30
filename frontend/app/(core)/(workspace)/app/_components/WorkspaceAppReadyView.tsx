'use client';

import { useSeedanceDraftWorkflow } from '../_hooks/useSeedanceDraftWorkflow';
import { SeedanceDraftFinalAction } from '@/components/library/SeedanceDraftFinalAction.client';
import { KlingDraftActions, KlingDraftContext } from '@/components/library/KlingDraftActions.client';
import { useWorkspaceKlingDrafts } from '../_hooks/useWorkspaceKlingDrafts';
import { Button } from '@/components/ui/Button';
import { useMemo } from 'react';
import { useSeedanceDraftLocalPreview } from '../_hooks/useSeedanceDraftLocalPreview';
import { SeedanceDraftLocalPreviewResult } from './SeedanceDraftLocalPreviewResult.client';
import dynamic from 'next/dynamic';
import type { useWorkspaceDraftHydration } from '../_hooks/useWorkspaceDraftHydration';
import { WorkspaceActiveDraftStatus } from './WorkspaceActiveDraftStatus';
import { useWorkspaceModelReview } from '../_hooks/useWorkspaceModelReview';
import { WorkspaceModelReviewCommands } from './WorkspaceModelReviewCommands';
import { useWorkspaceModelPicker } from '../_hooks/useWorkspaceModelPicker';
import { WorkspaceAppShell } from './WorkspaceAppShell';
import { WorkspaceRecentReferences } from './WorkspaceRecentReferences.client';
import { getKlingO3AssetState, supportsKlingO3VideoToVideo } from '../_lib/kling-o3-unified-workflow';
import { WorkspaceComposerSurface } from './WorkspaceComposerSurface';
import { useWorkspaceRecoveryReview } from '../_hooks/useWorkspaceRecoveryReview';
import { recoveryPreview } from '../_lib/workspace-create-recovery';
import { WorkspaceRuntimeModals } from './WorkspaceRuntimeModals';
import type { useWorkspaceAppBootstrap } from '../_hooks/useWorkspaceAppBootstrap';
import type { useWorkspaceAssets } from '../_hooks/useWorkspaceAssets';
import type { useWorkspaceComposerState } from '../_hooks/useWorkspaceComposerState';
import type { useWorkspaceDraftStorage } from '../_hooks/useWorkspaceDraftStorage';
import type { useWorkspaceGalleryActions } from '../_hooks/useWorkspaceGalleryActions';
import type { useWorkspaceGenerationRunner } from '../_hooks/useWorkspaceGenerationRunner';
import type { useWorkspaceInputSchemaState } from '../_hooks/useWorkspaceInputSchemaState';
import type { useWorkspaceJobRefresh } from '../_hooks/useWorkspaceJobRefresh';
import type { useWorkspaceNotice } from '../_hooks/useWorkspaceNotice';
import type { useWorkspacePreviewState } from '../_hooks/useWorkspacePreviewState';
import type { useWorkspacePricingGate } from '../_hooks/useWorkspacePricingGate';
import type { useWorkspaceRenderState } from '../_hooks/useWorkspaceRenderState';
import type { useWorkspaceRouteFormState } from '../_hooks/useWorkspaceRouteFormState';
import { formatWorkspaceTopupPaymentAmount } from '../_lib/workspace-topup';
import { buildPendingGenerations } from '@/lib/pending-generations';
import { prepareSeedanceDraftWorkspaceRequest } from '../_lib/seedance-draft-request';
import { buildLoginHref } from '@/lib/auth-entry-href';

const WorkspaceModelReview = dynamic(() => import('./WorkspaceModelReview.client').then(module => module.WorkspaceModelReview), { ssr: false });

type WorkspaceAppReadyViewProps = {
  localSeedanceDraftPreview?: boolean;
  seedanceDraftWorkflowEnabled?: boolean;
  suspended: boolean;
  settingsReady: boolean;
  activeDraft: ReturnType<typeof useWorkspaceDraftHydration>;
  app: ReturnType<typeof useWorkspaceAppBootstrap>;
  assets: ReturnType<typeof useWorkspaceAssets>;
  composer: ReturnType<typeof useWorkspaceComposerState>;
  draft: ReturnType<typeof useWorkspaceDraftStorage>;
  gallery: ReturnType<typeof useWorkspaceGalleryActions>;
  generation: ReturnType<typeof useWorkspaceGenerationRunner>;
  handleRefreshJob: ReturnType<typeof useWorkspaceJobRefresh>;
  inputSchema: ReturnType<typeof useWorkspaceInputSchemaState>;
  noticeState: ReturnType<typeof useWorkspaceNotice>;
  previewState: ReturnType<typeof useWorkspacePreviewState>;
  pricing: ReturnType<typeof useWorkspacePricingGate>;
  renderState: ReturnType<typeof useWorkspaceRenderState>;
  routeForm: ReturnType<typeof useWorkspaceRouteFormState>;
};

export function WorkspaceAppReadyView({
  localSeedanceDraftPreview = false,
  seedanceDraftWorkflowEnabled = false,
  suspended,
  settingsReady,
  activeDraft,
  app,
  assets,
  composer,
  draft,
  gallery,
  generation,
  handleRefreshJob,
  inputSchema,
  noticeState,
  previewState,
  pricing,
  renderState,
  routeForm,
}: WorkspaceAppReadyViewProps) {
  const { engineMap, engineScores, engineScoreReviews, engines, showCenterGallery, uiLocale, workflowCopy, workspaceCopy } = app;
  const { loginRedirectTarget } = draft;
  const { notice, showNotice } = noticeState;
  const {
    assetDeletePendingId,
    assetLibraryError,
    assetLibraryHasMore,
    assetLibraryKind,
    assetLibrarySource,
    assetPickerTarget,
    closeAssetLibrary,
    fetchAssetLibrary,
    loadMoreAssetLibrary,
    handleAssetAdd,
    handlePrepareVideoExcerpt,
    handleVideoExcerptEditorChange,
    handleAssetLibrarySourceChange,
    handleAssetRemove,
    handleDeleteLibraryAsset,
    handleKlingElementAdd,
    handleKlingElementAssetAdd,
    handleKlingElementAssetRemove,
    handleKlingElementRemove,
    handleOpenAssetLibrary,
    handleOpenKlingAssetLibrary,
    handleSelectKlingLibraryAsset,
    handleImportKlingLibraryFile,
    handleSelectLibraryAsset,
    handleSelectLibraryAssets,
    handleImportLibraryFile,
    inputAssets,
    parkedCreateReferences,
    isAssetLibraryLoading,
    isAssetLibraryLoadingMore,
    visibleAssetLibrary,
  } = assets;
  const {
    isGenerationLoading,
    generationSkeletonCount,
    normalizedPendingGroups,
    pendingGroups,
    renderGroups,
    setViewMode,
  } = renderState;
  const pendingGenerations = buildPendingGenerations(pendingGroups);
  const { displayCompositeGroup, setViewerTarget, viewerGroup } = previewState;
  const {
    form,
    setForm,
    prompt,
    setPrompt,
    negativePrompt,
    setNegativePrompt,
    multiPromptEnabled,
    setMultiPromptEnabled,
    multiPromptScenes,
    shotType,
    setShotType,
    voiceIdsInput,
    setVoiceIdsInput,
    klingElements,
    cfgScale,
    setCfgScale,
    sharedPrompt,
    sharedVideoSettings,
    compositeOverrideSummary,
    composerRef,
  } = routeForm;
  const {
    activeManualMode,
    activeMode,
    audioWorkflowLocked,
    audioWorkflowUnsupported,
    cameraFixedValue,
    capability,
    composerModeToggles,
    composerWorkflowNotice,
    engineModeOptions,
    handleAspectRatioChange,
    handleCameraFixedChange,
    handleComposerModeToggle,
    handleDurationChange,
    handleFpsChange,
    handleFramesChange,
    handleModeChange,
    handleMultiPromptAddScene,
    handleMultiPromptRemoveScene,
    handleMultiPromptUpdateScene,
    handleResolutionChange,
    handleSafetyCheckerChange,
    handleSeedChange,
    isSeedance,
    isUnifiedKlingO3,
    isUnifiedSeedance,
    klingO3DisabledEngineReasons,
    klingO3UnsupportedVideoReason,
    multiPromptActive,
    multiPromptError,
    multiPromptInvalid,
    multiPromptTotalSec,
    safetyCheckerValue,
    seedValue,
    selectedEngine,
    showRetakeWorkflowAction,
    showSafetyCheckerControl,
    submissionMode,
    supportsAudioToggle,
    supportsKlingV3Controls,
    supportsKlingV3VoiceControl,
    voiceControlEnabled,
  } = composer;
  const {
    guestUploadLockedReason,
    inputSchemaSummary,
    extraInputFields, primaryAssetFieldIds, referenceAssetFieldIds, genericImageFieldIds, frameAssetFieldIds, referenceAudioFieldIds,
  } = inputSchema;
  const {
    authModalOpen,
    checkoutCaptchaError,
    checkoutCaptchaRequired,
    checkoutCaptchaResetGeneration,
    checkoutCaptchaToken,
    closeTopUpModal,
    currency,
    handleCheckoutCaptchaError,
    handleCheckoutCaptchaToken,
    handleCustomAmountChange,
    handleSelectPresetAmount,
    handleTopUpSubmit,
    isPricing,
    isTopUpLoading,
    preflight,
    preflightError,
    price,
    setAuthModalOpen,
    topUpAmount,
    topUpChargeCurrency,
    topUpError,
    topUpModal,
    topUpPaymentAmountMinor,
    topUpQuoteError,
    topUpQuoteLoading,
  } = pricing;
  const topUpPaymentAmountLabel = topUpModal && typeof topUpPaymentAmountMinor === 'number'
    && Number.isFinite(topUpPaymentAmountMinor) && topUpChargeCurrency
      ? formatWorkspaceTopupPaymentAmount(topUpPaymentAmountMinor, topUpChargeCurrency, uiLocale)
      : null;
  const {
    guidedNavigation,
    handleActiveGroupAction,
    handleActiveGroupOpen,
    handleCopySharedPrompt,
    handleGalleryFeedStateChange,
    handleGalleryGroupAction,
    openGroupViaGallery,
    previewAutoPlayRequestId,
  } = gallery;

  const currentSetup = useMemo(
    () => form ? { form, inputAssets, ...(parkedCreateReferences?.length ? { parkedCreateReferences } : {}), klingElements, prompt,
      ...(routeForm.automaticPrompt != null ? { automaticPrompt: routeForm.automaticPrompt } : {}),
      negativePrompt, multiPromptEnabled, multiPromptScenes, shotType, voiceIdsInput, cfgScale } : null,
    [form, inputAssets, parkedCreateReferences, klingElements, prompt, routeForm.automaticPrompt, negativePrompt, multiPromptEnabled, multiPromptScenes, shotType, voiceIdsInput, cfgScale],
  );
  const modelReview = useWorkspaceModelReview({
    recoverySetup: activeDraft.recoverySetup,
    onRemoveRecovery: activeDraft.removeRecovery,
    current: currentSetup,
    engines, locale: uiLocale, authStatus: app.authStatus,
    onGuestEngineChange: composer.handleEngineChange, onRequestAuth: () => setAuthModalOpen(true),
    onModelSwitchNotice: showNotice,
    accountId: app.authStatus === 'authed' && app.session?.access_token ? app.user?.id ?? null : null,
    accessToken: app.authStatus === 'authed' ? app.session?.access_token ?? null : null,
    memberTier: routeForm.memberTier, disabledEngineReasons: klingO3DisabledEngineReasons, engineScores,
    beforeApplyPreparedForm: composer.beforeApplyPreparedForm,
    applyPreparedForm: composer.applyPreparedForm, setInputAssets: assets.setInputAssets,
    setParkedCreateReferences: assets.setParkedCreateReferences,
    setKlingElements: routeForm.setKlingElements, setPrompt, setNegativePrompt, setMultiPromptEnabled,
    setAutomaticPrompt: routeForm.setAutomaticPrompt,
    setMultiPromptScenes: routeForm.setMultiPromptScenes, setShotType, setVoiceIdsInput, setCfgScale,
  });
  const modelPicker = useWorkspaceModelPicker({ applyScenario: modelReview.applyPickerScenario, current: currentSetup, engines, locale: uiLocale, memberTier: routeForm.memberTier,
    accountId: app.authStatus === 'authed' ? app.user?.id ?? null : null,
    accessToken: app.authStatus === 'authed' ? app.session?.access_token ?? null : null, disabledEngineReasons: modelReview.selectorDisabledReasons });
  const draftPreview = useSeedanceDraftLocalPreview({
    enabled: settingsReady && localSeedanceDraftPreview,
    form, engineId: selectedEngine?.id, mode: submissionMode, prompt,
    onResolutionChange: handleResolutionChange, showNotice,
  });
  const workflowAccount = app.authStatus === 'authed' && app.user?.id && app.session?.access_token
    ? { userId: app.user.id, token: app.session.access_token } : null;
  const klingDrafts = useWorkspaceKlingDrafts({
    account: workflowAccount, app, renderState, selected: compositeOverrideSummary,
    viewer: previewState.viewerTarget?.kind === 'summary' ? previewState.viewerTarget.summary : null,
    openWallet: () => {
      setViewerTarget(null);
      pricing.setTopUpModal({ message: workspaceCopy.wallet.insufficient });
    },
  });
  const draftRequest = settingsReady && selectedEngine?.id === 'seedance-2-5' && form ? prepareSeedanceDraftWorkspaceRequest({
    selectedEngineId: selectedEngine.id, selectedEngineLabel: selectedEngine.label, activeMode, submissionMode, form, prompt,
    inputSchema: selectedEngine.inputSchema, inputSchemaSummary, extraInputFields, inputAssets,
    primaryAssetFieldIds, referenceAssetFieldIds, genericImageFieldIds, frameAssetFieldIds, referenceAudioFieldIds,
    supportsKlingV3Controls: false, klingElements: [], multiPromptActive: false, multiPromptScenes: [],
  }) : null;
  const draftWorkflow = useSeedanceDraftWorkflow({ enabled: settingsReady && seedanceDraftWorkflowEnabled && !localSeedanceDraftPreview,
    form: settingsReady ? form : null, engineId: selectedEngine?.id, mode: submissionMode, prompt, account: workflowAccount,
    preparedPayload: draftRequest?.ok ? draftRequest.payload : undefined,
    preflightInputs: draftRequest?.ok ? draftRequest.preflightInputs : undefined,
    inputPreparationError: draftRequest && !draftRequest.ok ? draftRequest.message : undefined,
    onResolutionChange: handleResolutionChange, showNotice });
  const candidateDraftControls = localSeedanceDraftPreview ? draftPreview : seedanceDraftWorkflowEnabled ? draftWorkflow : undefined;
  const draftControls = candidateDraftControls?.available ? candidateDraftControls : undefined;
  const recovery = suspended || !settingsReady || localSeedanceDraftPreview || draftWorkflow.selected
    ? null : renderState.recovery;
  const review = useWorkspaceRecoveryReview({
    failure: recovery?.failure ?? null, submitting: Boolean(recovery?.submitting),
    generation, pricing, count: form?.iterations ?? 1, locale: uiLocale,
  });
  if (suspended || !selectedEngine || !form) return null;

  return (
    <KlingDraftContext.Provider value={klingDrafts.commands}>
      <WorkspaceRecentReferences userId={app.user?.id} locale={uiLocale} engineId={selectedEngine.id} engine={selectedEngine}
        fields={inputSchemaSummary.assetFields} inputAssets={inputAssets} inputSchema={selectedEngine.inputSchema}
        mode={submissionMode} workflowIntent={activeManualMode} onInsert={handleSelectLibraryAsset} availability={{
          inputAssets, isUnifiedSeedance, isUnifiedKlingO3, guestUploadLockedReason, workflowCopy,
          klingO3VideoToVideoSupported: supportsKlingO3VideoToVideo(selectedEngine),
          hasAnyVideoInput: getKlingO3AssetState({ inputAssets, klingElements }).hasAnyVideoInput,
          showOmniStudioPanel: selectedEngine.id === 'gemini-omni-flash',
          previousInteractionId: form.extraInputValues.previous_interaction_id,
          showLumaRay32KeyframeEditor: selectedEngine.id === 'luma-ray-3-2' && submissionMode === 'v2v',
        }}>
      {({ recentMedia, recentDropProps, refreshRecentMedia }) => <WorkspaceAppShell
        recentMedia={recentMedia}
        onOpenRecentMedia={refreshRecentMedia}
        recentDropProps={recentDropProps}
        selectedEngine={selectedEngine}
        engines={engines}
        normalizedPendingGroups={normalizedPendingGroups}
        openGroupViaGallery={openGroupViaGallery}
        handleGalleryGroupAction={handleGalleryGroupAction}
        handleGalleryFeedStateChange={handleGalleryFeedStateChange}
        notice={notice}
        showCenterGallery={showCenterGallery}
        engineMap={engineMap}
        isGenerationLoading={isGenerationLoading}
        generationSkeletonCount={generationSkeletonCount}
        galleryEmptyLabel={workspaceCopy.gallery.empty}
        handleActiveGroupOpen={handleActiveGroupOpen}
        handleActiveGroupAction={handleActiveGroupAction}
        displayCompositeGroup={recoveryPreview(displayCompositeGroup, recovery?.failure ?? null, uiLocale)}
        previewAutoPlayRequestId={previewAutoPlayRequestId}
        sharedPrompt={sharedPrompt}
        hasSharedVideoSettings={Boolean(sharedVideoSettings)}
        handleCopySharedPrompt={handleCopySharedPrompt}
        guidedNavigation={guidedNavigation}
        engineId={form.engineId}
        selectedEngineId={selectedEngine.id}
        activeMode={activeMode}
        engineModeOptions={engineModeOptions}
        modeLabelLocale={uiLocale}
        handleEngineChange={modelReview.switchPickerModel}
        modelPicker={modelPicker}
        modelReviewCommands={
          <>
            {draftControls?.selected ? (
              <div className="relative">
                <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">Mode Draft</span>
                <WorkspaceModelReviewCommands savedOnly review={modelReview} locale={uiLocale} />
              </div>
            ) : <WorkspaceModelReviewCommands savedOnly review={modelReview} locale={uiLocale} />}
            <WorkspaceActiveDraftStatus draft={activeDraft} locale={uiLocale} openRecovery={() => modelReview.open('saved')} />
          </>
        }
        handleModeChange={handleModeChange}
        disabledEngineReasons={modelReview.selectorDisabledReasons}
        engineScores={engineScores}
        engineScoreReviews={engineScoreReviews}
        renderGroups={renderGroups}
        compositeOverrideSummary={compositeOverrideSummary}
        setViewerTarget={setViewerTarget}
        composerSurface={
          <WorkspaceComposerSurface
            sourceAccount={workflowAccount}
            localDraftPreview={draftControls}
            selectedEngine={selectedEngine}
            form={form}
            setForm={setForm}
            prompt={prompt}
            setPrompt={setPrompt}
            negativePrompt={negativePrompt}
            setNegativePrompt={setNegativePrompt}
            price={draftWorkflow.selected ? draftWorkflow.price : price}
            currency={draftWorkflow.selected ? draftWorkflow.currency : currency}
            isPricing={draftWorkflow.selected ? draftWorkflow.isPricing : isPricing}
            isSubmitting={generation.isSubmitting || draftWorkflow.pending}
            preflightError={draftWorkflow.selected ? draftWorkflow.error ?? undefined : preflightError}
            referenceModeGuidance={pricing.referenceModeGuidance}
            videoDurationBlocked={!draftWorkflow.selected && pricing.videoDurationBlocked}
            referenceUploadStatus={pricing.referenceUploadStatus}
            preflight={draftWorkflow.selected ? draftWorkflow.preflight : preflight}
            composerRef={composerRef}
            recovery={review?.notice}
            startRender={localSeedanceDraftPreview ? draftPreview.generate : draftWorkflow.selected ? draftWorkflow.generate : review?.generate ?? generation.startRender}
            inputSchemaSummary={inputSchemaSummary}
            inputAssets={inputAssets}
            parkedCreateReferences={parkedCreateReferences}
            onRemoveParkedCreateReference={assets.removeParkedCreateReference}
            isUnifiedSeedance={isUnifiedSeedance}
            isUnifiedKlingO3={isUnifiedKlingO3}
            klingO3UnsupportedVideoReason={klingO3UnsupportedVideoReason}
            workflowCopy={workflowCopy}
            guestUploadLockedReason={guestUploadLockedReason}
            referenceAuthAction={app.authStatus === 'loggedOut' && guestUploadLockedReason ? {
              label: guestUploadLockedReason,
              href: buildLoginHref({ mode: 'signin', nextPath: loginRedirectTarget }),
            } : undefined}
            uiLocale={uiLocale}
            composerModeToggles={composerModeToggles}
            activeManualMode={activeManualMode}
            handleComposerModeToggle={handleComposerModeToggle}
            composerWorkflowNotice={composerWorkflowNotice}
            pendingGenerations={pendingGenerations}
            handleAssetAdd={handleAssetAdd}
            handlePrepareVideoExcerpt={handlePrepareVideoExcerpt}
            handleVideoExcerptEditorChange={handleVideoExcerptEditorChange}
            handleAssetRemove={handleAssetRemove}
            handleOpenAssetLibrary={handleOpenAssetLibrary}
            showNotice={showNotice}
            supportsKlingV3Controls={supportsKlingV3Controls}
            supportsKlingV3VoiceControl={supportsKlingV3VoiceControl}
            multiPromptEnabled={multiPromptEnabled}
            setMultiPromptEnabled={setMultiPromptEnabled}
            multiPromptScenes={multiPromptScenes}
            multiPromptTotalSec={multiPromptTotalSec}
            multiPromptActive={multiPromptActive}
            multiPromptInvalid={multiPromptInvalid}
            multiPromptError={multiPromptError}
            handleMultiPromptAddScene={handleMultiPromptAddScene}
            handleMultiPromptRemoveScene={handleMultiPromptRemoveScene}
            handleMultiPromptUpdateScene={handleMultiPromptUpdateScene}
            audioWorkflowUnsupported={audioWorkflowUnsupported}
            audioWorkflowLocked={audioWorkflowLocked}
            showRetakeWorkflowAction={showRetakeWorkflowAction}
            activeMode={activeMode}
            submissionMode={submissionMode}
            capability={capability}
            handleDurationChange={handleDurationChange}
            handleFramesChange={handleFramesChange}
            handleResolutionChange={handleResolutionChange}
            handleAspectRatioChange={handleAspectRatioChange}
            handleFpsChange={handleFpsChange}
            supportsAudioToggle={supportsAudioToggle}
            voiceControlEnabled={voiceControlEnabled}
            cfgScale={cfgScale}
            setCfgScale={setCfgScale}
            shotType={shotType}
            setShotType={setShotType}
            voiceIdsInput={voiceIdsInput}
            setVoiceIdsInput={setVoiceIdsInput}
            isSeedance={isSeedance}
            seedValue={seedValue}
            handleSeedChange={handleSeedChange}
            cameraFixedValue={cameraFixedValue}
            handleCameraFixedChange={handleCameraFixedChange}
            safetyCheckerValue={safetyCheckerValue}
            handleSafetyCheckerChange={handleSafetyCheckerChange}
            showSafetyCheckerControl={showSafetyCheckerControl}
            klingElements={klingElements}
            handleKlingElementAdd={handleKlingElementAdd}
            handleKlingElementRemove={handleKlingElementRemove}
            handleKlingElementAssetAdd={handleKlingElementAssetAdd}
            handleKlingElementAssetRemove={handleKlingElementAssetRemove}
            handleOpenKlingAssetLibrary={handleOpenKlingAssetLibrary}
            setViewMode={setViewMode}
          />
        }
        previewSupplement={<>
          {displayCompositeGroup ? <KlingDraftActions preview={displayCompositeGroup} /> : null}
          {draftWorkflow.selected && draftWorkflow.draftId ? <div>
          {draftWorkflow.canResume ? <Button size="sm" variant="outline" onClick={() => void draftWorkflow.resume()}>Réessayer l’envoi du même Draft</Button> : null}
          <SeedanceDraftFinalAction jobId={draftWorkflow.draftId} locale={uiLocale} account={workflowAccount} />
          <Button size="sm" variant="outline" disabled={draftWorkflow.pending || !draftWorkflow.view || ['pending', 'finalizing', 'unavailable'].includes(draftWorkflow.view.eligibility)} onClick={draftWorkflow.restart}>Nouveau Draft</Button>
          </div> : <SeedanceDraftLocalPreviewResult preview={draftPreview} />}
        </>}
      />}
      </WorkspaceRecentReferences>
      {modelReview.panel ? <WorkspaceModelReview savedOnly review={modelReview} engines={engines} locale={uiLocale}
        currentPrice={draftWorkflow.selected ? draftWorkflow.price : price}
        currentCurrency={draftWorkflow.selected ? draftWorkflow.currency : currency}
        currentPricing={draftWorkflow.selected ? draftWorkflow.isPricing : isPricing}
        currentError={draftWorkflow.selected ? draftWorkflow.error : preflightError}
        /> : null}
      <WorkspaceRuntimeModals
        klingDraftReview={klingDrafts.dialog}
        engine={selectedEngine}
        mode={submissionMode}
        locale={uiLocale}
        viewerGroup={viewerGroup}
        onCloseViewer={() => setViewerTarget(null)}
        onRefreshJob={handleRefreshJob}
        topUpModal={topUpModal}
        topUpCopy={workspaceCopy.topUp}
        currency="USD"
        topUpAmount={topUpAmount}
        paymentAmountLabel={topUpPaymentAmountLabel}
        chargeCurrency={topUpChargeCurrency}
        quoteLoading={topUpQuoteLoading}
        quoteError={topUpQuoteError}
        isTopUpLoading={isTopUpLoading}
        topUpError={topUpError}
        checkoutCaptchaError={checkoutCaptchaError}
        checkoutCaptchaRequired={checkoutCaptchaRequired}
        checkoutCaptchaResetGeneration={checkoutCaptchaResetGeneration}
        checkoutCaptchaToken={checkoutCaptchaToken}
        onCheckoutCaptchaError={handleCheckoutCaptchaError}
        onCheckoutCaptchaToken={handleCheckoutCaptchaToken}
        onCloseTopUp={closeTopUpModal}
        onTopUpSubmit={handleTopUpSubmit}
        onSelectPresetAmount={handleSelectPresetAmount}
        onCustomAmountChange={handleCustomAmountChange}
        authModalOpen={authModalOpen}
        authGateCopy={workspaceCopy.authGate}
        loginRedirectTarget={loginRedirectTarget}
        onCloseAuthModal={() => setAuthModalOpen(false)}
        assetPickerTarget={assetPickerTarget}
        assetLibraryKind={assetLibraryKind}
        assetLibrarySource={assetLibrarySource}
        visibleAssetLibrary={visibleAssetLibrary}
        isAssetLibraryLoading={isAssetLibraryLoading}
        isAssetLibraryLoadingMore={isAssetLibraryLoadingMore}
        assetLibraryHasMore={assetLibraryHasMore}
        assetLibraryError={assetLibraryError}
        assetDeletePendingId={assetDeletePendingId}
        fieldFallbackLabel={workspaceCopy.assetLibrary.fieldFallback}
        onAssetLibrarySourceChange={handleAssetLibrarySourceChange}
        onCloseAssetLibrary={closeAssetLibrary}
        onRefreshAssets={fetchAssetLibrary}
        onLoadMoreAssets={loadMoreAssetLibrary}
        workflowIntent={activeManualMode}
        onSelectFieldAssets={handleSelectLibraryAssets}
        onSelectFieldAsset={handleSelectLibraryAsset}
        onImportFieldFile={handleImportLibraryFile}
        onSelectKlingAsset={handleSelectKlingLibraryAsset}
        onImportKlingFile={handleImportKlingLibraryFile}
        onDeleteAsset={handleDeleteLibraryAsset}
      />
    </KlingDraftContext.Provider>
  );
}
