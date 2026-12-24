import type { ImageDisplay } from '@/lib/image-display';
import type { Mode, PricingSnapshot } from './engines';

export type ImageGenerationMode = Extract<Mode, 't2i' | 'i2i'>;

export interface CharacterReferenceSelection {
  id: string;
  jobId: string;
  imageUrl: string;
  thumbUrl?: string | null;
  prompt?: string | null;
  createdAt?: string | null;
  engineLabel?: string | null;
  outputMode?: 'portrait-reference' | 'character-sheet' | null;
  action?: 'generate' | 'full-body-fix' | 'lighting-variant' | null;
}

export interface ImageGenerationRequest {
  mode: ImageGenerationMode;
  prompt: string;
  numImages?: number;
  imageUrls?: string[];
  referenceImageSizes?: Array<{
    width?: number | null;
    height?: number | null;
  }>;
  characterReferences?: CharacterReferenceSelection[];
  allowIndex?: boolean;
  indexable?: boolean;
  visibility?: 'public' | 'private';
  seed?: number;
  outputFormat?: 'jpeg' | 'png' | 'webp';
  outputCompression?: number;
  quality?: 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'auto';
  complexity?: 'low' | 'medium' | 'high';
  background?: 'auto' | 'transparent' | 'opaque';
  style?: string;
  maskUrl?: string;
  enableWebSearch?: boolean;
  thinkingLevel?: 'minimal' | 'medium' | 'high';
  maxOutputTokens?: number;
  systemInstruction?: string;
  enableImageSearch?: boolean;
  limitGenerations?: boolean;
  watermark?: boolean;
  engineId?: string;
  membershipTier?: string;
  source?: 'storyboard' | 'storyboard_edit';
  storyboardScript?: import('@/lib/storyboard-script').StoryboardScript;
  storyboardOperation?: import('@/lib/storyboard-sequence').StoryboardOperation;
  metadata?: {
    storyboard?: {
      role?: 'board' | 'kling_first_frame';
      parentJobId?: string | null;
      targetModel?: 'seedance' | 'kling';
    };
  };
  jobId?: string;
  aspectRatio?: string;
  resolution?: string;
  customImageSize?: {
    width: number;
    height: number;
  } | null;
}

export interface GeneratedImage {
  sourceOutputId?: string;
  url: string;
  previewUrl?: string | null;
  imageDisplay?: ImageDisplay;
  thumbUrl?: string | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
}

export interface ImageGenerationResponse {
  ok: boolean;
  mode: ImageGenerationMode;
  images: GeneratedImage[];
  pending?: boolean;
  description?: string | null;
  jobId?: string;
  requestId?: string;
  providerJobId?: string;
  durationMs?: number;
  costCents?: number;
  currency?: string;
  engineId?: string;
  engineLabel?: string;
  pricing?: PricingSnapshot;
  paymentStatus?: string;
  thumbUrl?: string | null;
  aspectRatio?: string | null;
  resolution?: string | null;
  error?: {
    code: string;
    message: string;
    detail?: unknown;
  };
}

export interface CharacterReferencesResponse {
  ok: boolean;
  characters: CharacterReferenceSelection[];
  error?: string;
}
