import proofs from '@/config/model-cinematic-public-proofs.json';
import displays from '@/config/model-cinematic-hero-displays.json';
import { HERO_ENGINE_MEDIA } from '@/components/marketing/home/home-redesign-visuals';

// Display-only covers from reviewed public model and film pages. Never feed an
// illustration to the gallery reader or claim these are same-prompt results.
const covers = new Map<string, string>([
  // The Drowned Heir, reviewed public film, frame 486.
  ['seedance-2-6', '/assets/model-examples/seedance-2-6/0c60793914d436d1c13814e7fdfa8d7e45b2dc9aa23589dcbb581ee18d91024a-486.webp'],
  ['magi-2', '/assets/model-examples/magi-2/vesper-market-v2.webp'],
  ['kling-3-pro', '/hero/showcase-kling-3-pro.webp'],
]);
for (const slug of ['wan-3', 'seedance-2-0', 'minimax-h3', 'veo-3-1']) {
  const poster = HERO_ENGINE_MEDIA[slug]?.posterSrc;
  if (poster?.startsWith('/hero/')) covers.set(slug, poster);
}
for (const shot of proofs) {
  const display = displays.assets.find(item => item.id === shot.id && item.originalSha256 === shot.original.sha256);
  if (shot.kind === 'video-poster' && display?.desktop[0]) covers.set(shot.modelSlug, display.desktop[0].url);
}

export function modelCover(slug: string): string | undefined {
  return covers.get(slug);
}
