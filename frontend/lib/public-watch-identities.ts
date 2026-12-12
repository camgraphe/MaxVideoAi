import happyWan from '@/config/happywan-public-watch-identities.json';
import magi from '@/config/magi-2-public-watch-identities.json';

const identities = [...happyWan, ...magi];
const byId = new Map(identities.map(identity => [identity.id, identity]));
const idBySlug = new Map(identities.map(({ id, slug }) => [slug, id]));

export function getPublicWatchIdentity(videoId: string) {
  return byId.get(videoId);
}

export function resolvePublicWatchAlias(slug: string): string | undefined {
  return idBySlug.get(slug);
}
