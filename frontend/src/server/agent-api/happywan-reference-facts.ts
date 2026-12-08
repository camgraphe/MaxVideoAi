import pLimit from 'p-limit';
import { HAPPYWAN_REFERENCE_LIMITS, isHappyWanSourceDuration } from '@/lib/happywan';
import {
  inspectOwnedHappyWanAudio,
  inspectOwnedHappyWanObject,
  inspectOwnedHappyWanVideo,
} from '@/server/video-generation/happywan-owned-media';
import { AgentApiError } from './errors';
import type { ResolvedReference } from './reference-types';

export type HappyWanMediaInspection = {
  video?: typeof inspectOwnedHappyWanVideo;
  audio?: typeof inspectOwnedHappyWanAudio;
  object?: typeof inspectOwnedHappyWanObject;
};

/** Callers establish account ownership before probing the exact original. */
export async function verifyHappyWanReferenceFacts(
  userId: string,
  references: readonly ResolvedReference[],
  inspection: HappyWanMediaInspection = {},
): Promise<ResolvedReference[]> {
  for (const kind of ['image', 'video', 'audio'] as const) {
    const max = HAPPYWAN_REFERENCE_LIMITS[kind];
    if (references.filter(reference => reference.mediaKind === kind).length > max) {
      throw new AgentApiError('REFERENCE_INVALID', `HappyWan supports at most ${max} ${kind} inputs, including any source.`);
    }
  }
  const limit = pLimit(3);
  const factsByOriginal = new Map<string, ReturnType<typeof inspect>>();
  function inspect(reference: ResolvedReference) {
    return limit(async () => {
      const { storageUrl: url, mediaKind } = reference;
      const object = reference.sizeBytes && reference.mimeType ? undefined
        : await (inspection.object ?? inspectOwnedHappyWanObject)(url, userId);
      if (object === null) throw new AgentApiError('REFERENCE_INVALID', 'The original reference file could not be verified.');
      const file = object ? { sizeBytes: object.bytes, mimeType: object.mime } : {};
      if (mediaKind === 'video') {
        const measured = await (inspection.video ?? inspectOwnedHappyWanVideo)(url, userId);
        if (!measured) {
          throw new AgentApiError('REFERENCE_INVALID', 'HappyWan requires an owned original video of 2–45 seconds at 24–60 frames per second.');
        }
        return { ...file, width: measured.width, height: measured.height, durationSec: measured.durationSec, fps: measured.fps };
      }
      if (mediaKind === 'audio') {
        const durationSec = await (inspection.audio ?? inspectOwnedHappyWanAudio)(url, userId);
        if (!isHappyWanSourceDuration(durationSec)) {
          throw new AgentApiError('REFERENCE_INVALID', 'HappyWan requires an owned WAV or MP3 reference of 2–45 seconds.');
        }
        return { ...file, durationSec };
      }
      return file;
    });
  }
  return Promise.all(references.map(async reference => {
    const key = `${reference.mediaKind}\u0000${reference.storageUrl}`;
    let facts = factsByOriginal.get(key);
    if (!facts) {
      facts = inspect(reference);
      factsByOriginal.set(key, facts);
    }
    return { ...reference, ...await facts };
  }));
}
