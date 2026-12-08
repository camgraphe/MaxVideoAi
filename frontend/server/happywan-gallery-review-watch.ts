import { getFalEngineById } from '@/config/falEngines';
import type { AppLocale } from '@/i18n/locales';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { HAPPYWAN_ASPECT_RATIOS, parseHappyWanOutputDuration } from '@/lib/happywan';
import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX, isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import { getLocalizedModeLabel } from '@/lib/ltx-localization';
import { getPublicConfiguredEnginesByCategory } from '@/server/engines';
import type { SharedVideoPreview } from '@/lib/video-preview-group';
import { projectExampleWatchDetail, recordedTextScenario } from './example-watch-detail';
import { prepareExampleWatchDetailContext } from './example-watch-detail-loader';
import { formatAspectRatioLabel } from './fal-webhook-media';
import { canReadHappyWanGalleryReview, findHappyWanReviewClip, type HappyWanReviewClip } from './happywan-gallery-review';
import { asRecord } from './watch-page-signals/normalization';

const labels = {
  en: { model: 'Model', mode: 'Mode', duration: 'Video duration', resolution: 'Requested resolution', dimensions: 'Dimensions',
    aspectRatio: 'Video aspect ratio', requestedDuration: 'Requested duration', requestedAspect: 'Requested aspect ratio',
    audio: 'Audio', requestedAudio: 'Generate audio', on: 'On', off: 'Off', automatic: 'Automatic', provided: 'Provided',
    start_image_url: 'First frame', end_image_url: 'Last frame', video_url: 'Source video',
    reference_image_urls: 'Reference image', reference_video_urls: 'Reference video', reference_audio_urls: 'Reference audio' },
  fr: { model: 'Modèle', mode: 'Mode', duration: 'Durée de la vidéo', resolution: 'Résolution demandée', dimensions: 'Dimensions',
    aspectRatio: 'Format de la vidéo', requestedDuration: 'Durée demandée', requestedAspect: 'Format demandé',
    audio: 'Son', requestedAudio: 'Générer le son', on: 'Activé', off: 'Désactivé', automatic: 'Automatique', provided: 'Fourni',
    start_image_url: 'Première image', end_image_url: 'Dernière image', video_url: 'Vidéo source',
    reference_image_urls: 'Image de référence', reference_video_urls: 'Vidéo de référence', reference_audio_urls: 'Audio de référence' },
  es: { model: 'Modelo', mode: 'Modo', duration: 'Duración del vídeo', resolution: 'Resolución solicitada', dimensions: 'Dimensiones',
    aspectRatio: 'Relación de aspecto del vídeo', requestedDuration: 'Duración solicitada', requestedAspect: 'Relación de aspecto solicitada',
    audio: 'Audio', requestedAudio: 'Generar audio', on: 'Activado', off: 'Desactivado', automatic: 'Automática', provided: 'Adjunto',
    start_image_url: 'Primer fotograma', end_image_url: 'Último fotograma', video_url: 'Vídeo de origen',
    reference_image_urls: 'Imagen de referencia', reference_video_urls: 'Vídeo de referencia', reference_audio_urls: 'Audio de referencia' },
};

function reviewReaderContext(clip: HappyWanReviewClip, locale: AppLocale) {
  const { video, recording } = clip;
  const copy = labels[locale];
  const seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const time = (duration: number) => `${seconds.format(duration)} s`;
  const dimensions = video.outputWidth && video.outputHeight ? `${video.outputWidth} × ${video.outputHeight}` : null;
  const measuredAspect = video.outputWidth && video.outputHeight ? formatAspectRatioLabel(video.outputWidth, video.outputHeight) : video.aspectRatio;
  const core = asRecord(asRecord(video.settingsSnapshot)?.core);
  const requestedDuration = parseHappyWanOutputDuration(core?.durationSec);
  const requestedAspect = HAPPYWAN_ASPECT_RATIOS.find(aspect => aspect === core?.aspectRatio);
  const media = HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + video.id;
  const referenceCount = new Map<string, number>();
  const references = (recording?.references ?? []).map(reference => {
    const occurrence = (referenceCount.get(reference.slotId) ?? 0) + 1;
    referenceCount.set(reference.slotId, occurrence);
    const slotLabel = copy[reference.slotId as keyof typeof copy];
    const label = reference.slotId.startsWith('reference_') ? `${slotLabel} ${occurrence}` : slotLabel;
    return { key: reference.part, kind: reference.kind, label, alt: label, url: `${media}/${reference.part}`,
      durationSec: reference.durationSec };
  });
  return {
    references: references.map(({ durationSec: _durationSec, ...reference }) => reference),
    details: [
      { key: 'engine', label: copy.model, value: video.engineLabel },
      ...(video.generationMode ? [{ key: 'mode', label: copy.mode, value: getLocalizedModeLabel(video.generationMode, locale) }] : []),
      { key: 'duration', label: copy.duration, value: time(recording?.durationSec ?? video.durationSec) },
      ...(video.requestedResolution ? [{ key: 'resolution', label: copy.resolution, value: video.requestedResolution }] : []),
      ...(dimensions ? [{ key: 'dimensions', label: copy.dimensions, value: dimensions }] : []),
      ...(measuredAspect ? [{ key: 'aspectRatio', label: copy.aspectRatio, value: measuredAspect }] : []),
      { key: 'audio', label: copy.audio, value: video.hasAudio ? copy.on : copy.off },
    ],
    controls: [
      ...(requestedDuration !== undefined ? [{ key: 'requestedDuration', label: copy.requestedDuration, value: time(requestedDuration) }] : []),
      ...(requestedAspect ? [{ key: 'requestedAspect', label: copy.requestedAspect, value: requestedAspect === 'auto' ? copy.automatic : requestedAspect }] : []),
      ...(typeof core?.audio === 'boolean' ? [{ key: 'requestedAudio', label: copy.requestedAudio, value: core.audio ? copy.on : copy.off }] : []),
      ...references.map(reference => ({ key: reference.key, label: reference.label,
        value: reference.durationSec === null ? copy.provided : time(reference.durationSec) })),
    ],
  };
}

async function readRecordedReview(id: string, request?: Request) {
  if (!isHappyWanGalleryReviewId(id) || !await canReadHappyWanGalleryReview(request)) return null;
  return findHappyWanReviewClip(id, { includeRecording: true });
}

function hasRecordedText(clip: HappyWanReviewClip) {
  return clip.video.generationMode === 't2v' && clip.recording?.inputCount === 0 && Boolean(clip.video.prompt.trim());
}

/** Review and public watch use the same reader and quote projection after their respective access checks. */
export async function readHappyWanReviewWatch(id: string, request?: Request, locale: AppLocale = 'en'): Promise<ExampleWatchDetail | null> {
  const clip = await readRecordedReview(id, request);
  if (!clip) return null;
  const { video } = clip;
  const textOnly = hasRecordedText(clip);
  const context = textOnly ? await prepareExampleWatchDetailContext().catch(() => null) : null;
  return projectExampleWatchDetail(video, null, context?.quote ?? (async () => { throw new Error('Review quote unavailable'); }),
    context?.engines ?? [], undefined, {
      ...reviewReaderContext(clip, locale), watchHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id,
      engineBrandId: getFalEngineById(video.engineId)?.brandId, textOnly,
    });
}

/** Workspace can hydrate an explicitly chosen text draft without obtaining any input media. */
export async function readHappyWanReviewWorkspaceSource(id: string, request: Request): Promise<SharedVideoPreview | null> {
  const clip = await readRecordedReview(id, request);
  if (!clip || !hasRecordedText(clip)) return null;
  const { video } = clip;
  const engines = await getPublicConfiguredEnginesByCategory('video');
  if (!recordedTextScenario(video, engines)) return null;
  return {
    id, engineId: video.engineId, engineLabel: video.engineLabel, prompt: video.prompt, promptExcerpt: video.promptExcerpt,
    durationSec: video.durationSec, aspectRatio: video.aspectRatio, hasAudio: video.hasAudio, createdAt: video.createdAt,
    requestedResolution: video.requestedResolution, generationMode: 't2v',
    outputWidth: video.outputWidth ?? undefined, outputHeight: video.outputHeight ?? undefined,
    videoUrl: video.videoUrl, thumbUrl: video.thumbUrl, previewVideoUrl: video.previewVideoUrl,
  };
}
