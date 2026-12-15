import { isPlaceholderMediaUrl, normalizeMediaUrl } from '@/lib/media';
import { isLocalStarterMedia } from '@/lib/starter-media';
import type { ModerationSurface } from './moderation-filters';

export type ReviewMedia = {
  kind: 'image' | 'video' | 'audio';
  url: string;
  thumbUrl?: string;
  previewUrl?: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  mimeType?: string | null;
  thumbnailOnly?: boolean;
};

export type ReviewSources = {
  media?: ReviewMedia[];
  videoUrl?: string;
  audioUrl?: string;
  thumbUrl?: string;
  originalUrl?: string;
};

// The site treats /assets/ as decorative by default. Starter files are actual
// media, and only the public starter path contract can make this exception.
export function isModerationPlaceholder(value?: string | null) {
  return isPlaceholderMediaUrl(value) && !isLocalStarterMedia(value);
}

function readable(value?: string) {
  if (!value || isModerationPlaceholder(value)) return undefined;
  // A grant belongs to its exact origin, path and query.
  const url = value.includes('?') ? value : normalizeMediaUrl(value);
  return url && /^(?:https?:\/\/|\/(?![\\/]))/i.test(url) ? url : undefined;
}

export function previewKind(url: string, fallback: ReviewMedia['kind']): ReviewMedia['kind'] {
  const path = url.split(/[?#]/, 1)[0];
  if (/\.(gif|jpe?g|png|webp|avif|bmp|heic)$/i.test(path)) return 'image';
  if (/\.(mp3|wav|m4a|flac|aac|ogg|opus|aiff)$/i.test(path)) return 'audio';
  if (/\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(path)) return 'video';
  return fallback;
}

export function moderationOutputs(video: ReviewSources, surface: ModerationSurface): ReviewMedia[] {
  const thumbUrl = readable(video.thumbUrl);
  const outputs: ReviewMedia[] = [];
  const seen = new Set<string>();
  const append = (item: ReviewMedia) => {
    const url = readable(item.url);
    if (!url || seen.has(url)) return;
    seen.add(url);
    outputs.push({ ...item, url, thumbUrl: readable(item.thumbUrl), previewUrl: readable(item.previewUrl) });
  };
  if (video.media?.length) {
    for (const item of video.media) append(item);
  } else {
    const original = readable(video.originalUrl) ?? readable(video.videoUrl);
    const audio = readable(video.audioUrl);
    const fallback = surface === 'audio' ? 'audio' : surface === 'image' || surface === 'product-photo-editor' ? 'image' : 'video';
    if (audio) append({ kind: 'audio', url: audio, thumbUrl });
    if (original) append({ kind: previewKind(original, fallback), url: original, thumbUrl });
  }
  if (!outputs.length && thumbUrl && surface !== 'audio') {
    append({ kind: 'image', url: thumbUrl, thumbUrl, thumbnailOnly: !isLocalStarterMedia(thumbUrl) });
  }
  return outputs;
}
