import editorial from './editorial-posts.json';

export type GalleryPost = {
  id: string;
  title: string;
  platform: string;
  url: string;
  views: number | null;
  reviewedAt: string;
  image?: string;
  handle: string;
  rewarded?: boolean;
  editorialId?: string;
};

export const editorialPosts: (GalleryPost & { views: number })[] = editorial;
export const platformNames: Record<string, string> = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  x: 'X',
};

// Historical editorial links point to Shorts and handle-based X pages. Submissions
// are stored as watch URLs and /i/status URLs for the same underlying post.
function socialPostKey(post: GalleryPost) {
  const url = new URL(post.url);
  const parts = url.pathname.split('/').filter(Boolean);
  if (post.platform === 'youtube') return 'youtube:' + (url.searchParams.get('v') ?? parts.at(-1));
  if (post.platform === 'x' || post.platform === 'tiktok') return post.platform + ':' + parts.at(-1);
  return post.platform + ':' + url.pathname.replace(/\/$/, '');
}

export function recentFirst(a: GalleryPost, b: GalleryPost) {
  return Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt);
}

export function rankPosts(approved: GalleryPost[]) {
  // A creator may submit a post previously included in the editorial selection.
  const postsByUrl = new Map<string, GalleryPost>(
    editorialPosts.map((post) => [socialPostKey(post), { ...post, editorialId: post.id }]),
  );
  for (const post of approved) {
    const key = socialPostKey(post);
    const original = postsByUrl.get(key);
    postsByUrl.set(key, {
      ...post,
      editorialId: original?.editorialId,
      views: post.views ?? original?.views ?? null,
      reviewedAt: post.views === null && original?.views != null ? original.reviewedAt : post.reviewedAt,
      image: original?.image,
      title: original?.title ?? post.title,
    });
  }
  return [...postsByUrl.values()].sort(
    (a, b) => (b.views ?? -1) - (a.views ?? -1) || recentFirst(a, b),
  );
}

const observedDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' });

export function formatDate(date: string) {
  return observedDate.format(new Date(date));
}
