import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { getHubComparisonSlugsForSitemap } from '../frontend/lib/compare-hub/data';
import { getIndexableComparisonSlugs } from '../frontend/lib/compare-hub/indexation';
import { getModelComparisonArchive } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-comparison-archive';

for (const locale of locales) {
  test(`${locale} archive pages link exactly the published comparisons of that model and locale`, () => {
    const published = getIndexableComparisonSlugs(locale, getHubComparisonSlugsForSitemap());
    const models = listRuntimeModels();
    const archived = models.filter(m => m.lifecycle === 'deep_legacy' && m.publication.model.published);
    const collected = new Set<string>();
    for (const model of archived) {
      const expected = published.filter(pair => pair.split('-vs-').includes(model.slug)).sort();
      const archive = getModelComparisonArchive(model.slug, locale);
      if (!expected.length) {
        assert.equal(archive, null);
        continue;
      }
      assert.ok(archive?.name);
      assert.deepEqual(archive.links.map(item => item.slug).sort(), expected, model.slug);
      for (const link of archive.links) {
        assert.ok(link.opponent.trim() && link.opponent !== archive.name);
        collected.add(link.slug);
      }
    }
    const allArchived = published.filter(pair => pair.split('-vs-').some(slug => archived.some(m => m.slug === slug)));
    assert.deepEqual([...collected].sort(), allArchived.sort());
    assert.ok(collected.size > 0);
    for (const {slug} of models.filter(m => m.lifecycle !== 'deep_legacy')) {
      assert.equal(getModelComparisonArchive(slug, locale), null, slug);
    }
    assert.equal(getModelComparisonArchive('unknown', locale), null);
  });
}
