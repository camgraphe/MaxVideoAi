import { parseCreatorPostUrl, tikTokShareUrl } from '@/lib/creator-post-url';

const draftKey = 'maxvideoai.creator-post-draft.v1';
const sessionLifetime = 2 * 60 * 60 * 1000;

export function creatorLink(value: string) {
  const post = parseCreatorPostUrl(value);
  if (post) return { platform: post.platform, url: post.canonicalUrl };
  const shared = tikTokShareUrl(value.trim());
  return shared ? { platform: 'tiktok' as const, url: shared.href } : null;
}

export function readCreatorDraft() {
  try {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return '';
    const draft: { url?: unknown; expiresAt?: unknown } = JSON.parse(raw);
    if (typeof draft?.url === 'string' && typeof draft.expiresAt === 'number' && draft.expiresAt > Date.now()) {
      return creatorLink(draft.url)?.url ?? '';
    }
    clearCreatorDraft();
  } catch {
    // The form still works when browser storage is unavailable.
  }
  return '';
}

export function saveCreatorDraft(value: string) {
  const link = creatorLink(value);
  if (!link) return false;
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({ url: link.url, expiresAt: Date.now() + sessionLifetime }));
    return true;
  } catch {
    return false;
  }
}

export function clearCreatorDraft() {
  try {
    sessionStorage.removeItem(draftKey);
  } catch {
    // Storage may be disabled.
  }
}
