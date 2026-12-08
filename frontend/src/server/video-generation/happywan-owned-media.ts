import { HAPPYWAN_VIDEO_FPS, isHappyWanSourceDuration } from '@/lib/happywan';
import { detectMediaDuration, detectVideoMetadata, type VideoMetadata } from '@/server/media/detect-has-audio';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';

const videoFormats = ['mov', 'matroska', 'webm', 'mpeg', 'mpegts', 'avi', 'ogg', 'flv', 'mxf', 'asf'];

export function isHappyWanVideoFrameRate(fps: unknown): fps is number {
  return typeof fps === 'number' && Number.isFinite(fps) && fps >= HAPPYWAN_VIDEO_FPS.min && fps <= HAPPYWAN_VIDEO_FPS.max;
}

async function ownedReadUrl(url: string, userId: string): Promise<string | null> {
  if (!ownedMediaStorageKeyForUrl({ url, userId })) return null;
  return createOwnedMediaReadUrl({ url, userId }).catch(() => null);
}

/** Probe only an owned original. Neither the grant nor ffprobe diagnostics are persisted. */
export async function inspectOwnedHappyWanVideo(url: string, userId: string): Promise<VideoMetadata | null> {
  const readUrl = await ownedReadUrl(url, userId);
  if (!readUrl) return null;
  const facts = await detectVideoMetadata(readUrl, { requireExactFrameRate: true, restrictedFormatNames: videoFormats });
  return facts && isHappyWanSourceDuration(facts.durationSec) && isHappyWanVideoFrameRate(facts.fps) ? facts : null;
}

export async function inspectOwnedHappyWanAudio(url: string, userId: string): Promise<number | null> {
  const readUrl = await ownedReadUrl(url, userId);
  return readUrl ? detectMediaDuration(readUrl, { restrictedFormatNames: ['wav', 'mp3'] }, 'a') : null;
}

export async function inspectOwnedHappyWanObject(url: string, userId: string): Promise<{ bytes: number; mime: string } | null> {
  if (!ownedMediaStorageKeyForUrl({ url, userId })) return null;
  try {
    const readUrl = await createOwnedMediaReadUrl({ url, userId, method: 'HEAD' });
    const response = await fetch(readUrl, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(10_000) });
    const bytes = Number(response.headers.get('content-length'));
    const mime = response.headers.get('content-type')?.split(';', 1)[0]?.trim();
    return response.ok && Number.isSafeInteger(bytes) && bytes > 0 && mime ? { bytes, mime } : null;
  } catch {
    return null;
  }
}
