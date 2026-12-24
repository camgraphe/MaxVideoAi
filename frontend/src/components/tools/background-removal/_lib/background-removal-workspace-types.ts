import type { ToolAssetRef } from '@/lib/toolbox/contract';
import type { BackgroundRemovalToolOutput, BackgroundRemovalToolResponse } from '@/types/tools-background-removal';
import type { Job } from '@/types/jobs';
import type { MediaReadAccess } from '@/lib/media-read-access';

export type BackgroundRemovalVideoMetadata = {
  width: number | null;
  height: number | null;
  durationSec: number;
  fps?: number | null;
};

export type BackgroundRemovalSourceAsset = MediaReadAccess & {
  assetId?: string;
  ref?: ToolAssetRef;
  sourceOutputId?: string | null;
  id?: string | null;
  jobId?: string | null;
  url: string;
  name?: string | null;
  mime?: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  thumbUrl?: string | null;
};

export type BackgroundRemovalResult = BackgroundRemovalToolResponse & {
  transparentWebm?: boolean;
  output?: BackgroundRemovalToolOutput | null;
};

export type BillingProductResponse = {
  ok?: boolean;
  error?: string;
  product?: {
    productKey: string;
    currency: string;
    unitPriceCents: number;
    active: boolean;
  } | null;
};

export type MediaLibraryAssetResponse = {
  ok?: boolean;
  assets?: Array<MediaReadAccess & {
    id: string;
    assetId?: string;
    sourceOutputId?: string | null;
    ref?: ToolAssetRef;
    kind: 'image' | 'video' | 'audio';
    url: string;
    thumbUrl?: string | null;
    mimeType?: string | null;
    width?: number | null;
    height?: number | null;
    source?: string | null;
    sourceJobId?: string | null;
    createdAt?: string;
    metadata?: Record<string, unknown>;
  }>;
  error?: string;
};

export type RecentBackgroundRemovalResult = {
  job: Job;
  transparentWebm?: boolean;
  url: string;
  thumbUrl?: string | null;
  mimeType?: string | null;
  createdAt: string;
  engineLabel: string;
  totalCents?: number | null;
  currency?: string | null;
};
