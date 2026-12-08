import type { JobMediaReadAccess } from '@/lib/media-read-access';
import type { CustomerPricingSnapshot } from '@/lib/customer-pricing-snapshot';
import type { ImageRenderEntry } from '@/lib/image-renders';
import type { GenerationObservation } from '@/lib/generation-observation';
import type { Mode, PricingSnapshot } from '@/types/engines';
import type { VideoOperation } from '@/lib/video-operation';
import type { BillingProductKey, JobSurface } from '@/types/billing';

/** Account-owned accepted quote evidence projected by the jobs collection. */
export type ActivityOrigin = { kind: 'mcp' } | { kind: 'studio'; projectId: string };

export interface Job extends JobMediaReadAccess {
  jobId: string;
  surface?: JobSurface;
  billingProductKey?: BillingProductKey | null;
  settingsSnapshot?: unknown;
  activityOrigin?: ActivityOrigin | null;
  engineLabel: string;
  durationSec: number;
  prompt: string;
  thumbUrl?: string | null;
  videoUrl?: string;
  previewVideoUrl?: string | null;
  playbackVideoUrl?: string | null;
  outputPreparationState?: 'active' | 'manual_review';
  lastFrameUrl?: string | null;
  audioUrl?: string | null;
  readyVideoUrl?: string | null;
  createdAt: string;
  engineId?: string;
  generationMode?: Mode | null;
  operation?: VideoOperation;
  aspectRatio?: string;
  hasAudio?: boolean;
  canUpscale?: boolean;
  previewFrame?: string;
  batchId?: string | null;
  groupId?: string | null;
  iterationIndex?: number | null;
  iterationCount?: number | null;
  splitMode?: string | null;
  renderIds?: string[] | null;
  imageRenders?: ImageRenderEntry[];
  renderThumbUrls?: string[] | null;
  heroRenderId?: string | null;
  localKey?: string | null;
  status?: string;
  observation?: GenerationObservation;
  etaSource?: 'observed' | 'heuristic';
  progress?: number;
  message?: string | null;
  etaSeconds?: number | null;
  etaLabel?: string | null;
  finalPriceCents?: number;
  currency?: string;
  pricingSnapshot?: PricingSnapshot | CustomerPricingSnapshot;
  vendorAccountId?: string;
  paymentStatus?: string;
  stripePaymentIntentId?: string;
  stripeChargeId?: string;
  visibility?: 'public' | 'private';
  indexable?: boolean;
  curated?: boolean;
}

export interface JobsPage {
  ok: boolean;
  jobs: Job[];
  nextCursor: string | null;
}
