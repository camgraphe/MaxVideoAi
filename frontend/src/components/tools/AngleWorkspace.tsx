'use client';

/* eslint-disable @next/next/no-img-element */

import { ANGLE_SHOTS } from './angle/_lib/angle-shot-presets';
import { serializeAngleSourceImage } from './angle/_lib/angle-source-image';
import { ToolMediaHandoff } from '@/components/library/ToolMediaHandoff.client';
import deepmerge from 'deepmerge';
import Link from 'next/link';
import { getImageProps } from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ArrowLeft } from 'lucide-react';
import { HeaderBar } from '@/components/HeaderBar';
import { AppSidebar } from '@/components/AppSidebar';
import { ButtonLink } from '@/components/ui/Button';
import { saveImageToLibrary, useInfiniteJobs } from '@/lib/api';
import { authFetch } from '@/lib/authFetch';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { applyCinemaSafeParams, resolveAngleEngineForParams } from '@/lib/tools-angle';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { FEATURES } from '@/content/feature-flags';
import type { AngleToolEngineId, AngleToolNumericParams, AngleToolResponse } from '@/types/tools-angle';
import { parseGuestAngle } from './angle/_lib/angle-guest-settings';
import { useToolGuestSettings } from './useToolGuestSettings';
import { AngleAuthGateModal } from './angle/_components/angle-auth-gate-modal';
import { AngleGenerationSettingsPanel } from './angle/_components/angle-generation-settings-panel';
import { AngleImageLibraryModal } from './angle/_components/angle-image-library-modal';
import { AngleOutputPanel } from './angle/_components/angle-output-panel';
import { AngleRecentJobModal } from './angle/_components/angle-recent-job-modal';
import { useAngleGenerationRunner } from './angle/_hooks/useAngleGenerationRunner';
import { useAngleSourceImageHandlers } from './angle/_hooks/useAngleSourceImageHandlers';
import { DEFAULT_ANGLE_COPY, type AngleCopy } from './angle/_lib/angle-workspace-copy';
import {
  ANGLE_GUEST_EXAMPLE_SOURCE_URL,
  angleEstimateUsd,
  ANGLE_TOOL_STORAGE_KEY,
  cleanupSourcePreview,
  collectAnglePreviewImages,
  DEFAULT_ENGINE_ID,
  ENGINES,
  getAngleBillingProductKey,
  isAuthRequiredError,
  parsePersistedAngleToolState,
} from './angle/_lib/angle-workspace-helpers';
import type {
  BillingProductResponse,
  PersistedAngleToolState,
  RecentAngleJobEntry,
  UploadedImage,
} from './angle/_lib/angle-workspace-types';

export default function AngleToolPage() {
  const auth = useRequireAuth({ redirectIfLoggedOut: false });
  if (auth.loading && !auth.user) return <AngleLoadingShell />;
  return <AngleAccountWorkspace key={auth.user?.id ?? 'guest'} auth={auth} />;
}

function AngleAccountWorkspace({ auth }: { auth: ReturnType<typeof useRequireAuth> }) {
  const { loading: authLoading, user } = auth;
  const storageKey = user ? `${ANGLE_TOOL_STORAGE_KEY}:${user.id}` : null;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { locale, t } = useI18n();
  const rawCopy = t('workspace.toolsAngle', DEFAULT_ANGLE_COPY);
  const copy = useMemo<AngleCopy>(() => {
    return deepmerge(DEFAULT_ANGLE_COPY, (rawCopy ?? {}) as Partial<AngleCopy>);
  }, [rawCopy]);
  const hasHydratedStorageRef = useRef(false);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [engineId, setEngineId] = useState<AngleToolEngineId>(DEFAULT_ENGINE_ID as AngleToolEngineId);
  const [params, setParams] = useState<AngleToolNumericParams>(ANGLE_SHOTS.threeQuarter);
  const [safeMode, setSafeMode] = useState(true);
  const [generateBestAngles, setGenerateBestAngles] = useState(false);
  const chooseAngle = (next: AngleToolNumericParams) => {
    const { rotation, tilt, zoom } = applyCinemaSafeParams(next, safeMode);
    setParams({ rotation, tilt: generateBestAngles ? 0 : tilt, zoom });
  };
  const [uploading, setUploading] = useState(false);
  const [sourceImage, setSourceImage] = useState<UploadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AngleToolResponse | null>(null);
  const [selectedOutputIndex, setSelectedOutputIndex] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [savingOutputUrl, setSavingOutputUrl] = useState<string | null>(null);
  const [sourceDragActive, setSourceDragActive] = useState(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [guestExampleDismissed, setGuestExampleDismissed] = useState(false);
  const [activeRecentJobId, setActiveRecentJobId] = useState<string | null>(null);
  const [activeRecentOutputIndex, setActiveRecentOutputIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loginRedirectTarget = useMemo(() => {
    const base = pathname || '/app/tools/angle';
    const search = searchParams?.toString();
    return search ? `${base}?${search}` : base;
  }, [pathname, searchParams]);

  const openAuthGate = useCallback(() => {
    setAuthModalOpen(true);
  }, []);

  const selectedEngine = useMemo(() => ENGINES.find((engine) => engine.id === engineId) ?? ENGINES[0], [engineId]);
  const effectiveEngineId = useMemo(() => resolveAngleEngineForParams(engineId, params), [engineId, params]);
  const billingProductKey = getAngleBillingProductKey(effectiveEngineId, generateBestAngles);

  const { data: billingProductData, error: priceError, mutate: reloadPrice } = useSWR(
    `/api/billing-products?productKey=${encodeURIComponent(billingProductKey)}`,
    async (url: string) => {
      const response = await authFetch(url);
      const payload = (await response.json().catch(() => null)) as BillingProductResponse | null;
      if (!response.ok || !payload?.ok || !payload.product || angleEstimateUsd(payload.product, billingProductKey, generateBestAngles) === null) {
        throw new Error(payload?.error ?? copy.priceError);
      }
      return payload.product;
    },
    { keepPreviousData: false }
  );

  const estimatedCostUsd = priceError ? null : angleEstimateUsd(billingProductData, billingProductKey, generateBestAngles);

  const { stableJobs: angleJobs } = useInfiniteJobs(12, { surface: 'angle', enabled: Boolean(user) });
  const recentAngleJobs = useMemo<RecentAngleJobEntry[]>(() => {
    const currentJobId = result?.jobId ?? null;
    return angleJobs
      .filter((job) => job.jobId && job.jobId !== currentJobId)
      .map((job) => {
        const outputs = collectAnglePreviewImages(job.renderIds, job.renderThumbUrls, job.thumbUrl ?? null);
        if (!outputs.length) return null;
        return {
          jobId: job.jobId,
          createdAt: job.createdAt,
          engineLabel: job.engineLabel,
          outputs,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
      .slice(0, 8);
  }, [angleJobs, result?.jobId]);
  const activeRecentJob = useMemo(
    () => recentAngleJobs.find((entry) => entry.jobId === activeRecentJobId) ?? null,
    [activeRecentJobId, recentAngleJobs]
  );

  useEffect(() => {
    return () => {
      cleanupSourcePreview(sourceImage);
    };
  }, [sourceImage]);

  useEffect(() => {
    if (typeof window === 'undefined' || authLoading) return;
    if (hasHydratedStorageRef.current) return;
    hasHydratedStorageRef.current = true;
    try {
      // Legacy drafts have no proven account owner; never adopt them.
      window.localStorage.removeItem(ANGLE_TOOL_STORAGE_KEY);
      if (!storageKey) return;
      const stored = window.localStorage.getItem(storageKey);
      if (!stored) return;
      const parsed = parsePersistedAngleToolState(stored);
      if (!parsed) return;
      setEngineId(parsed.engineId);
      setParams(parsed.params);
      setSafeMode(parsed.safeMode);
      setGenerateBestAngles(parsed.generateBestAngles);
      setSourceImage(parsed.sourceImage);
      setResult(parsed.result);
      setSelectedOutputIndex(parsed.selectedOutputIndex);
    } catch {
      // ignore storage failures
    } finally {
      setStorageHydrated(true);
    }
  }, [authLoading, storageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!storageHydrated || !storageKey || authLoading) return;
    const payload: PersistedAngleToolState = {
      version: 1,
      engineId,
      params,
      safeMode,
      generateBestAngles,
      sourceImage: sourceImage ? serializeAngleSourceImage(sourceImage) : null,
      result,
      selectedOutputIndex,
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore storage failures
    }
  }, [authLoading, engineId, generateBestAngles, params, result, safeMode, selectedOutputIndex, sourceImage, storageHydrated, storageKey]);

  useToolGuestSettings({
    surface: '/app/tools/angle', owner: user?.id, skip: authLoading || !storageHydrated,
    build: () => ({ engineId, params, safeMode, generateBestAngles }), parse: parseGuestAngle,
    restore: (choices) => {
      if (sourceImage || result) return;
      setEngineId(choices.engineId);
      setSafeMode(choices.safeMode);
      setParams(choices.params);
      setGenerateBestAngles(choices.generateBestAngles);
    },
  });

  useEffect(() => {
    if (authLoading || user) return;
    if (guestExampleDismissed) return;
    if (sourceImage?.url) return;
    setSourceImage({
      id: 'guest-example:angle-stage',
      url: ANGLE_GUEST_EXAMPLE_SOURCE_URL,
      // Both the small input preview and its WebGL texture display this
      // public example. Keep the original URL for a later source handoff.
      previewUrl: getImageProps({ src: ANGLE_GUEST_EXAMPLE_SOURCE_URL, width: 320, height: 240, alt: '' }).props.src,
      width: 1600,
      height: 1200,
      name: copy.referenceName,
      source: 'example',
    });
  }, [authLoading, user, guestExampleDismissed, sourceImage?.url, copy.referenceName]);

  useEffect(() => {
    if (effectiveEngineId !== engineId) {
      setEngineId(effectiveEngineId);
    }
  }, [effectiveEngineId, engineId]);

  useEffect(() => {
    if (!result?.outputs?.length) {
      if (selectedOutputIndex !== 0) setSelectedOutputIndex(0);
      return;
    }
    if (selectedOutputIndex >= result.outputs.length) {
      setSelectedOutputIndex(0);
    }
  }, [result?.outputs, selectedOutputIndex]);

  useEffect(() => {
    if (!activeRecentJob?.outputs?.length) {
      if (activeRecentOutputIndex !== 0) setActiveRecentOutputIndex(0);
      return;
    }
    if (activeRecentOutputIndex >= activeRecentJob.outputs.length) {
      setActiveRecentOutputIndex(0);
    }
  }, [activeRecentJob?.outputs, activeRecentOutputIndex]);

  const {
    handleFileSelect,
    handleLibrarySelect,
    handleRemoveSource,
    handleSourceDrop,
    handleSourcePaste,
    handleUploadRequest,
  } = useAngleSourceImageHandlers({
    copy,
    fileInputRef,
    onAuthRequired: openAuthGate,
    setError,
    setGuestExampleDismissed,
    setLibraryModalOpen,
    setResult,
    setSelectedOutputIndex,
    setSourceDragActive,
    setSourceImage,
    setUploading,
    userPresent: Boolean(user),
  });

  const handleGenerate = useAngleGenerationRunner({
    copy,
    engineId,
    generateBestAngles,
    openAuthGate,
    params,
    safeMode,
    setError,
    setGenerating,
    setParams,
    setResult,
    setSelectedOutputIndex,
    sourceImage,
    user,
  });

  const handleAddOutputToLibrary = async (url: string, jobId?: string | null) => {
    if (!user) {
      openAuthGate();
      return;
    }
    setSavingOutputUrl(url);
    try {
      await saveImageToLibrary({
        url,
        jobId: jobId ?? result?.jobId ?? result?.requestId ?? result?.providerJobId ?? null,
        label: copy.angleOutputLabel,
        source: 'angle',
      });
    } catch (saveError) {
      if (isAuthRequiredError(saveError)) {
        openAuthGate();
        return;
      }
      setError(saveError instanceof Error ? saveError.message : copy.librarySaveFailed);
    } finally {
      setSavingOutputUrl((current) => (current === url ? null : current));
    }
  };

  if (authLoading || !storageHydrated) return <AngleLoadingShell />;

  if (!FEATURES.workflows.toolsSection) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <HeaderBar />
        <div className="flex flex-1 min-w-0 flex-col md:flex-row">
          <AppSidebar />
          <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
            <div className="w-full rounded-card border border-border bg-surface p-6">
              <h1 className="text-2xl font-semibold text-text-primary">{copy.disabledTitle}</h1>
              <p className="mt-2 text-sm text-text-secondary">{copy.disabledBody}</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <HeaderBar />
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <AppSidebar />
        <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
          <div className="mx-auto w-full max-w-[1480px] space-y-5">
            <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
              <ButtonLink href="/app/tools" variant="outline" linkComponent={Link} className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                {copy.back}
              </ButtonLink>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">{copy.title}</h1>
                <p className="mt-1 text-sm text-text-secondary">{copy.intro}</p>
              </div>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] xl:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)]">
              <AngleGenerationSettingsPanel
                copy={copy}
                engineId={engineId}
                engines={ENGINES}
                error={error}
                estimatedCostUsd={estimatedCostUsd}
                priceFailed={Boolean(priceError)}
                onRetryPrice={() => { void reloadPrice().catch(() => undefined); }}
                safeMode={safeMode}
                fileInputRef={fileInputRef}
                generateBestAngles={generateBestAngles}
                generating={generating}
                onAuthRequired={openAuthGate}
                onEngineIdChange={id => {
                  if (id === 'flux-multiple-angles' && params.tilt < 0) setParams({ ...params, tilt: 0 });
                  setEngineId(id);
                }}
                onFileSelect={handleFileSelect}
                onGenerate={handleGenerate}
                onGenerateBestAnglesChange={setGenerateBestAngles}
                onLibraryOpen={() => setLibraryModalOpen(true)}
                onParamsChange={chooseAngle}
                onRemoveSource={handleRemoveSource}
                onSourceDragActiveChange={setSourceDragActive}
                onSourceDrop={handleSourceDrop}
                onSourcePaste={handleSourcePaste}
                onUploadRequest={handleUploadRequest}
                params={params}
                selectedEngine={selectedEngine}
                sourceDragActive={sourceDragActive}
                sourceImage={sourceImage}
                uploading={uploading}
                userPresent={Boolean(user)}
              />

              <AngleOutputPanel
                copy={copy}
                generating={generating}
                locale={locale}
                onAddOutputToLibrary={handleAddOutputToLibrary}
                onRecentJobOpen={setActiveRecentJobId}
                onRecentOutputIndexReset={() => setActiveRecentOutputIndex(0)}
                onSelectedOutputIndexChange={setSelectedOutputIndex}
                recentAngleJobs={recentAngleJobs}
                result={result}
                savingOutputUrl={savingOutputUrl}
                selectedOutputIndex={selectedOutputIndex}
                params={params}
                onChooseShot={chooseAngle}
                guestExample={!user && sourceImage?.source === 'example'}
              />
            </div>
          </div>
        </main>
      </div>
      <AngleRecentJobModal
        copy={copy}
        job={activeRecentJob}
        locale={locale}
        onAddToLibrary={handleAddOutputToLibrary}
        onClose={() => setActiveRecentJobId(null)}
        onOutputIndexChange={setActiveRecentOutputIndex}
        outputIndex={activeRecentOutputIndex}
        savingOutputUrl={savingOutputUrl}
      />
      <ToolMediaHandoff userId={user?.id} destination="angle" locale={locale} onSelect={asset => handleLibrarySelect({ ...asset, width: asset.width ?? undefined, height: asset.height ?? undefined })} disabled={generating || uploading} />
      <AngleImageLibraryModal
        open={libraryModalOpen}
        userId={user?.id ?? null}
        onClose={() => setLibraryModalOpen(false)}
        onSelect={handleLibrarySelect}
        copy={copy}
      />
      <AngleAuthGateModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        loginRedirectTarget={loginRedirectTarget}
        copy={copy}
      />
    </div>
  );
}

function AngleLoadingShell() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <HeaderBar />
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <AppSidebar />
        <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
          <div className="w-full animate-pulse space-y-4 rounded-card border border-border bg-surface p-8">
            <div className="h-4 w-40 rounded bg-surface-2" />
            <div className="h-10 w-72 rounded bg-surface-2" />
            <div className="h-72 rounded bg-surface-2" />
          </div>
        </main>
      </div>
    </div>
  );
}
