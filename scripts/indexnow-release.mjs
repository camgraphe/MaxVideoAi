import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

// GitHub starts the existing job as soon as main moves. Vercel may still be
// serving the previous sitemap, even if its status and dates look correct.
export async function waitForPublishedSitemap({
  site, sha, sitemaps, attempts = 60, request = fetch, pause = sleep,
}) {
  if (!/^[a-f0-9]{40}$/.test(sha ?? '')) throw new Error('Missing Git revision for IndexNow');
  const release = createHash('sha256').update(sha).digest('hex');
  let reason;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await request(`${site}/sitemap.xml`, {
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      const xml = await response.text();
      if (response.status !== 200) {
        reason = `HTTP ${response.status}`;
      } else if (response.headers.get('x-sitemap-release') !== release) {
        reason = 'missing or different release marker';
      } else if (
        !response.headers.get('content-type')?.toLowerCase().startsWith('application/xml') ||
        !xml.includes('<sitemapindex') || !xml.includes('</sitemapindex>') ||
        !sitemaps.every(url => xml.includes(`<loc>${url}</loc>`))
      ) {
        reason = 'unexpected or incomplete sitemap index';
      } else {
        return;
      }
    } catch {
      reason = 'request failed, timed out or redirected';
    }
    if (attempt < attempts) await pause(20_000);
  }
  throw new Error(`Expected Git revision not published on the sitemap index (${reason}). No IndexNow URLs submitted.`);
}
