import { loadHubExampleCovers } from '@/server/compare-hub-examples';
import { modelCover } from '@/components/marketing/model-cover';
import { HERO_ENGINE_MEDIA } from '@/components/marketing/home/home-redesign-visuals';
import type { HubPair } from '@/lib/compare-hub/data';
import proofs from '@/config/model-cinematic-public-proofs.json';
import flash from '@/config/model-cinematic-flash-hero.json';

// Public model-page artwork only. Keep the picker independent of playlist reads
// and use the exact model's identity when no reviewed poster is available.
const posters: Record<string, string> = {
  'flux-3': '/assets/model-examples/flux-3/be8b45a6256f9ded1ade7dfe52ab920ff1642b87bb2bf73e61420f42d8a0350f.webp',
  'kling-v4-flash': '/assets/model-examples/kling-v4-flash/80010ee9e26bd73f0a921255ebe90621d342c857bfab746cba2a9699c49d212d.webp',
  'seedance-2-5-flash': flash.clip.poster,
  'kling-3-4k': '/hero/kling-3-4k-hero.jpg',
  'kling-2-5-turbo': '/hero/kling-25.jpg',
  'luma-ray-2': '/hero/luma-dream.jpg',
  'luma-ray-2-flash': '/hero/luma-ray2-flash.jpg',
  'ltx-2-3-fast': '/hero/showcase-ltx-2-3-fast.webp',
  'wan-2-6': '/hero/wan-26.jpg',
};

export function hubCover(slug: string): string | undefined {
  return modelCover(slug) ?? posters[slug] ?? HERO_ENGINE_MEDIA[slug]?.posterSrc;
}

export async function loadHubCovers(slugs: string[]): Promise<Record<string, string | undefined>> {
  const covers = Object.fromEntries(slugs.map(slug => [slug, hubCover(slug)]));
  const selected = await loadHubExampleCovers(slugs.filter(slug => !covers[slug]));
  return { ...covers, ...selected };
}

// Rotate reviewed stills in display order when several cards feature the same model.
export function popularCovers(pairs: HubPair[], covers: Record<string, string | undefined> = {}) {
  const seen = new Map<string, number>();
  return pairs.map(pair => Object.fromEntries([pair.leftSlug, pair.rightSlug].map(slug => {
    const choices = [...new Set([
      covers[slug] ?? hubCover(slug),
      HERO_ENGINE_MEDIA[slug]?.posterSrc,
      slug === 'magi-2' ? '/hero/showcase-magi-2-the-leap-10s.webp' : undefined,
      ...proofs.filter(shot => shot.modelSlug === slug && shot.kind === 'video-poster').map(shot => shot.display.url),
    ].filter(Boolean))];
    const index = seen.get(slug) ?? 0;
    seen.set(slug, index + 1);
    return [slug, choices.length ? choices[index % choices.length] : undefined];
  })));
}
