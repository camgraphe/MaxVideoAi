import { isDatabaseConfigured } from '@/lib/db';
import { normalizeEngineId } from '@/lib/engine-alias';
import { isOptimizablePublicMediaUrl } from '@/lib/media-helpers';
import { getSeoVideosByIds, type GalleryVideo } from '@/server/videos';

// Hand-picked public examples. Store watch IDs, never a copy of the user's asset URL.
// Gemini Omni Flash shares a slug with older versions. Its 1.1 clips are not 1.2 examples.
const examples: Record<string, string> = {
  'dreamina-seedance-2-0-mini': 'job_d9481a70-db5c-4072-8ab7-adc82a8a5100',
  'flux-3-draft': '10af095b-027e-433a-9484-82ab8ae1e2ea',
  'veo-3-1-fast': 'job_55bfb245-ea0f-44e1-a3d8-7a24039b3a9e',
  'grok-imagine-video-1-5': '4467d48a-8d6a-490c-96ba-09468aea313e',
  'happy-horse-1-0': 'job_0ddbb697-5840-43d3-b250-32903826cb13',
  'kling-2-6-pro': 'job_237f325a-d0b2-4d97-9022-802a0cc4e834',
  'kling-3-standard': 'job_a1bd45db-ad4f-42b8-8cab-34b160fb38da',
  'kling-o3-4k': 'job_80b9d956-88c7-467b-97e3-a7bb71aa9294',
  'kling-o3-pro': 'job_683201ab-b96a-4f54-9bb4-2907f9d0dc27',
  'kling-o3-standard': 'job_8836b967-bd47-49ed-8165-980611093802',
  'ltx-2-5-fast': '7b52c7eb-24fa-45a8-baa9-c675b7f50174',
  'luma-ray-3-2': 'job_feb8db70-39a7-464e-b3ec-723e96877461',
  'minimax-hailuo-02-text': 'job_d5a3c272-4e3d-4932-b39b-837ac8aa462b',
  'seedance-2-0-fast': 'job_528fe01f-e2ea-4cc0-850c-e98190a17473',
  'wan-3-prime': 'f9a9022c-e587-4c6a-b49a-f2985908eee9',
};

type Example = Pick<GalleryVideo, 'engineId' | 'visibility' | 'indexable' | 'thumbUrl' | 'videoUrl'>;

export function exampleCover(slug: string, video?: Example): string | undefined {
  if (!video?.videoUrl || !video.thumbUrl || !video.indexable || video.visibility !== 'public') return;
  // Resolve only the requested slug. Normalizing the recording would conflate
  // distinct original modes such as Hailuo 02 Image and Hailuo 02 Text.
  if (video.engineId !== slug && video.engineId !== normalizeEngineId(slug)) return;
  // Older watch pages can still record the public bucket origin.
  const src = video.thumbUrl.replace('https://videohub-uploads-us.s3.amazonaws.com/', 'https://media.maxvideoai.com/');
  return isOptimizablePublicMediaUrl(src) ? src : undefined;
}

export async function loadHubExampleCovers(slugs: string[]): Promise<Record<string, string | undefined>> {
  const covers: Record<string, string | undefined> = {};
  const missing = slugs.filter(slug => examples[slug]);
  if (!missing.length || !isDatabaseConfigured() || process.env.NEXT_PHASE === 'phase-production-build') return covers;
  try {
    // One batch through the same public and playable source gate as the watch pages.
    const videos = await getSeoVideosByIds(missing.map(slug => examples[slug]));
    for (const slug of missing) covers[slug] = exampleCover(slug, videos.get(examples[slug]));
  } catch {
    // A gallery outage must not remove the picker or comparison links.
    console.warn('[comparison] public example covers unavailable');
  }
  return covers;
}
