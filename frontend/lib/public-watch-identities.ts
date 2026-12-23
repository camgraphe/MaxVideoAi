import happyWan from '@/config/happywan-public-watch-identities.json';
import kling45 from '@/config/kling-v4-5-preview-public-watch-identities.json';
import magi from '@/config/magi-2-public-watch-identities.json';
import seedance26 from '@/config/seedance-26-public-watch-identities.json';

const identities = [...happyWan, ...magi, ...seedance26, ...kling45];
const promptLed = new Set([...seedance26, ...kling45].map(film => film.id));
const byId = new Map(identities.map(identity => [identity.id, identity]));
const idBySlug = new Map(identities.map(({ id, slug }) => [slug, id]));

export function getPublicWatchIdentity(videoId: string) {
  return byId.get(videoId);
}

// On a prompt-led release the original excerpt takes the caption slot.
// The film title remains available for the watch page and its structured data.
export function galleryCaptionTitle(videoId: string, excerpt: string | null) {
  return excerpt && promptLed.has(videoId) ? undefined : getPublicWatchIdentity(videoId)?.title;
}

export function resolvePublicWatchAlias(slug: string): string | undefined {
  return idBySlug.get(slug);
}
