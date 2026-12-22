import { resolveOperationVideoSupport } from '@/lib/marketing/video-operation-specs';
import { getFalEngineById } from '@/config/falEngines';
import { localizeCapabilityDetail } from '@/lib/marketing/spec-capability-copy';
import type { AppLocale } from '@/i18n/locales';
import { formatCompareDurations } from './compare-duration-copy';
import type { CompareSpecValues, EngineCatalogEntry } from './compare-page-types';

export function formatMaxResolution(entry: EngineCatalogEntry) {
  const resolutions = entry.engine?.resolutions ?? [];
  if (resolutions.some((value) => /4k/i.test(String(value)))) return '4K';
  if (resolutions.some((value) => /2k/i.test(String(value)))) return '2K';
  const numeric = resolutions
    .map((value) => {
      const raw = String(value).toLowerCase();
      const matchK = raw.match(/(\d+)\s*k/);
      if (matchK) return Number(matchK[1]) * 1000;
      const matchP = raw.match(/(\d+)\s*p/);
      return matchP ? Number(matchP[1]) : null;
    })
    .filter((value): value is number => value != null);
  if (!numeric.length) return resolutions.join(', ') || 'Data pending';
  const max = Math.max(...numeric);
  return `${max}p`;
}

export function formatDuration(entry: EngineCatalogEntry) {
  const max = entry.engine?.maxDurationSec;
  return typeof max === 'number' ? `${max}s max` : 'Data pending';
}

export function formatAspectRatios(entry: EngineCatalogEntry) {
  const ratios = entry.engine?.aspectRatios ?? [];
  return ratios.length ? ratios.join(' / ') : 'Data pending';
}

export function formatFps(entry: EngineCatalogEntry) {
  const fps = entry.engine?.fps ?? [];
  return fps.length ? fps.join(' / ') : 'Data pending';
}

export function resolveStatus(value?: boolean | null) {
  if (value === true) return 'Supported';
  if (value === false) return 'Not supported';
  return 'Data pending';
}

export function resolveModeSupported(entry: EngineCatalogEntry, mode: string) {
  const modes = entry.engine?.modes ?? [];
  if (!modes.length) return 'Data pending';
  return modes.includes(mode) ? 'Supported' : 'Not supported';
}

export function resolveVideoToVideoSupport(entry: EngineCatalogEntry) {
  const modes = entry.engine?.modes ?? [];
  if (!modes.length) return 'Data pending';
  if (modes.includes('v2v') && modes.includes('reframe')) return 'Supported (modify / reframe workflows)';
  if (modes.includes('v2v')) return 'Supported';
  if (modes.includes('reframe')) return 'Supported (reframe workflow)';
  if (modes.includes('extend') || modes.includes('retake')) {
    return 'Supported (extend / retake workflows)';
  }
  return 'Not supported';
}

export function resolveFirstLastSupport(entry: EngineCatalogEntry) {
  const modes = entry.engine?.modes ?? [];
  if (modes.includes('fl2v')) return 'Supported';
  if (entry.engine?.keyframes != null) return resolveStatus(entry.engine.keyframes);
  return modes.length ? 'Not supported' : 'Data pending';
}

export function resolveReferenceImageSupport(entry: EngineCatalogEntry) {
  const modes = entry.engine?.modes ?? [];
  if (!modes.length) return 'Data pending';
  if (modes.includes('ref2v') || modes.includes('r2v')) return 'Supported (multi reference stills)';
  if (modes.includes('i2v')) return 'Supported (single start image)';
  return 'Not supported';
}

export function resolveReferenceVideoSupport(entry: EngineCatalogEntry) {
  const modes = entry.engine?.modes ?? [];
  if (!modes.length) return 'Data pending';
  if (modes.includes('v2v') || modes.includes('reframe')) {
    return 'Supported (source clip for modify / reframe)';
  }
  if (modes.includes('r2v')) return 'Supported';
  if (modes.includes('extend') || modes.includes('retake')) {
    return 'Supported (source clip for extend / retake)';
  }
  return 'Not supported';
}

export function isPending(value: string) {
  return value.trim().toLowerCase() === 'data pending';
}

export function buildSpecValues(
  entry: EngineCatalogEntry,
  specs: Record<string, unknown> | undefined
): CompareSpecValues {
  const runtime = getFalEngineById(entry.engineId);
  const maxDuration = runtime?.engine.maxDurationSec ?? entry.engine?.maxDurationSec ?? 0;
  const durations = (runtime?.modes ?? []).flatMap(({ mode, ui }) => {
    const duration = ui.duration;
    if (!duration) return [];
    const seconds = 'options' in duration
      ? duration.options.map(value => Number.parseFloat(String(value))).filter(value => Number.isFinite(value) && value > 0)
      : Array.from({ length: maxDuration - duration.min + 1 }, (_, index) => duration.min + index);
    return seconds.length ? [{ mode, seconds }] : [];
  });
  const generationDurations = durations.filter(({ mode }) => ['t2v', 'i2v', 'fl2v', 'ref2v', 'r2v', 'a2v'].includes(mode));
  const extension = durations.find(({ mode }) => mode === 'extend');
  return {
    generationDurations,
    nativeDraft: typeof specs?.nativeDraft === 'string' ? specs.nativeDraft : undefined,
    extensionDuration: extension ? formatCompareDurations(extension.seconds) : resolveModeSupported(entry, 'extend') === 'Not supported' ? 'Not supported' : undefined,
    extensionCombinedLimit: runtime?.engine.inputSchema?.constraints?.maxSourcePlusOutputDurationSec,
    textToVideo: resolveKeySpecValue(specs, 'textToVideo', resolveModeSupported(entry, 't2v')),
    imageToVideo: resolveKeySpecValue(specs, 'imageToVideo', resolveModeSupported(entry, 'i2v')),
    videoToVideo: resolveOperationVideoSupport(runtime?.engine) ?? resolveKeySpecValue(specs, 'videoToVideo', resolveVideoToVideoSupport(entry)),
    firstLastFrame: resolveKeySpecValue(specs, 'firstLastFrame', resolveFirstLastSupport(entry)),
    referenceImageStyle: resolveKeySpecValue(specs, 'referenceImageStyle', resolveReferenceImageSupport(entry)),
    referenceVideo: resolveKeySpecValue(specs, 'referenceVideo', resolveReferenceVideoSupport(entry)),
    maxResolution: resolveKeySpecValue(specs, 'maxResolution', formatMaxResolution(entry)),
    maxDuration: generationDurations.length ? `${Math.max(...generationDurations.flatMap(value => value.seconds))} s` : resolveKeySpecValue(specs, 'maxDuration', formatDuration(entry)),
    aspectRatios: resolveKeySpecValue(specs, 'aspectRatios', formatAspectRatios(entry)),
    fpsOptions: resolveKeySpecValue(specs, 'fpsOptions', formatFps(entry)),
    outputFormats: resolveKeySpecValue(specs, 'outputFormats', 'Data pending'),
    audioOutput: resolveKeySpecValue(specs, 'audioOutput', resolveStatus(entry.engine?.audio)),
    nativeAudioGeneration: resolveKeySpecValue(specs, 'nativeAudioGeneration', resolveStatus(entry.engine?.audio)),
    lipSync: resolveKeySpecValue(specs, 'lipSync', resolveStatus(entry.features?.lipsync?.value)),
    cameraMotionControls: resolveKeySpecValue(
      specs,
      'cameraMotionControls',
      resolveStatus(entry.engine?.motionControls)
    ),
    watermark: resolveKeySpecValue(specs, 'watermark', 'No (MaxVideoAI)'),
  };
}

export function resolveKeySpecValue(
  specs: Record<string, unknown> | undefined,
  key: string,
  fallback: string
): string {
  if (!specs || !(key in specs)) return fallback;
  const value = (specs as Record<string, unknown>)[key];
  if (Array.isArray(value)) {
    return value.length ? value.join(' / ') : fallback;
  }
  if (value == null) return fallback;
  const normalized = String(value).trim();
  if (/^(yes|true)$/i.test(normalized)) return 'Supported';
  if (/^(no|false)$/i.test(normalized)) return 'Not supported';
  return normalized;
}

export function localizeSpecDetailValue(
  value: string,
  locale: AppLocale,
  labels: { pending: string; supported: string; notSupported: string }
): string {
  const normalized = value.trim();
  const lower = normalized.toLowerCase();
  // These limits are scoped to this comparison, not to the provider's entire product.
  if (lower === 'not exposed in current maxvideoai route' || /^not exposed in current .+ endpoint set$/.test(lower)) {
    return { en: 'Not included in this mode', fr: 'Non inclus dans ce mode', es: 'No incluido en este modo' }[locale];
  }
  if (lower === 'not supported (no video input on this maxvideoai route)') return labels.notSupported;
  if (lower === 'provider video-edit input is not exposed in current maxvideoai route') {
    return { en: 'No source video in this mode', fr: 'Sans vidéo source dans ce mode', es: 'Sin video de origen en este modo' }[locale];
  }
  if (lower === 'supported by xai for video editing; not exposed in current maxvideoai route') {
    return {
      en: 'xAI offers editing separately from this generation mode',
      fr: 'xAI propose le montage séparément de ce mode de génération',
      es: 'xAI ofrece la edición por separado de este modo de generación',
    }[locale];
  }
  if (lower === 'native audio/dialogue supported; element voice control not exposed yet') {
    return {
      en: 'Native sound and dialogue, without per-element voice controls',
      fr: 'Son et dialogues natifs, sans réglage de la voix par élément',
      es: 'Audio y diálogos nativos, sin control de voz por elemento',
    }[locale];
  }
  const capability = localizeCapabilityDetail(normalized, locale);
  if (capability !== null) return capability;
  if (lower === 'supported') return labels.supported;
  if (lower === 'not supported') return labels.notSupported;
  if (lower === 'data pending') return labels.pending;
  if (lower.startsWith('supported (') && normalized.endsWith(')')) {
    const detail = normalized.slice(normalized.indexOf('(') + 1, -1);
    return `${labels.supported} (${localizeSpecDetailValue(detail, locale, labels)})`;
  }
  if (lower.startsWith('not supported (') && normalized.endsWith(')')) {
    const detail = normalized.slice(normalized.indexOf('(') + 1, -1);
    return `${labels.notSupported} (${localizeSpecDetailValue(detail, locale, labels)})`;
  }
  if (lower === 'prompt-based only') {
    return locale === 'fr' ? 'Via prompt uniquement' : locale === 'es' ? 'Solo mediante prompt' : normalized;
  }
  if (lower === 'single start image') {
    return locale === 'fr' ? 'une seule image de départ' : locale === 'es' ? 'una sola imagen inicial' : normalized;
  }
  if (lower === 'multi reference stills') {
    return locale === 'fr'
      ? 'plusieurs images de référence'
      : locale === 'es'
        ? 'varias imágenes de referencia'
        : normalized;
  }
  if (lower === 'source clip for extend / retake') {
    return locale === 'fr'
      ? 'clip source pour extension / retake'
      : locale === 'es'
        ? 'clip fuente para extensión / retake'
        : normalized;
  }
  if (lower === 'source clip for modify / reframe') {
    return locale === 'fr'
      ? 'clip source pour modify / reframe'
      : locale === 'es'
        ? 'clip fuente para modify / reframe'
        : normalized;
  }
  if (lower === 'start + end image in i2v') {
    return locale === 'fr'
      ? 'image de départ + image de fin en image → vidéo'
      : locale === 'es'
        ? 'imagen inicial + imagen final en imagen → video'
        : normalized;
  }
  if (lower === 'reframe workflow') {
    return locale === 'fr' ? 'workflow reframe' : locale === 'es' ? 'flujo reframe' : normalized;
  }
  if (lower === 'modify / reframe workflows') {
    return locale === 'fr'
      ? 'workflows modify / reframe'
      : locale === 'es'
        ? 'flujos modify / reframe'
        : normalized;
  }
  if (lower === 'extend / retake workflows') {
    return locale === 'fr'
      ? 'workflows extension / retake'
      : locale === 'es'
        ? 'flujos de extensión / retake'
        : normalized;
  }
  if (lower === 'no (maxvideoai)') {
    return locale === 'fr' ? 'Non (MaxVideoAI)' : locale === 'es' ? 'No (MaxVideoAI)' : normalized;
  }
  if (lower === 'not listed for native 4k route') {
    return locale === 'fr'
      ? 'Non listé pour la route 4K native'
      : locale === 'es'
        ? 'No listado para la ruta 4K nativa'
        : 'Not listed for native 4K route';
  }
  return value;
}
