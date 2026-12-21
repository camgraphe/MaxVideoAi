import assert from 'node:assert/strict';
import test from 'node:test';
import { getRuntimeModelByCanonicalSlug, listRuntimeModels } from '../frontend/config/model-runtime.ts';
import { getPublishedComparisonSlugs } from '../frontend/lib/compare-hub/data';
import registered from '../frontend/config/compare-same-prompt.json' with { type: 'json' };
import { checkRegisteredSelections, planLaunchComparisons } from '../scripts/_lib/launch-comparisons';
import { auditComparisonVideos } from '../scripts/_lib/launch-comparison-videos';
import type { GalleryVideo } from '../frontend/server/videos';

const source = { models: listRuntimeModels(), published: new Set(getPublishedComparisonSlugs()), featured: [], registered };
test('a launch selects a current sibling and a competitor without promoting an archive or publishing a suggestion', () => {
  const seedance = getRuntimeModelByCanonicalSlug('seedance-2-6')!;
  const plan = planLaunchComparisons(seedance, source);
  assert.equal(plan.version?.slug, 'seedance-2-5-vs-seedance-2-6');
  assert.equal(plan.competitor?.slug, 'happywan-vs-seedance-2-6');
  const next = structuredClone(seedance);
  next.slug = next.id = 'next-film';
  next.family = 'new-family';
  next.publication.compare.suggestedOpponentIds = ['pika-text-to-video', 'happywan'];
  const proposal = planLaunchComparisons(next, source);
  assert.equal(proposal.version, null);
  assert.equal(proposal.competitor?.slug, 'happywan-vs-next-film');
  assert.deepEqual(proposal.competitor?.locales, []);
  assert.equal(proposal.competitor?.published, false);
  assert.throws(() => planLaunchComparisons({ ...next, category: 'image' }, source));
});

test('same-prompt discovery distinguishes configured IDs, discovered evidence and unusable results', () => {
  const left = { modelSlug: 'happywan', engineId: 'happywan' };
  const right = { modelSlug: 'happywan-prime', engineId: 'happywan-prime' };
  const base = { visibility: 'public', indexable: true, prompt: 'A slow pan.', createdAt: '2026-10-10', durationSec: 5 };
  const a = { ...base, id: 'a', engineId: left.engineId, videoUrl: 'a.mp4' } as GalleryVideo;
  const b = { ...base, id: 'b', engineId: right.engineId, videoUrl: 'b.mp4' } as GalleryVideo;
  const read = (video: GalleryVideo) => new Map([['a', a], ['b', video]]);
  const found = auditComparisonVideos(left, right, [], read(b));
  assert.equal(found.matches.length, 1);
  assert.equal(found.verifiedSelections, 0);
  assert.equal(auditComparisonVideos(right, left, found.matches, read(b)).verifiedSelections, 1);
  for (const change of [
    { visibility: 'private' }, { indexable: false }, { videoUrl: 'a.mp4' }, { engineId: 'wan-3' },
    { settingsSnapshot: { prompt: 'A slow  pan.' } },
    { settingsSnapshot: { advanced: { multiPrompt: [{ prompt: 'Cut' }] } } },
  ] satisfies Partial<GalleryVideo>[]) {
    assert.equal(auditComparisonVideos(left, right, found.matches, read({ ...b, ...change })).matches.length, 0);
  }
  checkRegisteredSelections(source);
  const happywan = registered['happywan-vs-happywan-prime'];
  assert.equal(happywan.length, 3);
  assert.equal(new Set(happywan.flatMap(row => row.videoIds)).size, 6);
  assert.throws(() => checkRegisteredSelections({ ...source, registered: { bad: [happywan[0], happywan[0]] } }));
});
