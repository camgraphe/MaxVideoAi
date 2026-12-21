import assert from 'node:assert/strict';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { getHubEngines, getRankedComparisonPairs, getUseCaseBuckets } from '../frontend/lib/compare-hub/data';
import { isComparisonIndexable } from '../frontend/lib/compare-hub/indexation';
import { getHubCopy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-copy';
import { getUseCaseScene } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/compare-use-scenes';

const requireFrontend = createRequire(resolve('frontend/package.json'));

test('every eligible comparison has a localized HTML anchor before interaction', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'comparison-discovery-'));
  try {
    const output = join(directory, 'directory.cjs');
    await build({
      entryPoints: ['frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/ComparisonsDirectory.client.tsx'],
      outfile: output, bundle: true, platform: 'node', format: 'cjs', packages: 'external',
      tsconfig: 'frontend/tsconfig.json', jsx: 'automatic',
      plugins: [{ name: 'frontend-packages', setup(builder) {
        builder.onResolve({ filter: /^[^./]/ }, args => {
          if (!args.path.startsWith('@/')) return { path: requireFrontend.resolve(args.path), external: true };
        });
      } }],
    });
    const React = requireFrontend('react');
    const { renderToStaticMarkup } = requireFrontend('react-dom/server');
    const { NextIntlClientProvider } = requireFrontend('next-intl');
    const { ComparisonsDirectory } = requireFrontend(output);
    for (const locale of ['en', 'fr', 'es'] as const) await t.test(locale, () => {
      const entries = getRankedComparisonPairs(getHubEngines({ includeLimited: true, includeWaitlist: true }))
        .filter(pair => isComparisonIndexable(locale, pair.slug));
      assert.ok(entries.some(entry => entry.slug === 'minimax-h3-vs-minimax-h3-max'));
      assert.equal(entries.some(entry => entry.slug.includes('seedance-1-5-pro')), false, 'archives retain their separate discovery policy');
      assert.ok(entries.length > 24, 'exercise destinations beyond the first batch');
      const copy = getHubCopy(locale);
      const brands = Object.fromEntries(getHubEngines().map(engine => [
        engine.modelSlug, { name: engine.marketingName, id: engine.brandId },
      ]));
      for (const illustrated of [false, true]) {
        const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, {
          locale, messages: {}, timeZone: 'UTC',
        }, React.createElement(ComparisonsDirectory, {
          entries, labels: copy.listLabels, title: copy.sections.allComparisonsTitle,
          ...(illustrated ? { brands, initialCount: 12 } : {}),
        })));
        const dom = new JSDOM(html);
        try {
          const doc = dom.window.document;
          const base = { en: '/ai-video-engines', fr: '/fr/comparatif', es: '/es/comparativa' }[locale];
          assert.deepEqual([...doc.querySelectorAll('a')].map(a => a.getAttribute('href')), entries.map(entry => `${base}/${entry.slug}`));
          assert.equal(doc.querySelectorAll('details a').length, entries.length - (illustrated ? 12 : 24));
          assert.equal(doc.querySelector('details')?.hasAttribute('open'), false, 'keep the opening compact');
          assert.ok(doc.querySelector('details > summary'), 'the rest opens with native HTML without JavaScript');
          assert.equal(doc.querySelectorAll('video, iframe, details img').length, 0, 'long tail stays text-only');
          if (illustrated) {
            assert.equal(doc.querySelectorAll('.hub-directory > .hub-matches a').length, 12);
            assert.equal(doc.querySelector('h2 [aria-live]')?.textContent, String(entries.length));
            assert.equal(doc.querySelector('input[type="search"]')?.getAttribute('aria-label'), copy.listLabels.searchPlaceholder);
            assert.equal(doc.querySelectorAll('a[aria-label]').length, entries.length);
          } else {
            assert.equal(doc.querySelectorAll('img').length, 0, 'legacy directory adds no media');
          }
        } finally { dom.window.close(); }
      }
    });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('every configured use case has an illustration and a localized viewing question', async () => {
  for (const { id } of getUseCaseBuckets()) {
    const questions = new Set<string>();
    for (const locale of ['en', 'fr', 'es'] as const) {
      const scene = getUseCaseScene(id, locale);
      assert.ok(scene && scene.question.trim(), id);
      questions.add(scene.question);
      await access(join('frontend/public', scene.poster));
    }
    assert.equal(questions.size, 3, id);
  }
  assert.equal(getUseCaseScene('unconfigured', 'fr'), undefined);
});
