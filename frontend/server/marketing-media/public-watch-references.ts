import { query, type QueryExecutor } from '@/lib/db';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { isSignedMediaUrl } from '@/lib/media';
import type { GalleryVideo } from '@/server/videos-normalization';
import { asRecord } from '@/server/watch-page-signals/normalization';

const slotLabels: Record<string, string> = {
  image_url: 'First frame',
  start_image_url: 'First frame',
  end_image_url: 'Last frame',
  video_url: 'Source video',
};
const referenceLabels = { image: 'Reference image', video: 'Reference video', audio: 'Reference audio' };
type RecordedInput = { slotId: string; url: string; kind: keyof typeof referenceLabels };

export function recordedMarketingWatchRecipe(video: GalleryVideo) {
  const recipe = asRecord(video.recreationSnapshot);
  return recipe?.schemaVersion === 1 && recipe.surface === 'video' && recipe.engineId === video.engineId
    && recipe.inputMode === video.generationMode && recipe.prompt === video.prompt ? recipe : null;
}

/** Only copied inputs belonging to this exact public publication can appear in the reader. */
export async function readPublicMarketingWatchReferences(
  video: GalleryVideo,
  recipe: Record<string, unknown> | null,
  db: QueryExecutor = { query },
): Promise<ExampleWatchDetail['references']> {
  const inputs = asRecord(recipe?.refs)?.inputs;
  if (!video.videoUrl || video.visibility !== 'public' || !video.indexable || !Array.isArray(inputs)) return [];
  const selected = inputs.flatMap<RecordedInput>(raw => {
    const input = asRecord(raw);
    if (!input) return [];
    const { slotId, url, kind } = input;
    if (typeof slotId !== 'string' || typeof url !== 'string' || !url.startsWith('https://') || isSignedMediaUrl(url)
      || (kind !== 'image' && kind !== 'video' && kind !== 'audio')) return [];
    return [{ slotId, url, kind }];
  });
  if (!selected.length) return [];

  const copies = await db.query<{ url: string; mime: string }>(
    "SELECT file->>'url' AS url, file->>'mime' AS mime FROM marketing_media m "
    + "CROSS JOIN LATERAL jsonb_array_elements(m.files) AS file "
    + "WHERE m.video_id=$1 AND m.state='ready' AND NOT m.tombstone "
    + "AND m.publication->>'visibility'='public' AND m.publication->'indexable'='true'::jsonb "
    + "AND m.publication->>'video_url'=$2 AND file->>'url'=ANY($3::text[]) "
    + "AND starts_with(file->>'key', 'marketing-media/' || m.copy_id::text || '/')",
    [video.id, video.marketingOriginalUrl ?? video.videoUrl, selected.map(input => input.url)],
  );

  const mimeByUrl = new Map(copies.map(({ url, mime }) => [url, mime]));
  const seen = new Set<string>();
  const counters = new Map<string, number>();
  return selected.flatMap(({ slotId, url, kind }, index) => {
    if (url === video.videoUrl || url === video.thumbUrl || !mimeByUrl.get(url)?.startsWith(kind + '/')) return [];
    const key = slotId + ' ' + url;
    if (seen.has(key)) return [];
    seen.add(key);
    let text = Object.hasOwn(slotLabels, slotId) ? slotLabels[slotId] : null;
    if (!text) {
      const count = (counters.get(kind) ?? 0) + 1;
      counters.set(kind, count);
      text = referenceLabels[kind] + ' ' + count;
    }
    return [{ key: 'recorded-input-' + index, label: text, alt: text, url, kind }];
  });
}
