import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import publication from '../frontend/config/mcp-publication.json';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { filmStudy } from '../frontend/lib/academy/studies';
import { buildLlmsText } from '../frontend/lib/seo/llms-text';
import { locales } from '../frontend/i18n/locales';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';

const requireFrontend = createRequire(new URL('../frontend/package.json', import.meta.url));

test('localized sitemaps and model discovery links reference the same canonical Academy pages', async () => {
  const react = requireFrontend('react') as { cache?: (fn: unknown) => unknown };
  react.cache ??= fn => fn;
  const before = process.env.NODE_ENV;
  try {
    // The development server's incremental manifest only includes visited routes.
    // Ask discovery to use the whole tree even when a local preview is running.
    process.env.NODE_ENV = 'development';
    const { getLocaleSitemapEntries } = await import('../frontend/lib/sitemapData');
    const llms = buildLlmsText(publication);
    for (const locale of locales) {
      const localize = (path: string) => localizePathFromEnglish(locale, path);
      const directory = localize(academyPath());
      assert.ok(llms.includes(`(https://maxvideoai.com${directory})`));
      assert.ok(llms.includes(`(https://maxvideoai.com/academy/download/${locale}.md)`));
      const paths = [academyPath(), ...academyLessons(locale).map(lesson => academyPath(lesson))];
      const entries = (await getLocaleSitemapEntries(locale)).filter(entry => entry.englishPath.startsWith('/academy'));
      assert.deepEqual(entries.map(entry => new URL(entry.url).pathname).sort(), paths.map(localize).sort());
      for (const entry of entries) {
        assert.ok(!entry.disableAlternates && !entry.url.includes('['));
        assert.ok(!entry.url.includes('academy-media'));
      }
    }
  } finally {
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
});

test('the namespaced postbuild sitemap also excludes Markdown attachments', () => {
  const postbuild = requireFrontend('./next-sitemap.config.js');
  assert.ok(postbuild.exclude.includes('/academy/download/*'));
});

test('llms.txt links directly to every published film study exactly once', () => {
  const links = Array.from(buildLlmsText(publication).matchAll(/\]\(https:\/\/maxvideoai\.com(\/academy\/[a-z0-9-]+#case-study)\)/g), match => match[1]);
  const expected = academyLessons('en').filter(lesson => filmStudy(lesson.id, 'en')).map(lesson => academyPath(lesson) + '#case-study');
  assert.deepEqual(links.sort(), expected.sort());
});
