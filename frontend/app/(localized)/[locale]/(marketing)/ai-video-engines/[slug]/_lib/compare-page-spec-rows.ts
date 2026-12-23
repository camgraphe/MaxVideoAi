import { getFalEngineById } from '@/config/falEngines';
import { supportsSeedanceDraftSetup } from '@/lib/seedance-draft-setup';
import { SEEDANCE_FINAL_RESOLUTIONS } from '@/lib/seedance-workflow-contract';
import { compareDurationDetails, compareDurationLabels, compareExtensionLimit } from './compare-duration-copy';
import { formatMaxResolution } from './compare-page-spec-values';
import type {
  ComparePricingDisplay,
  CompareSpecValues,
  EngineCatalogEntry,
} from './compare-page-types';
import { isPending } from './compare-page-helpers';
import { compareDeliveryTime } from './compare-delivery-times';
import type { AppLocale } from '@/i18n/locales';
import type { ComparisonLatency } from '@/server/benchmark-lab-metrics';

export type CompareSpecRow = {
  key?: string;
  label: string;
  left: string;
  right: string;
  subline?: string | null;
  sublines?: string[];
  rightSubline?: string | null;
  rightSublines?: string[];
  kind?: 'latency';
};

const CAPABILITY_SCOREBOARD_KEYS = ['maxDuration', 'referenceImages', 'maxResolution', 'nativeDraft'] as const;

const capabilityLabels = {
  en: { referenceImages: 'Max images in reference mode', nativeDraft: 'Native Draft and finalization' },
  fr: { referenceImages: 'Maximum d’images en mode Références', nativeDraft: 'Draft natif et finalisation' },
  es: { referenceImages: 'Máximo de imágenes en modo Referencias', nativeDraft: 'Draft nativo y finalización' },
};

export function selectCapabilityScoreboardRows(rows: CompareSpecRow[]): CompareSpecRow[] {
  return CAPABILITY_SCOREBOARD_KEYS.flatMap(key => {
    const row = rows.find(candidate => candidate.key === key);
    if (!row) return [];
    const { label, left, right } = row;
    return [{ key, label, left, right }];
  });
}

function referenceImageLimit(entry: EngineCatalogEntry): string {
  const engine = getFalEngineById(entry.engineId)?.engine;
  if (engine && !engine.modes.includes('ref2v')) return 'Not supported';
  const schema = engine?.inputSchema;
  // An opening frame can share the image budget with the reference list.
  const budget = schema?.referenceBudget;
  if (budget?.modes?.includes('ref2v') && budget.maxByType?.image) return String(budget.maxByType.image);
  const fields = [...(schema?.required ?? []), ...(schema?.optional ?? [])];
  const field = fields.find(input => input.type === 'image' && input.modes?.includes('ref2v'));
  return field?.maxCount ? String(field.maxCount) : 'Data pending';
}

const DRAFT_FINAL_RESOLUTIONS = SEEDANCE_FINAL_RESOLUTIONS.map(resolution => resolution === '4k' ? '4K' : resolution).join(' / ');

function nativeDraft(entry: EngineCatalogEntry): string {
  return supportsSeedanceDraftSetup({ engineId: entry.engineId, mode: 't2v', iterations: 1, aspectRatio: '16:9' })
    ? `480p → ${DRAFT_FINAL_RESOLUTIONS}`
    : 'Not supported';
}

export function buildCompareSpecRows({
  left,
  right,
  leftSpecs,
  rightSpecs,
  leftPricingDisplay,
  rightPricingDisplay,
  pairHasNativeAudio,
  specLabels,
  activeLocale = 'en',
  leftLatency,
  rightLatency,
  withCapabilityScoreboard = false,
}: {
  left: EngineCatalogEntry;
  right: EngineCatalogEntry;
  leftSpecs: CompareSpecValues;
  rightSpecs: CompareSpecValues;
  leftPricingDisplay: ComparePricingDisplay;
  rightPricingDisplay: ComparePricingDisplay;
  pairHasNativeAudio: boolean;
  specLabels: Record<string, string>;
  activeLocale?: AppLocale;
  leftLatency?: ComparisonLatency | null;
  rightLatency?: ComparisonLatency | null;
  withCapabilityScoreboard?: boolean;
}): CompareSpecRow[] {
  const leftTime = compareDeliveryTime(left.modelSlug, leftLatency, activeLocale);
  const rightTime = compareDeliveryTime(right.modelSlug, rightLatency, activeLocale);
  const includesTrials = leftTime?.trial || rightTime?.trial;
  const context = (time: ReturnType<typeof compareDeliveryTime>) => {
    if (!time) return null;
    return includesTrials && 'median' in time ? `${time.median} · ${time.context}` : time.context;
  };
  const trialLabel = { en: 'Measured times', fr: 'Délais mesurés', es: 'Tiempos medidos' }[activeLocale];
  return [
    {
      label: specLabels.pricing ?? 'Pricing (MaxVideoAI)',
      left: leftPricingDisplay.headline,
      right: rightPricingDisplay.headline,
      subline: leftPricingDisplay.subline,
      sublines: leftPricingDisplay.secondaryLines,
      rightSubline: rightPricingDisplay.subline,
      rightSublines: rightPricingDisplay.secondaryLines,
    },
    { label: specLabels.textToVideo ?? 'Text-to-Video', left: leftSpecs.textToVideo, right: rightSpecs.textToVideo },
    { label: specLabels.imageToVideo ?? 'Image-to-Video', left: leftSpecs.imageToVideo, right: rightSpecs.imageToVideo },
    { label: specLabels.videoToVideo ?? 'Video-to-Video', left: leftSpecs.videoToVideo, right: rightSpecs.videoToVideo },
    { label: specLabels.firstLastFrame ?? 'First/Last frame', left: leftSpecs.firstLastFrame, right: rightSpecs.firstLastFrame },
    {
      label: specLabels.referenceImageStyle ?? 'Reference image / style reference',
      left: leftSpecs.referenceImageStyle,
      right: rightSpecs.referenceImageStyle,
    },
    { label: specLabels.referenceVideo ?? 'Reference video', left: leftSpecs.referenceVideo, right: rightSpecs.referenceVideo },
    {
      key: 'maxResolution',
      label: specLabels.maxResolution ?? 'Max resolution',
      left: withCapabilityScoreboard ? formatMaxResolution(left) : leftSpecs.maxResolution,
      right: withCapabilityScoreboard ? formatMaxResolution(right) : rightSpecs.maxResolution,
    },
    ...(withCapabilityScoreboard ? [
      { key: 'referenceImages', label: capabilityLabels[activeLocale].referenceImages, left: referenceImageLimit(left), right: referenceImageLimit(right) },
      { key: 'nativeDraft', label: capabilityLabels[activeLocale].nativeDraft, left: leftSpecs.nativeDraft ?? nativeDraft(left), right: rightSpecs.nativeDraft ?? nativeDraft(right) },
    ] : []),
    { key: 'maxDuration', label: compareDurationLabels(activeLocale).newClip, left: leftSpecs.maxDuration, right: rightSpecs.maxDuration,
      sublines: compareDurationDetails(leftSpecs, activeLocale), rightSublines: compareDurationDetails(rightSpecs, activeLocale) },
    ...([leftSpecs.extensionDuration, rightSpecs.extensionDuration].some(value => value && value !== 'Not supported') ? [{
      label: compareDurationLabels(activeLocale).extension,
      left: leftSpecs.extensionDuration ?? 'Data pending',
      right: rightSpecs.extensionDuration ?? 'Data pending',
      subline: compareExtensionLimit(leftSpecs.extensionCombinedLimit, activeLocale),
      rightSubline: compareExtensionLimit(rightSpecs.extensionCombinedLimit, activeLocale),
    }] : []),
    ...(leftTime || rightTime ? [{
      kind: 'latency' as const,
      label: includesTrials ? trialLabel : specLabels.observedMedian ?? 'Observed median (30 days)',
      left: leftTime?.value ?? '—',
      right: rightTime?.value ?? '—',
      subline: context(leftTime),
      rightSubline: context(rightTime),
      ...(leftTime?.lines.length && { sublines: [leftTime.context, ...leftTime.lines] }),
      ...(rightTime?.lines.length && { rightSublines: [rightTime.context, ...rightTime.lines] }),
    }] : []),
    { label: specLabels.aspectRatios ?? 'Aspect ratios', left: leftSpecs.aspectRatios, right: rightSpecs.aspectRatios },
    { label: specLabels.fpsOptions ?? 'FPS options', left: leftSpecs.fpsOptions, right: rightSpecs.fpsOptions },
    { label: specLabels.outputFormats ?? 'Output format', left: leftSpecs.outputFormats, right: rightSpecs.outputFormats },
    ...(pairHasNativeAudio
      ? [
          { label: specLabels.audioOutput ?? 'Audio output', left: leftSpecs.audioOutput, right: rightSpecs.audioOutput },
          {
            label: specLabels.nativeAudioGeneration ?? 'Native audio generation',
            left: leftSpecs.nativeAudioGeneration,
            right: rightSpecs.nativeAudioGeneration,
          },
          { label: specLabels.lipSync ?? 'Lip sync', left: leftSpecs.lipSync, right: rightSpecs.lipSync },
        ]
      : []),
    {
      label: specLabels.cameraMotionControls ?? 'Camera / motion controls',
      left: leftSpecs.cameraMotionControls,
      right: rightSpecs.cameraMotionControls,
    },
    { label: specLabels.watermark ?? 'Watermark', left: leftSpecs.watermark, right: rightSpecs.watermark },
  ].filter((row) => !(isPending(row.left) && isPending(row.right)));
}
