import type { ModerationSurface as AdminModerationSurface } from '@/lib/admin/moderation-filters';

export type PlaylistOption = {
  id: string;
  name: string;
  slug: string;
  usageTargets?: string[];
  path?: string | null;
  surface?: 'image' | 'audio' | 'video';
  supportsCuration?: boolean;
};

export type PlaylistTag = {
  id: string;
  name: string;
};

export type PublicationState = 'published' | 'private' | 'legacy-mismatch';
export type ModerationBucket = import('@/lib/admin/moderation-filters').ModerationBucket;
export type ModerationSurface = AdminModerationSurface;
export type ModerationViewMode = 'wall' | 'table';

export type ModerationVideo = {
  id: string;
  userId: string | null;
  status?: string | null;
  message?: string;
  updatedAt?: string;
  engineId: string;
  engineLabel: string;
  durationSec: number;
  prompt: string;
  thumbUrl?: string;
  videoUrl?: string;
  originalUrl?: string;
  audioUrl?: string;
  media?: import('@/lib/admin/moderation-media').ReviewMedia[];
  canPublish?: boolean;
  starterCompatible?: boolean;
  aspectRatio?: string;
  createdAt: string;
  visibility: 'public' | 'private';
  indexable: boolean;
  featured?: boolean;
  assignedPlaylists?: PlaylistTag[];
  seoWatch: boolean;
  publicationState: PublicationState;
  isPublishedOnSite: boolean;
  hasLegacyMismatch: boolean;
};
