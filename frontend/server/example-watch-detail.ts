import { distinctPromptNote } from '@/lib/seo/watch-prompt';
import { projectPublicVideoAnalyticsPath } from '@/lib/analytics/public-video';
import type { EngineCaps } from '@/types/engines';
import { normalizeEngineId } from '@/lib/engine-alias';
import type { VideoSeoEditorialEntry } from '@/config/video-seo-editorial';
import { buildExampleRecreationHref, parseExampleRecreationSettings, publicExampleResolution } from '@/lib/example-recreation';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { canRecreatePublicExample } from '@/lib/public-example-recreation';
import { buildExampleComparisonQuotes, type ExampleQuoteProvider } from './example-comparison-quotes';
import type { WatchPageDerivedSignals } from './watch-page-signals';
import { deriveWatchPageSignals } from './watch-page-signals';
import { parseSnapshot } from './watch-page-signals/snapshot';
import type { GalleryVideo } from './videos-normalization';
import { buildExampleRecreationSnapshot } from '@/app/(core)/(workspace)/app/_lib/workspace-example-recreation';
import { isMagiReviewJob } from './magi-2-publications';
import { reviewedExamplePricingContext } from './reviewed-example-pricing';
import { readPublicMarketingWatchReferences, recordedMarketingWatchRecipe } from './marketing-media/public-watch-references';

/** Submitted controls describe recreation; encoded dimensions still describe the output. */
export function recordedTextScenario(video: GalleryVideo, engines: EngineCaps[]) {
  const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  const settings = record(video.settingsSnapshot);
  const core = record(settings?.core);
  if (!settings || !core || settings.schemaVersion !== 1 || settings.surface !== 'video' ||
    settings.engineId !== video.engineId || settings.inputMode !== 't2v' || settings.prompt !== video.prompt ||
    core.durationSec !== video.durationSec || typeof core.durationSec !== 'number' ||
    typeof core.resolution !== 'string' || typeof core.aspectRatio !== 'string' || typeof core.audio !== 'boolean') return null;
  const href = buildExampleRecreationHref(video.id, video.engineId, {
    durationSec: core.durationSec, resolution: core.resolution, aspectRatio: core.aspectRatio, audio: core.audio, mode: 't2v',
  });
  const query = href.split('?')[1];
  const shared = { ...video, outputWidth: video.outputWidth ?? undefined, outputHeight: video.outputHeight ?? undefined };
  return buildExampleRecreationSnapshot(shared, query, engines) ? parseExampleRecreationSettings(new URLSearchParams(query)) : null;
}

type AuthorizedReview = Pick<ExampleWatchDetail, 'watchHref' | 'references' | 'engineBrandId'> &
  Pick<ExampleWatchDetail['context'], 'details' | 'controls'> & { textOnly: boolean };

/** Projects the reader DTO. The optional review inputs must already be authorized by their route. */
export async function projectExampleWatchDetail(video: GalleryVideo, editorial: VideoSeoEditorialEntry | null, quote: ExampleQuoteProvider, engines: EngineCaps[], preparedSignals?: WatchPageDerivedSignals, review?: AuthorizedReview): Promise<ExampleWatchDetail | null> {
  if (!video.videoUrl || (review ? video.visibility !== 'private' || video.indexable : video.visibility !== 'public' || !video.indexable)) return null;
  const signals = preparedSignals ?? deriveWatchPageSignals({ video, editorial });
  const snapshot = parseSnapshot(video);
  const measuredResolution = publicExampleResolution(video.outputWidth ?? undefined, video.outputHeight ?? undefined);
  // Legacy fallback uses measured output; unknown sizes remain unknown.
  const resolution = video.outputWidth && video.outputHeight ? measuredResolution : snapshot.core.resolution;
  const ratio = video.outputWidth && video.outputHeight ? video.outputWidth / video.outputHeight : Number((snapshot.core.aspectRatio ?? '').split(':')[0]) / Number((snapshot.core.aspectRatio ?? '').split(':')[1]);
  const aspectRatio = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'].find(value => {
    const [w, h] = value.split(':').map(Number); return Math.abs(ratio / (w / h) - 1) < 0.02;
  });
  const proposed = { durationSec: video.durationSec, resolution: resolution ?? '', aspectRatio: aspectRatio ?? '', audio: video.hasAudio, mode: 't2v' as const };
  const marketingRecipe = review ? null : recordedMarketingWatchRecipe(video);
  const recordedNonText = Boolean(video.hasUnsharedReferences || (marketingRecipe && video.generationMode !== 't2v'));
  const recorded = !recordedNonText && (!review || review.textOnly) ? recordedTextScenario(video, engines) : null;
  const scenario = review || recordedNonText ? recorded : recorded ?? parseExampleRecreationSettings(new URLSearchParams(buildExampleRecreationHref(video.id, video.engineId, proposed).split('?')[1]));
  const inputContext = recordedNonText ? reviewedExamplePricingContext(video, engines.find(engine => engine.id === video.engineId)) : null;
  const [quotes, copiedReferences, inputPrice] = await Promise.all([
    (!review && !recordedNonText) || scenario ? buildExampleComparisonQuotes(video, scenario, quote, engines) : [],
    readPublicMarketingWatchReferences(video, marketingRecipe),
    inputContext ? quote(inputContext).catch(() => null) : null,
  ]);
  const copiedUrls = new Set(copiedReferences.map(reference => reference.url));
  const editorialReferences = signals.sourceImages.flatMap(({ key, label, url, alt, thumbUrl }) =>
    copiedUrls.has(url) ? [] : [{ key, label, url, alt, ...(thumbUrl ? { thumbUrl } : {}) }]);
  const recreateHref = review
    ? scenario ? buildExampleRecreationHref(video.id, video.engineId, scenario) : null
    : canRecreatePublicExample(video.engineId) && engines.some(engine => engine.id === (normalizeEngineId(video.engineId) ?? video.engineId)) ? signals.recreatePath : null;
  // PostgreSQL can return Date objects despite the legacy GalleryVideo string type.
  // Keep this public DTO identical over RSC and JSON, including the <time> attribute.
  // The prompt explanation is editorial copy, never a source-image permission.
  const promptBreakdown = review ? null : distinctPromptNote(signals.promptBreakdown, signals.intro, signals.promptText);
  const createdAt = video.createdAt ? new Date(video.createdAt) : null;
  return {
    id: video.id, title: review ? video.promptExcerpt || video.engineLabel : signals.title,
    prompt: review ? video.prompt : signals.promptText, videoUrl: video.videoUrl,
    posterUrl: video.thumbUrl ?? null, engineLabel: signals.engineLabel,
    ...(review ? { privatePreview: true as const, engineBrandId: review.engineBrandId, requestedResolution: video.requestedResolution } : {}),
    ...(marketingRecipe && video.requestedResolution ? { requestedResolution: video.requestedResolution } : {}),
    analyticsPath: review ? null : projectPublicVideoAnalyticsPath(signals),
    watchHref: review?.watchHref ?? new URL(signals.canonicalUrl).pathname, modelHref: signals.modelPath,
    recreateHref,
    aspectRatio: signals.aspectRatio ?? video.aspectRatio ?? '16:9',
    durationSec: video.durationSec, hasAudio: video.hasAudio,
    historicalCost: !isMagiReviewJob(video.engineId, video.id) && typeof video.finalPriceCents === 'number' && video.currency ? { amountCents: video.finalPriceCents, currency: video.currency } : null,
    scenario, quotes,
    ...(inputPrice && Number.isSafeInteger(inputPrice.totalCents) && inputPrice.totalCents >= 0 && inputPrice.currency?.trim()
      ? { inputPrice: { amountCents: inputPrice.totalCents, currency: inputPrice.currency } } : {}),
    ...(!review && scenario && signals.mode && signals.mode !== 't2v' ? { textOnlyProposal: true as const } : {}),
    references: review?.references ?? [...copiedReferences, ...editorialReferences],
    context: {
      intro: signals.intro, promptBreakdown,
      visualContext: review ? null : distinctPromptNote(signals.seoPromptContext, signals.intro, promptBreakdown, signals.promptText),
      negativePrompt: signals.negativePrompt,
      createdAt: createdAt && Number.isFinite(createdAt.getTime()) ? createdAt.toISOString() : '',
      details: review?.details ?? signals.detailRows, controls: review ? [...signals.promptRows, ...review.controls] : [...signals.promptRows,...signals.inputRows],
      highlights: signals.whatThisShows, notes: signals.promptImprovementNotes, engineDescription: signals.engineDescription,
      engineBadges: signals.engineBadges, compareLinks: signals.compareLinks, keyframes: review ? null : video.keyframeUrls ?? null,
    },
  };
}
