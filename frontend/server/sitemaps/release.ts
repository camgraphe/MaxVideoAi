import { createHash } from 'node:crypto';

// Transport metadata only. The deployment must never advance a page or sitemap lastmod.
export function sitemapReleaseHeaders(sha?: string): Record<string, string> {
  if (!sha || !/^[a-f0-9]{40}$/.test(sha)) return {};
  return { 'X-Sitemap-Release': createHash('sha256').update(sha).digest('hex') };
}
