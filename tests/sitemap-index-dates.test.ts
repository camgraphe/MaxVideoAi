import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { SITEMAP_MANUAL_TIMESTAMPS } from '../frontend/config/sitemap-timestamps.ts';

const frontendRequire = createRequire(new URL('../frontend/package.json', import.meta.url));

test('the sitemap index never reports a date older than its locale or model children', async () => {
  const react = frontendRequire('react') as { cache?: (fn: unknown) => unknown };
  react.cache ??= (fn) => fn;
  const previousEnvironment = process.env.NODE_ENV;
  const originalDates = SITEMAP_MANUAL_TIMESTAMPS.sitemaps;
  // Older manual file dates must never mask newer pages in any section.
  SITEMAP_MANUAL_TIMESTAMPS.sitemaps = Object.fromEntries(
    ['en', 'fr', 'es', 'models', 'video', 'video-pages'].map((name) => [`sitemap-${name}.xml`, '2020-01-01']),
  );
  process.env.NODE_ENV = 'development';
  try {
    const sitemap = await import('../frontend/lib/sitemapData.ts');
    const dates = await import('../frontend/lib/sitemap/lastmod.ts');
    const { publicPageDate } = await import('../frontend/lib/seo/public-dates.ts');
    let reads = 0;
    const xml = await sitemap.buildSitemapIndexXml(async () => {
      reads++;
      return '2025-11-07';
    });
    assert.equal(reads, 1, 'both video maps share the same inventory');
    const children: Record<string, string | undefined> = {
      'sitemap-video.xml': '2025-11-07',
      'sitemap-video-pages.xml': '2025-11-07',
    };
    for (const locale of ['en', 'fr', 'es'] as const) {
      const entries = await sitemap.getLocaleSitemapEntries(locale);
      children[`sitemap-${locale}.xml`] = dates.getLatestEntryDate(entries);
      // A guide review updates its directory and the sitemap index, but the
      // separate comparisons hub must keep the day displayed in its JSON-LD.
      for (const path of ['/ai-video-engines', '/ai-video-engines/best-for', '/ai-video-engines/best-for/reference-to-video']) {
        const publishedDay = publicPageDate(path, locale);
        assert.ok(publishedDay, path);
        assert.equal(entries.find((entry) => entry.englishPath === path)?.lastModified, publishedDay, locale + path);
      }
    }
    children['sitemap-models.xml'] = dates.getModelsSitemapLastModified();
    for (const [file, childDate] of Object.entries(children)) {
      const block = xml.split('<sitemap>').find((entry) => entry.includes(`/${file}</loc>`));
      const indexDate = block?.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      assert.equal(indexDate, childDate, `${file} must reflect its newer child date`);
      assert.notEqual(indexDate, '2020-01-01');
    }
  } finally {
    SITEMAP_MANUAL_TIMESTAMPS.sitemaps = originalDates;
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});
