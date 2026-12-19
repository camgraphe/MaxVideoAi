import { getSeedanceSceneFrame } from '@/lib/video/seedance-26-recipes';
import magi from '@/config/model-cinematic-magi-illustration.json';

type Illustration = { url: string; width: number; height: number };

const illustrations: Record<string, Record<string, Illustration>> = {
  [magi.modelSlug]: magi.scenes,
};

/** Draft illustrations belong to their page and never qualify as model output. */
export function getCinematicIllustration(modelSlug: string, id: string): Illustration {
  const illustration = illustrations[modelSlug]?.[id] ?? getSeedanceSceneFrame(modelSlug, id);
  if (!illustration) throw new Error(`Missing model-owned illustration: ${modelSlug}/${id}`);
  const { url, width, height } = illustration;
  return { url, width, height };
}
