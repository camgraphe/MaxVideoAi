import editorial from './editorial-posts.json';

export type GalleryPost = {
  id: string;
  title: string;
  platform: string;
  url: string;
  views: number;
  reviewedAt: string;
  image?: string;
  handle: string;
  rewarded?: boolean;
};

export const editorialPosts: GalleryPost[] = editorial;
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

export function rankPosts(approved: GalleryPost[]) {
  // A creator may submit a post previously included in the editorial selection.
  const postsByUrl = new Map(editorialPosts.map((post) => [socialPostKey(post), post]));
  for (const post of approved) {
    const original = postsByUrl.get(socialPostKey(post));
    postsByUrl.set(socialPostKey(post), {
      ...post,
      image: original?.image,
      title: original?.title ?? post.title,
    });
  }
  return [...postsByUrl.values()].sort(
    (a, b) => b.views - a.views || b.reviewedAt.localeCompare(a.reviewedAt),
  );
}

export function formatDate(date: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
}
