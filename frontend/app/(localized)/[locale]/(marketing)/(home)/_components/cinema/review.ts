// The art director's local review server is never a source of public media or prices.
// No preview files, user IDs, signed URLs or account tokens belong in the site bundle.
export function previewOrigin(): string | null {
  const port = Number(process.env.MAXVIDEOAI_CINEMA_PREVIEW_PORT);
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || !Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return `http://127.0.0.1:${port}`;
}

export function previewEstimate(key: string) {
  if (!previewOrigin() || process.env.DATABASE_URL) return null;
  const item = (process.env.MAXVIDEOAI_CINEMA_SAMPLE_CENTS ?? '').split(',').find(entry => entry.startsWith(key + '='));
  const cents = Number(item?.split('=')[1]);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}
