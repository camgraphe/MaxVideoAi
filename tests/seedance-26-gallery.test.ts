import assert from 'node:assert/strict';
import test from 'node:test';
import { buildModelFamilyDefinitions } from '../frontend/config/model-families';
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { getLocalizedModelData } from '../frontend/lib/examples/modelLandingData';
import { buildExamplesVersionLinks } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-version-links';

const standard = 'seedance-2-6';
const flash = 'seedance-2-6-flash';

function stage(...published: string[]) {
  const models = listRuntimeModels().map(model => structuredClone(model));
  for (const id of [standard, flash]) {
    const { publication } = models.find(model => model.id === id)!;
    const visible = published.includes(id);
    publication.model = { published: visible, indexable: visible };
    publication.examples = { published: visible, current: visible, includeInFamilyCopy: visible };
  }
  return { models, families: buildModelFamilyDefinitions(models) };
}

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`${locale} Seedance gallery follows each publication without promising a recording`, () => {
    const copy = ({ models, families }: ReturnType<typeof stage>) => getLocalizedModelData(locale, families, models).seedance!;
    const hidden = stage();
    const before = copy(hidden);
    const without = hidden.models.filter(({ id }) => id !== standard && id !== flash);
    assert.deepEqual(before, getLocalizedModelData(locale, buildModelFamilyDefinitions(without), without).seedance);
    assert.doesNotMatch(JSON.stringify(before), /2\.6|2-6/);
    const first = copy(stage(standard));
    assert.match(first.summary!, /Seedance 2\.6[^.]*4K/);
    assert.doesNotMatch(JSON.stringify(first), /2\.6 Flash/);
    const live = stage(standard, flash);
    const both = copy(live);
    assert.match(both.summary!, /Seedance 2\.6 Flash[^.]*1080p/);
    for (const current of [first, both]) {
      assert.equal(current.metaTitle, before.metaTitle);
      assert.equal(current.heroTitle, before.heroTitle);
      assert.match(current.summary!, /Seedance 2\.5 Flash.*480p.*720p/);
      assert.match(current.summary!, /1\.5 Pro/);
      assert.match(current.strengthsLimits, /16:9.*9:16/);
      assert.match(current.strengthsLimits, {
        en: /references, edit a shot or extend it/,
        fr: /références visuelles et sonores, modifiez un plan ou prolongez-le/,
        es: /referencias visuales y sonoras, edita un plano o prolóngalo/,
      }[locale]);
      assert.match(current.promptPatterns, /ping-pong/);
      assert.match(JSON.stringify(current.faq), /2\.6.*1080p/);
      assert.doesNotMatch(JSON.stringify(current), /\/video\/|current flagship|principal actual/);
    }

    const noFlashCopy = stage(standard, flash);
    noFlashCopy.models.find(model => model.id === flash)!.publication.examples.includeInFamilyCopy = false;
    assert.deepEqual(copy(noFlashCopy), first);
    assert.deepEqual(copy({ ...live, families: stage(standard).families }), first);
    const flashOnly = copy(stage(flash));
    assert.match(flashOnly.summary!, /Seedance 2\.6 Flash/);
    assert.doesNotMatch(JSON.stringify(flashOnly), /Seedance 2\.6(?! Flash)/);
    assert.deepEqual(copy(hidden), before);
  });
}

test('published Seedance models need a real prompt sample before gaining a watch link', () => {
  const { models } = stage(standard, flash);
  const links = models.filter(m => m.id === standard || m.id === flash)
    .map(({ id, slug }) => ({ engineId: id, slug, label: id }));
  assert.deepEqual(buildExamplesVersionLinks(links, [], [standard, flash]), []);
  const one = buildExamplesVersionLinks(links, [{ engineId: standard, videoId: 'fixture' }], [standard, flash]);
  assert.deepEqual(one.map(link => link.href), ['/video/fixture']);
});
