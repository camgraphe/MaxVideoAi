import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { createCinemaPrices } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/pricing';
import { buildReel } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/reel';
import { buildStories } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/stories';
import { HERO_VIDEO_ORDER } from '../frontend/components/marketing/home/home-redesign-visuals';
import demos from '../frontend/config/home-cinema-demos.json';
import posters from '../frontend/config/home-posters.generated.json';
import manifest from '../frontend/config/public-video-renditions.manifest.json';
import { resolvePublicVideoRendition } from '../frontend/lib/public-video-renditions';
import { happyWanCustomerTariffs } from '../frontend/config/happywan-customer-tariffs';
import { computeCanonicalPublicSnapshot } from '../frontend/server/pricing/quote-public';
import { quotePublicModelScenario, resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';

test('the cinema opening is a complete reviewed film in both profiles and the existing hero stays independent', () => {
  const opening = buildReel('en', null)[0];
  const entry = manifest.entries.find(item => item.assetId === 'magi-2-the-leap');
  assert.ok(entry);
  assert.equal(opening.videoSrc, entry.original.url);
  assert.equal(opening.watch, '/video/magi-2-the-leap');
  assert.equal(opening.duration, entry.original.probe.durationSeconds);
  assert.equal(HERO_VIDEO_ORDER[0], 'happywan');
  assert.equal(posters.cinemaDesktop.url, opening.poster);
  assert.equal(posters.cinemaMobile.url, opening.mobile);
  assert.ok(posters.cinemaMobile.bytes < 26_000 && posters.cinemaMobile.bytes < posters.cinemaDesktop.bytes * .7);
  for (const profile of ['mobile', 'desktop'] as const) {
    const active = entry.renditions[profile];
    assert.ok(active?.httpCheck && active.activatedAt);
    assert.equal(active.httpCheck.totalBytes, active.bytes);
    assert.equal(active.probe.videoFrameCount, 250);
    assert.ok(active.probe.audio);
    assert.equal(active.probe.audio.packetPayloadSha256, entry.original.probe.audio?.packetPayloadSha256);
    assert.equal(resolvePublicVideoRendition(opening.videoSrc, profile).src, active.url);
  }
});

test('the approved demonstrations are immutable, have no private paths and share the measured edit boundary', () => {
  const paths = [
    ...[demos.create, demos.edit, demos.extend].flatMap(item => [item.clip, item.cover, item.poster]),
    demos.studio.reference, demos.studio.clip, demos.dialogue,
  ];
  assert.equal(new Set(paths).size, 12);
  assert.equal(existsSync('frontend/public/assets/home-cinema'), false, 'keep demo binaries out of the public repository');
  const files = paths.map(url => {
    assert.match(url, /^https:\/\/media\.maxvideoai\.com\/marketing\/home-cinema\/[a-f0-9]{64}\.(mp4|webp|m4a)$/);
    return url.slice(url.lastIndexOf('/') + 1);
  });
  // Lock the role-to-content mapping, including the order of covers and posters.
  // Verify CDN bytes and range responses separately at publication time.
  assert.equal(
    createHash('sha256').update(files.join('\n')).digest('hex'),
    'ef31d4d10878824abbb873239729ba517214c38ca7b8934ca2ecb28c25de872c',
  );
  assert.equal(demos.extend.joinFrame, 86);
  assert.equal(demos.extend.fps, 24);
  assert.equal(demos.extend.joinFrame + demos.extend.addedSeconds * demos.extend.fps, 254);
  assert.equal(demos.studio.seconds, 14);
  for (const locale of ['en', 'fr', 'es'] as const) {
    const stories = buildStories(locale, null);
    const diner = stories.find(s => s.key === 'audio');
    assert.ok(diner);
    assert.equal(diner.mode, 't2v');
    assert.equal(diner.listen, demos.dialogue);
    assert.match(diner.clip!, /^\/assets\/model-examples\/seedance-2-5-flash\/[a-f0-9]{64}\.mp4$/);
    assert.equal(diner.watch, undefined);
    assert.deepEqual(buildStories(locale, null, false), stories.filter(s => s.key !== 'audio'));
  }
});

test('a five-second hero example never supplies a price to Studio or vice versa', async () => {
  const reads: { durationSec: number; referenceImageCount?: number }[] = [];
  const prices = createCinemaPrices('en', async input => {
    reads.push(input);
    assert.ok(resolvePublicModelScenario(input));
    return quotePublicModelScenario(input, scenario => computeCanonicalPublicSnapshot(scenario.context, {
      pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
      loadCustomerTariffState: async () => ({
        status: 'loaded', active: true, revision: 1, versionedCells: happyWanCustomerTariffs, databaseCells: [],
      }),
    }));
  });
  const scene = { durationSec: demos.studio.seconds, referenceImageCount: 1 };
  const brief = ['happywan-prime', '720p', true, 'ref2v'] as const;
  const studio = prices(...brief, scene);
  assert.equal(studio, prices(...brief, scene));
  const short = prices(...brief, { ...scene, durationSec: 5 });
  assert.notEqual(studio, short);
  assert.notEqual(studio, prices(...brief, { ...scene, referenceImageCount: 2 }));
  assert.deepEqual(reads.map(i => [i.durationSec, i.referenceImageCount]), [[14, 1], [5, 1], [14, 2]]);
  assert.equal((await studio).amount, '$3.14');
  assert.notEqual((await studio).amount, (await short).amount);
  const missing = createCinemaPrices('es', async () => ({ status: 'unavailable' }));
  assert.deepEqual(await missing(...brief, scene), { sample: false, amount: null });
});
