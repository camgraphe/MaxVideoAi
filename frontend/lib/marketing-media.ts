export const MAX_MARKETING_IMPORT_BODY_BYTES = 2 * 1024 ** 2;

export const REVIEWED_HAPPYWAN_EXAMPLE = {
  videoId: 'mfal_5fb5e2916b18bd3ffede33025ed64b2c5155a31a5fff0bf14a73b18fd5c52166',
  collectionSlug: 'family-happywan',
  placement: 'reviewed-happywan',
} as const;

export type MarketingImportPreview = {
  videoId: string;
  name: string;
  durationSec: number;
  resolution: string | null;
  width: number | null;
  height: number | null;
  fileCount: number;
};

export type MarketingMediaFile = {
  sourceUrl: string;
  url: string;
  key: string;
  sizeBytes: number;
  mime: string;
  sha256: string;
};
export type MarketingPlacement = {
  label: string;
  href?: string;
  kind: 'playlist' | 'homepage' | 'watch' | 'authored' | 'public';
};
export type MarketingMediaItem = {
  videoId: string;
  sourceKind: 'job' | 'import' | 'byteplus' | 'fal';
  state: 'copying' | 'ready' | 'failed' | 'deleting' | 'deleted';
  visibility: 'public' | 'private';
  indexable: boolean;
  prompt: string;
  engineLabel: string;
  videoUrl?: string;
  thumbUrl?: string;
  sizeBytes: number;
  createdAt: string;
  error?: string;
  copyActive?: boolean;
  placements: MarketingPlacement[];
  recreationSnapshot?: Record<string, unknown>;
};
