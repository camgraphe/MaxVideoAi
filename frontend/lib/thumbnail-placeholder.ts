/** Legacy empty frames are layout artwork, never successful thumbnail captures. */
const PLACEHOLDER_PREFIX = '/assets/frames/';

export function isPlaceholderThumbnail(url?: string | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith(PLACEHOLDER_PREFIX)) return true;
  try {
    const parsed = new URL(trimmed, 'https://placeholder.local');
    return parsed.pathname.startsWith(PLACEHOLDER_PREFIX);
  } catch {
    return false;
  }
}
