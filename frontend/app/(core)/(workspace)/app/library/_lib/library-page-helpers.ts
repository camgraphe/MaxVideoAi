import type { AssetBrowserAsset } from '@/components/library/AssetLibraryBrowser';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import { translateError } from '@/lib/error-messages';
import {
  buildMediaLibraryAssetsKey,
  fetchMediaLibraryAssets,
  type MediaLibraryAsset,
  type MediaLibraryAssetsResponse,
} from '@/lib/media-library-client';

export type LibraryView = 'all' | 'saved' | 'review';
export type LibraryKind = 'image' | 'video' | 'audio';
export type SavedAssetSource = 'all' | 'upload' | 'generated' | 'storyboard' | 'character' | 'angle' | 'upscale' | 'background-removal';

export type LibraryEntry = {
  view: LibraryView;
  kind: LibraryKind | 'all';
  jobId: string | null;
};

export function resolveLibraryEntry(params: Pick<URLSearchParams, 'get'> | null): LibraryEntry {
  const view = params?.get('view') === 'review' ? 'review' : params?.get('view') === 'saved' ? 'saved' : 'all';
  const requestedKind = params?.get('kind');
  const kind: LibraryKind | 'all' = requestedKind === 'video' || requestedKind === 'audio' || requestedKind === 'image' ? requestedKind : 'all';
  const requestedJobId = params?.get('job');
  const jobId = requestedJobId
    && requestedJobId === requestedJobId.trim()
    && requestedJobId.length <= 256
    ? requestedJobId
    : null;
  return { view, kind, jobId };
}

export type UserAsset = MediaLibraryAsset;

export type RecentOutput = {
  id: string;
  jobId: string;
  url: string;
  thumbUrl?: string | null;
  previewUrl?: string | null;
  playbackVideoUrl?: string | null;
  role?: 'last_frame';
  kind: 'image' | 'video' | 'audio';
  mime?: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  position?: number | null;
  status?: string | null;
  createdAt?: string;
  isSaved?: boolean;
  savedAssetId?: string | null;
};

export type AssetsResponse = MediaLibraryAssetsResponse;

export type RecentOutputsResponse = {
  ok: boolean;
  error?: string;
  outputs: RecentOutput[];
  nextCursor?: string | null;
  hasMore?: boolean;
};

export interface LibraryCopy {
  auth: {
    eyebrow: string;
    title: string;
    body: string;
    createAccount: string;
    signIn: string;
  };
  hero: {
    title: string;
    subtitle: string;
    ctas: {
      image: string;
      video: string;
    };
  };
  views: {
    saved: string;
    review: string;
  };
  media: {
    images: string;
    videos: string;
    audio: string;
  };
  browser: {
    searchPlaceholder: string;
    sourcesTitle: string;
    toolsTitle: string;
    toolsDescription: string;
    emptySearch: string;
    import: string;
    importing: string;
    importFailed: string;
    refresh: string;
    loadMore: string;
  };
  tabs: {
    all: string;
    upload: string;
    generated: string;
    recent: string;
    storyboard: string;
    character: string;
    angle: string;
    upscale: string;
  };
  review: {
    subtitle: string;
    sourcesTitle: string;
    helper: string;
    empty: string;
    loadError: string;
    saveButton: string;
    saving: string;
    saved: string;
    saveError: string;
    openRender: string;
  };
  assets: {
    title: string;
    countLabel: string;
    loadError: string;
    empty: string;
    emptyUploads: string;
    emptyGenerated: string;
    emptyStoryboard: string;
    emptyCharacter: string;
    emptyAngle: string;
    emptyUpscale: string;
    deleteError: string;
    deleteButton: string;
    downloadButton: string;
    openAssetButton: string;
    useSettingsButton: string;
    deleting: string;
    assetFallback: string;
  };
}

export const DEFAULT_LIBRARY_COPY: LibraryCopy = {
  auth: {
    eyebrow: 'Workspace',
    title: 'Create your workspace account',
    body: 'Sign in to access your saved assets, downloads, and reusable references.',
    createAccount: 'Create account',
    signIn: 'Sign in',
  },
  hero: {
    title: 'Media',
    subtitle: 'Saved media you can reuse across generations.',
    ctas: {
      image: 'Generate image',
      video: 'Generate video',
    },
  },
  views: {
    saved: 'Saved assets',
    review: 'Review recent renders',
  },
  media: {
    images: 'Images',
    videos: 'Videos',
    audio: 'Audio',
  },
  browser: {
    searchPlaceholder: 'Search assets…',
    sourcesTitle: 'Media',
    toolsTitle: 'Create or transform',
    toolsDescription: 'Open another workspace to prepare a better source before importing it here.',
    emptySearch: 'No assets match this search.',
    import: 'Import',
    importing: 'Importing…',
    importFailed: 'Import failed. Please try again.',
    refresh: 'Refresh',
    loadMore: 'Load more',
  },
  tabs: {
    all: 'All images',
    upload: 'Uploaded images',
    generated: 'Saved renders',
    recent: 'Recent renders',
    storyboard: 'Storyboard assets',
    character: 'Character assets',
    angle: 'Angle assets',
    upscale: 'Upscale assets',
  },
  review: {
    subtitle: 'Choose recent renders to save as reusable media.',
    sourcesTitle: 'History',
    helper: 'Choose recent renders to save as reusable media.',
    empty: 'No recent renders yet. Generate something first, then save the outputs you want to reuse.',
    loadError: 'Unable to load recent renders.',
    saveButton: 'Save to Media',
    saving: 'Saving…',
    saved: 'Saved',
    saveError: 'Unable to save this render to Media.',
    openRender: 'Open render',
  },
  assets: {
    title: 'Media',
    countLabel: '{count}',
    loadError: 'Unable to load saved assets.',
    empty: 'Media is empty. Import media or review recent renders to save reusable assets.',
    emptyUploads: 'No uploaded media yet. Import media from your device to see it here.',
    emptyGenerated: 'No saved renders yet. Review recent renders and save the outputs you want to reuse.',
    emptyStoryboard: 'No storyboard assets saved yet. Save a storyboard image to see it here.',
    emptyCharacter: 'No character assets saved yet. Generate one in Character Builder to see it here.',
    emptyAngle: 'No angle assets saved yet. Generate one in the Angle tool to see it here.',
    emptyUpscale: 'No upscale assets saved yet. Save an upscale result to see it here.',
    deleteError: 'Unable to delete this asset.',
    deleteButton: 'Delete',
    downloadButton: 'Download',
    openAssetButton: 'Open asset',
    useSettingsButton: 'Open source',
    deleting: 'Deleting…',
    assetFallback: 'Asset',
  },
};

export const LIBRARY_PAGE_SIZE = 30;

export function buildSavedAssetsKey({
  userId,
  activeKind,
  activeSource,
  cursor,
  searchQuery,
  activeView = 'saved',
}: {
  userId: string | null | undefined;
  activeKind: LibraryKind;
  activeSource: SavedAssetSource;
  cursor?: string | null;
  searchQuery?: string;
  activeView?: LibraryView;
}) {
  if (!userId || activeView !== 'saved') return null;
  return buildMediaLibraryAssetsKey({
    userId,
    limit: LIBRARY_PAGE_SIZE,
    kind: activeKind,
    source: activeSource,
    cursor,
    searchQuery,
  });
}

export function buildRecentOutputsKey({
  userId,
  activeKind,
  activeView,
  cursor,
  searchQuery,
  jobId,
}: {
  userId: string | null | undefined;
  activeKind: LibraryKind;
  activeView: LibraryView;
  cursor?: string | null;
  searchQuery?: string;
  jobId?: string | null;
}) {
  if (!userId || activeView !== 'review') return null;
  const params = new URLSearchParams({
    limit: String(LIBRARY_PAGE_SIZE),
    kind: activeKind,
  });
  if (cursor) params.set('cursor', cursor);
  const q = searchQuery?.trim().slice(0, 200);
  if (q) params.set('q', q);
  if (jobId) params.set('jobId', jobId);
  return [`/api/media-library/recent-outputs?${params.toString()}`, userId] as const;
}

export function formatTemplate(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((result, [key, value]) => {
    return result.replaceAll(`{${key}}`, String(value));
  }, template);
}

export const assetsFetcher = fetchMediaLibraryAssets;

export const recentOutputsFetcher = async ([url, userId]: readonly [string, string]): Promise<RecentOutputsResponse> => {
  const res = await ownedAuthFetch(url, userId);
  const json = (await res.json().catch(() => null)) as RecentOutputsResponse | null;
  if (!res.ok || !json) {
    throw new Error(json && typeof json.error === 'string' ? json.error : 'Failed to load recent renders');
  }
  return json;
};

export function resolveImageUploadErrorMessage(status: number, errorCode: unknown, fallback: string): string {
  return translateError({
    code: typeof errorCode === 'string' ? errorCode : null,
    status,
    message: fallback,
  }).message;
}

export function inferKind(asset: Pick<UserAsset, 'kind' | 'mime'>): LibraryKind {
  if (asset.kind === 'audio' || asset.mime?.startsWith('audio/')) return 'audio';
  if (asset.kind === 'video' || asset.mime?.startsWith('video/')) return 'video';
  return 'image';
}

function normalizeSourceForHref(source?: string | null): string | null {
  if (source === 'saved_job_output') return 'generated';
  return source ?? null;
}

export function isMaxVideoGeneratedAsset(asset: Pick<AssetBrowserAsset, 'jobId' | 'source'>): boolean {
  if (!asset.jobId) return false;
  const source = normalizeSourceForHref(asset.source);
  return (
    source === 'generated' ||
    source === 'recent' ||
    source === 'storyboard' ||
    source === 'character' ||
    source === 'upscale'
  );
}

export function getAssetJobHref(asset: Pick<AssetBrowserAsset, 'jobId' | 'source' | 'kind' | 'externalFalJobId' | 'publicRecipeVideoId'>): string | null {
  if (asset.kind === 'video' && asset.source === 'upload' && asset.externalFalJobId && asset.externalFalJobId === asset.jobId) {
    return `/app?job=${encodeURIComponent(asset.externalFalJobId)}`;
  }
  if (asset.kind === 'video' && asset.source === 'upload' && !asset.jobId && !asset.externalFalJobId && asset.publicRecipeVideoId) {
    return `/app?from=${encodeURIComponent(asset.publicRecipeVideoId)}`;
  }
  if (!isMaxVideoGeneratedAsset(asset)) return null;
  const jobId = asset.jobId;
  if (!jobId) return null;
  if (jobId.startsWith('tool_finish_')) return '/app/tools';
  const source = normalizeSourceForHref(asset.source);
  if (source === 'angle') return null;
  if (source === 'character') {
    return `/app/tools/character-builder?job=${encodeURIComponent(jobId)}`;
  }
  if (source === 'storyboard') {
    return `/app/image?tool=storyboard&job=${encodeURIComponent(jobId)}`;
  }
  if (source === 'upscale') {
    return `/app/tools/upscale?job=${encodeURIComponent(jobId)}`;
  }
  if (asset.kind === 'image' || jobId.startsWith('img_')) {
    return `/app/image?job=${encodeURIComponent(jobId)}`;
  }
  if (asset.kind === 'audio') {
    return `/app/audio?job=${encodeURIComponent(jobId)}`;
  }
  return `/app?job=${encodeURIComponent(jobId)}`;
}
