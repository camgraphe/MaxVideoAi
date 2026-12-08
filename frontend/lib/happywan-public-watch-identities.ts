import identities from '@/config/happywan-public-watch-identities.json';

const byId = new Map(identities.map(identity => [identity.id, identity]));
const idBySlug = new Map(identities.map(({ id, slug }) => [slug, id]));

export function getHappyWanPublicWatchIdentity(videoId: string) {
  return byId.get(videoId);
}

export function resolveHappyWanPublicWatchAlias(slug: string): string | undefined {
  return idBySlug.get(slug);
}
