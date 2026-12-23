import type { AssetBrowserAsset } from '@/components/library/AssetLibraryBrowser';
import { isEngineModeRuntimeAvailable } from '@/lib/engine-mode-availability';
import { isSignedMediaUrl } from '@/lib/media';
import { stageMediaHandoff } from '@/lib/media-handoff';
import { getMediaInputEligibility } from '@/lib/media-input-eligibility';
import { resolveMediaSourceRef } from '@/lib/media-identity';
import type { EngineCaps } from '@/types/engines';

export type AudioVideoMode = 'ref2v' | 'a2v';
export type AudioVideoTarget = {
  engine: EngineCaps;
  needsExcerpt: boolean;
  maxDurationSec?: number | null;
};

/** Prefer all of the take, then the longest supported excerpt. For equally good audio-driven fits, open the current Fast model where available. */
export function audioVideoTargets(engines: readonly EngineCaps[], asset: AssetBrowserAsset, mode: AudioVideoMode): AudioVideoTarget[] {
  if (asset.kind !== 'audio' || !asset.url) return [];
  const targets: AudioVideoTarget[] = [];
  for (const engine of engines) {
    if (!engine.modes?.includes(mode) || !engine.inputLimits || engine.isLab
      || !['available', 'limited'].includes(engine.availability) || engine.status === 'maintenance'
      || !isEngineModeRuntimeAvailable(engine, mode)) continue;
    const fields = [...engine.inputSchema?.required ?? [], ...engine.inputSchema?.optional ?? []];
    for (const field of fields) {
      if (field.type !== 'audio' || (field.modes?.length && !field.modes.includes(mode))) continue;
      if (mode === 'a2v' ? field.id !== 'audio_url' : !['reference_audio_urls', 'audio_urls'].includes(field.id)) continue;
      const { status, maxDurationSec } = getMediaInputEligibility({ asset, field, engine, mode });
      if (status !== 'blocked') targets.push({ engine, needsExcerpt: status === 'excerpt_required', maxDurationSec });
    }
  }
  return targets.sort((a, b) => Number(a.needsExcerpt) - Number(b.needsExcerpt)
    || (a.needsExcerpt ? (b.maxDurationSec ?? 0) - (a.maxDurationSec ?? 0) : 0)
    || (mode === 'a2v' ? Number(b.engine.id === 'ltx-2-5-fast') - Number(a.engine.id === 'ltx-2-5-fast') : 0));
}

/** Do not put temporary access URLs, preview derivatives or a user's script into session storage. */
export function audioHandoffAsset(asset: AssetBrowserAsset): AssetBrowserAsset {
  const ref = resolveMediaSourceRef(asset, 'audio');
  if (ref?.type !== 'job-output' || ref.outputId !== asset.id || asset.jobId !== ref.jobId
    || isSignedMediaUrl(asset.url) || !/^https:\/\//i.test(asset.url)) throw new Error('Invalid audio source');
  return {
    id: asset.id, kind: 'audio', source: 'recent', url: asset.url,
    jobId: ref.jobId, sourceOutputId: ref.outputId, ref, mediaFacts: asset.mediaFacts,
    durationSec: asset.mediaFacts?.durationSec ?? asset.durationSec, size: asset.size, mime: asset.mime,
  };
}

export function stageAudioVideoHandoff(storage: Parameters<typeof stageMediaHandoff>[0], owner: string,
  asset: AssetBrowserAsset, engine: EngineCaps, mode: AudioVideoMode, token: string, now = Date.now()) {
  const original = audioHandoffAsset(asset);
  if (!audioVideoTargets([engine], original, mode).length) throw new Error('No matching video model');
  const href = stageMediaHandoff(storage, owner, original, 'video', token, now);
  return `${href}&engine=${encodeURIComponent(engine.id)}&mode=${mode}`;
}
