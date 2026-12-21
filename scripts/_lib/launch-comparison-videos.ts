import { createHash } from 'node:crypto';
import { query } from '@/lib/db';
import { normalizeEngineId } from '@/lib/engine-alias';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import { marketingCatalogReader } from '@/server/marketing-media/public-read';
import { getSeoVideosByIds, type GalleryVideo } from '@/server/videos';
import {
  recordedComparisonPrompt,
  selectSamePromptExamples,
  type SamePromptSelection,
} from '../../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-same-prompt-data';

type Engine = { engineId: string; modelSlug: string };

function canonicalId(id: string) {
  return normalizeEngineId(id) ?? id;
}

// The membership scan includes the marketing overlay. Re-read through the same
// public, completed, non-deleted source gate as the page, including its settings.
export async function readPublicComparisonVideos(engines: Engine[]) {
  const targets = new Set(engines.map(engine => canonicalId(engine.engineId)));
  const catalogue = marketingCatalogReader({ query });
  const rows = await catalogue.query<{ engine_id: string; job_id: string }>(`
    SELECT job_id, engine_id FROM catalog_jobs
    WHERE visibility = 'public' AND COALESCE(indexable, TRUE)
      AND status = 'completed' AND COALESCE(surface, 'video') = 'video'
    ORDER BY created_at DESC, job_id
  `);
  const ids = rows.filter(row => targets.has(canonicalId(row.engine_id))).map(row => row.job_id);
  const videos = new Map<string, GalleryVideo>();
  for (let i = 0; i < ids.length; i += 50) {
    for (const [id, video] of await getSeoVideosByIds(ids.slice(i, i + 50))) videos.set(id, video);
  }
  return videos;
}

export function auditComparisonVideos(
  left: Engine, right: Engine, registered: readonly SamePromptSelection[], videos: ReadonlyMap<string, GalleryVideo>,
) {
  const clips = (engine: Engine) => [...videos.values()].filter(video =>
    video.visibility === 'public' && video.indexable && video.videoUrl &&
    canonicalId(video.engineId) === canonicalId(engine.engineId));
  const a = clips(left);
  const b = clips(right);
  const grouped = new Map<string, string[]>();
  for (const video of b) {
    const prompt = recordedComparisonPrompt(video);
    if (!prompt) continue;
    const ids = grouped.get(prompt) ?? [];
    ids.push(video.id);
    grouped.set(prompt, ids);
  }
  const candidates: SamePromptSelection[] = [];
  for (const video of a) {
    const prompt = recordedComparisonPrompt(video);
    const matches = grouped.get(prompt);
    if (!matches) continue;
    const promptHash = createHash('sha256').update(prompt).digest('hex');
    for (const id of matches) candidates.push({ promptHash, videoIds: [video.id, id] });
  }
  // The actual selector also rejects reused originals and divergent multi-shot instructions.
  const verified = selectSamePromptExamples(registered, videos, left, right);
  const cases = selectSamePromptExamples([...registered, ...candidates], videos, left, right);
  return {
    publicVideos: [a.length, b.length],
    verifiedSelections: verified.length,
    matches: cases.map(({ promptHash, clips }) => ({
      promptHash,
      videoIds: clips.map(clip => clip.id),
      selected: verified.some(example => example.promptHash === promptHash),
      settings: clips.map(clip => ({
        watch: buildVideoWatchPath(clip.id), mode: clip.generationMode, seconds: clip.durationSec,
        resolution: clip.requestedResolution, aspect: clip.aspectRatio, audio: clip.hasAudio,
      })),
    })),
  };
}
