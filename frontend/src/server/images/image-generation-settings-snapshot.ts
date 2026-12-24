import type {
  CharacterReferenceSelection,
  ImageGenerationRequest,
  ImageGenerationMode,
} from '@/types/image-generation';
import type { FalEngineEntry } from '@/config/falEngines';
import type { JobSurface } from '@/types/billing';
import type { GptImage2ImageSize } from '@/lib/image/gptImage2';

export function buildDefaultSettingsSnapshot(args: {
  surface: JobSurface;
  nano21Settings?: import('@/lib/nano-banana-2-1').Nano21Settings;
  engineEntry: FalEngineEntry;
  mode: ImageGenerationMode;
  prompt: string;
  numImages: number;
  resolvedAspectRatio: string | null;
  resolution: string;
  customImageSize: GptImage2ImageSize | null;
  normalizedSeed: number | null;
  outputFormat: string | null;
  outputCompression?: number;
  quality: string | null;
  background: string | null;
  complexity?: string;
  style: string | null;
  maskUrl: string | null;
  enableWebSearch: boolean;
  thinkingLevel: string | null;
  limitGenerations: boolean;
  watermark: boolean;
  imageUrls: string[];
  characterReferences: CharacterReferenceSelection[];
  storyboardScript?: ImageGenerationRequest['storyboardScript'];
  storyboardSequence?: import('@/lib/storyboard-sequence').StoryboardSequence;
  metadata?: ImageGenerationRequest['metadata'] | null;
  membershipTier?: string;
  visibility: 'public' | 'private';
  indexable: boolean;
}): unknown {
  return {
    schemaVersion: 1,
    surface: args.surface,
    engineId: args.engineEntry.id,
    engineLabel: args.engineEntry.marketingName,
    inputMode: args.mode,
    prompt: args.prompt,
    core: {
      numImages: args.numImages,
      aspectRatio: args.resolvedAspectRatio ?? null,
      resolution: args.resolution,
      customImageSize: args.customImageSize,
      seed: args.normalizedSeed,
      outputFormat: args.outputFormat,
      ...(args.outputCompression === undefined ? {} : { outputCompression: args.outputCompression }),
      quality: args.quality,
      background: args.background,
      ...(args.complexity ? { complexity: args.complexity } : {}),
      style: args.style,
      maskUrl: args.maskUrl,
      enableWebSearch: args.enableWebSearch,
      thinkingLevel: args.thinkingLevel,
      limitGenerations: args.limitGenerations,
      watermark: args.watermark,
      ...(args.nano21Settings ? { ...args.nano21Settings, thinkingLevel: args.thinkingLevel } : {}),
    },
    refs: {
      imageUrls: args.imageUrls,
      characterReferences: args.characterReferences,
    },
    ...(args.storyboardScript ? { storyboardScript: args.storyboardScript } : {}),
    ...(args.storyboardSequence ? { storyboardSequence: args.storyboardSequence } : {}),
    ...(args.metadata?.storyboard ? { storyboard: args.metadata.storyboard } : {}),
    meta: {
      memberTier: args.membershipTier ?? null,
      visibility: args.visibility,
      indexable: args.indexable,
    },
  };
}
