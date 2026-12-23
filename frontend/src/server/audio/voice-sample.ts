import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { createBoundedMediaDownloader } from '@/server/bounded-media-download';
import { detectMediaBufferDuration } from '@/server/media/detect-has-audio';
import { detectOriginalAudioContainer } from './media';
import { AudioGenerationError } from './audio-generate-validation';

const download = createBoundedMediaDownloader({
  accepted: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave'], maxBytes: 10 * 1024 * 1024,
});

/** Measure owned bytes before a provider quote. Never trust a browser duration or persist a read grant. */
export async function inspectVoiceSample(url: string, userId: string, read = download) {
  try {
    if (!ownedMediaStorageKeyForUrl({ url, userId })) throw new Error();
    const download_url = await createOwnedMediaReadUrl({ url, userId });
    const { bytes } = await read({ file_id: 'voice-sample', download_url });
    const container = detectOriginalAudioContainer(bytes);
    if (bytes.length > 10 * 1024 * 1024 || !container || !['wav', 'mp3'].includes(container.extension)) throw new Error();
    const seconds = await detectMediaBufferDuration(bytes, { streamSelector: 'audio' });
    if (!seconds || !Number.isFinite(seconds) || seconds < 2 || seconds > 30) throw new Error();
    return seconds;
  } catch {
    throw new AudioGenerationError('Choose an owned MP3 or WAV of 2–30 seconds, up to 10 MB.', {
      status: 400, code: 'voice_sample_invalid', field: 'voiceSampleUrl',
    });
  }
}
