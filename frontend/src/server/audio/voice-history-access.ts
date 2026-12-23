import { query } from '@/lib/db';
import type { LibraryMediaReference } from '@/lib/media-library-organization';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { loadLibraryMediaReadAsset, libraryMediaReadDescriptor } from '@/server/media-library/read-source';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import { readOwnedVoiceRecord } from './owned-voice-record';

/** Early uploads predate media_assets. Never use a mirror to bypass a removed or hidden source. */
async function legacyRecording(userId: string, url: string): Promise<LibraryMediaReference | null> {
  const [legacy] = await query<{asset_id: string}>(`
    SELECT u.asset_id FROM user_assets u
    WHERE u.user_id=$1 AND u.url=$2 AND u.source='upload'
      AND NOT EXISTS (SELECT 1 FROM media_assets m WHERE m.user_id=$1 AND m.url=$2)
      AND NOT EXISTS (SELECT 1 FROM job_outputs o WHERE o.user_id=$1 AND (o.url=$2 OR o.storage_url=$2))
    ORDER BY u.asset_id LIMIT 1`, [userId,url]);
  return legacy ? {type:'legacy',kind:'audio',assetId:legacy.asset_id} : null;
}

/** Describe the exact original for a later library read. A job detail never needs to sign or fetch voice bytes. */
export async function voiceHistoryAccess(userId: string, jobId: string, expectedUrl: string): Promise<MediaReadAccess | null> {
  if (!ownedMediaStorageKeyForUrl({userId, url:expectedUrl})) return null;
  const record = await readOwnedVoiceRecord(userId,jobId);
  const refs = record?.settings.refs as {voiceSampleUrl?:unknown} | null;
  if (!record || refs?.voiceSampleUrl !== expectedUrl) return null;
  const source = record.asset ?? await legacyRecording(userId,expectedUrl);
  if (!source) return null;
  const { asset, reference } = await loadLibraryMediaReadAsset(userId,source);
  if (asset.url !== expectedUrl || asset.kind !== 'audio') return null;
  const descriptor = libraryMediaReadDescriptor(userId,asset,reference);
  if (!descriptor.readAccessRef) return null;
  return { ...descriptor, readAccessExpiresAt:new Date(0).toISOString() };
}
