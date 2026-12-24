'use client';

import { ToolMediaHandoff } from '@/components/library/ToolMediaHandoff.client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppSidebar } from '@/components/AppSidebar';
import { HeaderBar } from '@/components/HeaderBar';
import { Card } from '@/components/ui/Card';
import { BACKGROUND_REMOVAL_MAX_STUDIO_DURATION_SECONDS } from '@/config/tools-background-removal-engines';
import { FEATURES } from '@/content/feature-flags';
import { parseBackgroundSettings, parseCutoutDraft } from '@/lib/toolbox/quick-settings';
import { resolveMediaSourceRef } from '@/lib/media-identity';
import { useToolGuestSettings } from './useToolGuestSettings';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { saveAssetToLibrary } from '@/lib/api';
import { suggestDownloadFilename, triggerAppDownload } from '@/lib/download';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { ToolWorkbench, ToolProcessing } from './ToolWorkbench';
import { ToolboxVideoPreview } from './ToolboxVideoPreview';
import { MediaDestinationActions } from '@/components/library/MediaDestinationActions.client';
import type {
  BackgroundRemovalOutputCodec,
  BackgroundRemovalStudioBackgroundColor,
} from '@/types/tools-background-removal';
import { BackgroundRemovalRecentRail } from './background-removal/_components/BackgroundRemovalRecentRail';
import { BackgroundRemovalSettingsPanel } from './background-removal/_components/BackgroundRemovalSettingsPanel';
import { BackgroundRemovalSourcePanel } from './background-removal/_components/BackgroundRemovalSourcePanel';
import { useBackgroundRemovalGenerationRunner } from './background-removal/_hooks/useBackgroundRemovalGenerationRunner';
import { useBackgroundRemovalPricingPreview } from './background-removal/_hooks/useBackgroundRemovalPricingPreview';
import { useBackgroundRemovalRecentActions } from './background-removal/_hooks/useBackgroundRemovalRecentActions';
import { useBackgroundRemovalRecentJobs } from './background-removal/_hooks/useBackgroundRemovalRecentJobs';
import { useBackgroundRemovalSourceMedia } from './background-removal/_hooks/useBackgroundRemovalSourceMedia';
import { useVp9AlphaPreview } from './background-removal/_hooks/useVp9AlphaPreview';
import { DEFAULT_BACKGROUND_REMOVAL_COPY } from './background-removal/_lib/background-removal-workspace-copy';
import { CutoutExample } from './background-removal/_components/CutoutExample.client';
import {
  backgroundRemovalRecentToResult,
  getBackgroundRemovalOutputDownloadExtension,
  readBackgroundRemovalControlsFromJob,
} from './background-removal/_lib/background-removal-workspace-helpers';

import { CutoutSource } from './background-removal/_components/CutoutSource';
import type { CutoutKind } from './background-removal/_components/CutoutModeSwitch.client';
import { useBackgroundImage } from './background-removal/_hooks/useBackgroundImage';
import { PhotoSource, PhotoSettings, PhotoPreview } from './background-removal/_components/BackgroundImagePanels.client';

type InitialBackdrop = { kind?: CutoutKind; background?: BackgroundRemovalStudioBackgroundColor };

export default function BackgroundRemovalWorkspace({ background, kind }: InitialBackdrop) {
  const auth = useRequireAuth({ redirectIfLoggedOut: false });
  return <BackgroundRemovalSession key={`${auth.user?.id ?? 'guest'}:${background ?? ''}:${kind}`} auth={auth} kind={kind} background={background} />;
}
export function BackgroundRemovalSession({ auth, background, kind: initialKind = 'video' }: InitialBackdrop & { auth: ReturnType<typeof useRequireAuth> }) {
  const { loading: authLoading, user } = auth;
  const { locale, t } = useI18n();
  const copy = {
    ...DEFAULT_BACKGROUND_REMOVAL_COPY,
    ...((t('workspace.backgroundRemoval') ?? {}) as Partial<typeof DEFAULT_BACKGROUND_REMOVAL_COPY>),
  };
  const [backgroundColor, setBackgroundColor] = useState<BackgroundRemovalStudioBackgroundColor>(background ?? 'Transparent');
  const [outputCodec, setOutputCodec] = useState<BackgroundRemovalOutputCodec>(background && background !== 'Transparent' ? 'mp4_h264' : 'webm_vp9');
  const [preserveAudio, setPreserveAudio] = useState(true);
  const [kind, setKind] = useState<CutoutKind>(initialKind);
  const isImage = kind === 'image';
  const sound = outputCodec !== 'gif' && preserveAudio;
  const continued = useRef(Boolean(background) || initialKind === 'image');
  const { mutate, recentResults } = useBackgroundRemovalRecentJobs(user);
  const photo = useBackgroundImage({
    userId: user?.id, locale, active: isImage, initial: background, onSuccess: () => { void mutate(); },
  });
  useToolGuestSettings({
    surface: '/app/tools/background-removal', owner: user?.id, skip: authLoading,
    build: () => isImage
      ? { outputFormat: 'png', backgroundColor: photo.color }
      : { outputCodec, backgroundColor, preserveAudio: sound },
    parse: parseCutoutDraft,
    restore: value => {
      continued.current = true;
      if ('outputFormat' in value) {
        setKind('image');
        photo.setColor(value.backgroundColor);
        return;
      }
      setKind('video');
      setBackgroundColor(value.backgroundColor);
      setOutputCodec(value.outputCodec);
      setPreserveAudio(value.preserveAudio);
    },
  });
  const [viewMode, setViewMode] = useState<'source' | 'result'>('source');
  const [savedVideo, setSavedVideo] = useState<string | null>(null);
  const autoSelectedResultJobIdRef = useRef<string | null>(null);

  const sourceMedia = useBackgroundRemovalSourceMedia({
    userId: user?.id,
    locale,
    maxDurationSeconds: BACKGROUND_REMOVAL_MAX_STUDIO_DURATION_SECONDS,
    onSourceChanged: () => {
      setSavedVideo(null);
      setViewMode('source');
      // Original/result pairs must belong to the same source.
      runner.clearResult();
    },
  });
  const sourceRef = resolveMediaSourceRef(sourceMedia.source, 'video');
  const videoKey = JSON.stringify([sourceMedia.videoUrl, sourceRef, backgroundColor, outputCodec, sound]);
  // Keep the paid export active until the user actually changes the source or settings.
  const videoDone = savedVideo === videoKey;
  const pricing = useBackgroundRemovalPricingPreview({
    sourceRef,
    userId: isImage || videoDone || sourceMedia.sourceError || sourceMedia.uploading ? undefined : user?.id,
    videoUrl: sourceMedia.videoUrl,
    backgroundColor,
    preserveAudio: sound,
    copy,
    locale,
    metadata: sourceMedia.metadata,
    outputCodec,
  });
  const runner = useBackgroundRemovalGenerationRunner({
    sourceRef,
    acceptedQuote: pricing.acceptedQuote,
    onQuoteInvalidated: pricing.refreshQuote,
    backgroundColor,
    outputCodec,
    preserveAudio: sound,
    source: sourceMedia.source,
    metadata: sourceMedia.metadata,
    videoUrl: sourceMedia.videoUrl,
    onSuccess: () => {
      setSavedVideo(videoKey);
      setViewMode('result');
      void mutate();
    },
  });
  const runnerResult = runner.result;
  const resultStill = useVp9AlphaPreview(
    Boolean(!isImage && !sourceMedia.uploading && viewMode === 'result' && runnerResult?.transparentWebm),
    locale,
  );
  const runnerRunning = runner.running;
  const setRunnerResult = runner.setResult;
  const recentActions = useBackgroundRemovalRecentActions({
    onSelectResult: (nextResult) => {
      // History does not carry a verified original; never pair it with the current input.
      sourceMedia.changeVideoUrl('');
      runner.setResult(nextResult);
      setViewMode('result');
    },
    setError: runner.setError,
    setMessage: runner.setMessage,
  });

  const librarySourceOptions = useMemo(
    () =>
      sourceMedia.librarySourceOptions.map((option) => ({
        ...option,
        label:
          option.value === 'all'
            ? copy.libraryAll
            : option.value === 'upload'
              ? copy.libraryUploaded
              : option.value === 'generated'
                ? copy.libraryGenerated
                : copy.libraryBackgroundRemoval,
      })),
    [copy.libraryAll, copy.libraryBackgroundRemoval, copy.libraryGenerated, copy.libraryUploaded, sourceMedia.librarySourceOptions]
  );

  useEffect(() => {
    if (continued.current || runnerResult || runnerRunning || sourceMedia.videoUrl || sourceMedia.uploading) return;
    const latestCompleted = recentResults.find((item) => {
      const status = typeof item.job.status === 'string' ? item.job.status.toLowerCase() : '';
      return status === 'completed';
    });
    if (!latestCompleted || autoSelectedResultJobIdRef.current === latestCompleted.job.jobId) return;

    const controls = readBackgroundRemovalControlsFromJob(latestCompleted.job);
    const settings = parseBackgroundSettings(controls);
    if (settings) {
      setOutputCodec(settings.outputCodec);
      setBackgroundColor(settings.backgroundColor);
      setPreserveAudio(settings.preserveAudio);
    }

    setRunnerResult(backgroundRemovalRecentToResult(latestCompleted));
    setViewMode('result');
    autoSelectedResultJobIdRef.current = latestCompleted.job.jobId;
  }, [recentResults, runnerResult, runnerRunning, setRunnerResult, sourceMedia.uploading, sourceMedia.videoUrl]);
  const canRun = Boolean(
    user &&
      sourceMedia.videoUrl.trim() &&
      sourceMedia.metadata &&
      !sourceMedia.sourceError &&
      !isImage &&
      !videoDone &&
      pricing.pricePreview.ready && pricing.acceptedQuote?.quoteId && pricing.acceptedQuote?.inputKey &&
      !runner.running &&
      !sourceMedia.uploading
  );
  async function handleSaveOutput() {
    const output = runner.result?.output;
    if (!output?.url) return;
    runner.setError(null);
    try {
      await saveAssetToLibrary({
        url: output.url,
        jobId: runner.result?.jobId ?? null,
        label: runner.result?.engineLabel ?? copy.title,
        source: 'background-removal',
        kind: output.mimeType === 'image/gif' ? 'image' : 'video',
        sourceOutputId: output.outputId ?? (runner.result?.jobId ? `${runner.result.jobId}:video:0` : null),
        thumbUrl: output.thumbUrl ?? null,
      });
      runner.setMessage(copy.saved);
    } catch (saveError) {
      runner.setError(saveError instanceof Error ? saveError.message : copy.saveFailed);
    }
  }

  function handleDownload() {
    const output = runner.result?.output;
    const resultUrl = output?.url;
    const activeUrl = viewMode === 'result' && resultUrl ? resultUrl : sourceMedia.sourceReadUrl;
    if (!activeUrl) return;
    const fileName =
      viewMode === 'result' && resultUrl
        ? `background-removal-${Date.now()}.${getBackgroundRemovalOutputDownloadExtension(output)}`
        : suggestDownloadFilename(activeUrl, 'background-removal-source');
    triggerAppDownload(activeUrl, fileName);
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <HeaderBar />
        <div className="flex flex-1 min-w-0 flex-col md:flex-row">
          <AppSidebar />
          <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
            <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
          </main>
        </div>
      </div>
    );
  }

  if (!FEATURES.workflows.toolsSection) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <HeaderBar />
        <div className="flex flex-1 min-w-0 flex-col md:flex-row">
          <AppSidebar />
          <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
            <Card>
              <h1 className="text-2xl font-semibold text-text-primary">{copy.disabledTitle}</h1>
              <p className="mt-2 text-sm text-text-secondary">{copy.disabledBody}</p>
            </Card>
          </main>
        </div>
      </div>
    );
  }

  const output = runner.result?.output;
  const photoProps = { photo, locale, userId: user?.id };
  const busy = runner.running || sourceMedia.uploading || photo.busy;
  const selectMode = (mode: CutoutKind) => {
    if (busy) return;
    continued.current = true;
    sourceMedia.setLibraryOpen(false);
    photo.setLibraryOpen(false);
    setKind(mode);
  };
  const photoTitle = locale === 'fr' ? 'Détourage photo' : locale === 'es' ? 'Quitar fondo de imagen' : 'Image Background Remover';
  return <ToolWorkbench locale={locale} visual="background-removal" title={isImage ? photoTitle : undefined}
    source={<CutoutSource locale={locale} kind={kind} busy={busy} onChange={selectMode}
      price={isImage ? photo.price : pricing.priceLabel}
      seconds={isImage ? undefined : pricing.billableSeconds}
      pricing={isImage ? photo.quote.loading : pricing.priceLoading}
      unavailable={Boolean(isImage ? photo.quote.error : pricing.quoteError)}
      done={isImage ? Boolean(photo.result) : videoDone}
      color={isImage ? photo.color : backgroundColor} signedIn={Boolean(user)}>
      {isImage ? <PhotoSource {...photoProps} /> : <BackgroundRemovalSourcePanel
                  running={runner.running}
                  copy={copy}
                  isAuthenticated={Boolean(user)}
                  libraryAssets={sourceMedia.libraryAssets}
                  libraryError={sourceMedia.libraryError}
                  libraryLoading={sourceMedia.libraryLoading}
                  libraryOpen={sourceMedia.libraryOpen}
                  librarySource={sourceMedia.librarySource}
                  librarySourceOptions={librarySourceOptions}
                  metadata={sourceMedia.metadata}
                  metadataLoading={sourceMedia.metadataLoading}
                  onFileUpload={sourceMedia.handleUpload}
                  onLibraryOpenChange={sourceMedia.setLibraryOpen}
                  onLibraryRefresh={sourceMedia.refreshLibrary}
                  onLibrarySelect={sourceMedia.selectLibraryAsset}
                  onLibrarySourceChange={(value) => sourceMedia.setLibrarySource(value as never)}
                  onUrlChange={sourceMedia.changeVideoUrl}
                  source={sourceMedia.source}
                  sourceError={sourceMedia.sourceError}
                  uploading={sourceMedia.uploading}
                  videoUrl={sourceMedia.videoUrl}
                />}
    </CutoutSource>} settings={isImage ? <PhotoSettings {...photoProps} savedLabel={copy.saved} /> : <BackgroundRemovalSettingsPanel
                  saved={videoDone}
                  hasAudio={pricing.hasAudio}
                  backgroundColor={backgroundColor}
                  isAuthenticated={Boolean(user)}
                  canRun={canRun}
                  copy={copy}
                  error={runner.error}
                  message={runner.message}
                  onBackgroundColorChange={setBackgroundColor}
                  onOutputCodecChange={setOutputCodec}
                  onPreserveAudioChange={setPreserveAudio}
                  onRun={() => { if (canRun) void runner.run(); }}
                  outputCodec={outputCodec}
                  preserveAudio={preserveAudio}
                  priceLoading={pricing.priceLoading}
                  quoteError={pricing.quoteError}
                  onRefreshQuote={pricing.refreshQuote}
                  priceHint={pricing.priceHint}
                  priceLabel={pricing.priceLabel}
                  running={runner.running}
                />} recent={!isImage && recentResults.length ? <BackgroundRemovalRecentRail
                  copy={copy}
                  items={recentResults}
                  locale={locale}
                  onCopy={recentActions.copyUrl}
                  onDownload={recentActions.downloadUrl}
                  onSave={recentActions.saveRecent}
                  onSelect={item => { if (!runner.running && !sourceMedia.uploading) recentActions.selectRecent(item); }}
                  savingJobId={recentActions.savingJobId}
                /> : null}
    preview={isImage ? <PhotoPreview {...photoProps} /> : <>
      {runner.running ? <ToolProcessing locale={locale} /> : null}
      <ToolboxVideoPreview
        locale={locale}
        resultStill={resultStill}
        sourceUrl={sourceMedia.uploadPreviewUrl ?? sourceMedia.sourceReadUrl}
        sourceThumbnailUrl={sourceMedia.uploading ? null : sourceMedia.sourceThumbnailUrl}
        result={output && !sourceMedia.uploading ? { output: { url: output.url, thumbnailUrl: output.thumbUrl, mimeType: output.mimeType } } : null}
        viewMode={sourceMedia.uploading ? 'source' : viewMode}
        onViewModeChange={mode => {
          if (mode === 'source') void sourceMedia.ensureSourceAccess();
          setViewMode(mode);
        }}
        onSourceError={sourceMedia.uploading ? undefined : () => { void sourceMedia.refreshSourceAccess(); }}
        onSave={handleSaveOutput}
        onDownload={sourceMedia.uploading ? undefined : handleDownload}
        emptyPreview={<CutoutExample locale={locale} color={backgroundColor} />}
        showFirstFrame
      />
      {!sourceMedia.uploading && output?.url && output.mimeType !== 'image/gif' && output.assetId ? <MediaDestinationActions locale={locale} userId={user?.id} asset={{ id: output.assetId, url: output.url, kind: 'video', jobId: runner.result?.jobId, sourceOutputId: output.outputId, thumbUrl: output.thumbUrl }} /> : null}
    </>}
  >
    <ToolMediaHandoff userId={user?.id} destination="background-removal" locale={locale} disabled={busy}
      onSelect={asset => {
        if (asset.kind === 'image') {
          photo.choose(asset);
          selectMode('image');
        } else {
          selectMode('video');
          sourceMedia.selectLibraryAsset({ ...asset, id: asset.savedAssetId ?? (asset.sourceOutputId || asset.source === 'recent' ? null : asset.id) });
        }
      }} />
  </ToolWorkbench>;
}
