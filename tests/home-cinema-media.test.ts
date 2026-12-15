import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { createCinemaPrices } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/pricing';
import { buildReel } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/reel';
import films from '../frontend/config/magi-2-reviewed-films.json';
import publicVideos from '../frontend/config/public-video-sources.json';
import { buildStories, vesperPair } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/stories';
import { HERO_VIDEO_ORDER } from '../frontend/components/marketing/home/home-redesign-visuals';
import demos from '../frontend/config/home-cinema-demos.json';
import posters from '../frontend/config/home-posters.generated.json';
import manifest from '../frontend/config/public-video-renditions.manifest.json';
import { resolvePublicVideoRendition } from '../frontend/lib/public-video-renditions';
import { happyWanCustomerTariffs } from '../frontend/config/happywan-customer-tariffs';
import { computeCanonicalPublicSnapshot } from '../frontend/server/pricing/quote-public';
import { quotePublicModelScenario, resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';

test('the cinema opening is a complete reviewed film in both profiles and the existing hero stays independent', () => {
  const chapters = buildReel('en', null);
  const opening = chapters[0];
  const entry = manifest.entries.find(item => item.assetId === 'sunny-side-up-home');
  assert.ok(entry);
  assert.equal(opening.videoSrc, entry.original.url);
  assert.equal(new Set(chapters.map(c => c.videoSrc)).size, 1);
  assert.deepEqual(chapters.map(c => c.start * 24), [0, 253, 453, 572, 855]);
  assert.deepEqual(chapters.map(c => c.end * 24), [253, 453, 572, 855, 1179]);
  assert.deepEqual(chapters.map(c => c.duration), [11, 11, 10, 14, 7]);
  assert.equal(chapters.at(-1)?.end, entry.original.probe.durationSeconds);
  const source = publicVideos.sources.find(item => item.assetId === entry.assetId);
  assert.deepEqual(source?.mobileReelFrames, chapters.map(c => c.start * 24));
  assert.equal(entry.renditions.mobile?.profileVersion, 'public-reel-v1');
  assert.equal(entry.renditions.desktop?.profileVersion, 'public-demo-v1');
  assert.ok(entry.renditions.mobile && entry.renditions.mobile.bytes < 8_000_000);
  assert.ok(entry.renditions.mobile.probe.fastStart);
  assert.ok(manifest.entries.some(item => item.assetId === 'magi-2-the-leap'));
  assert.equal(HERO_VIDEO_ORDER[0], 'happywan');
  assert.equal(posters.cinemaDesktop.url, opening.poster);
  assert.equal(posters.cinemaMobile.url, opening.mobile);
  assert.ok(posters.cinemaMobile.bytes < 26_000 && posters.cinemaMobile.bytes < posters.cinemaDesktop.bytes * .7);
  for (const profile of ['mobile', 'desktop'] as const) {
    const active = entry.renditions[profile];
    assert.ok(active?.httpCheck && active.activatedAt);
    assert.equal(active.httpCheck.totalBytes, active.bytes);
    assert.equal(active.probe.videoFrameCount, 1179);
    assert.ok(active.probe.audio);
    assert.equal(active.probe.audio.packetPayloadSha256, entry.original.probe.audio?.packetPayloadSha256);
    assert.equal(resolvePublicVideoRendition(opening.videoSrc, profile).src, active.url);
  }
});

test('each chapter keeps its five-second price example across locales regardless of the watch duration', async () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const requests: unknown[] = [];
    const quote = createCinemaPrices(locale, async input => {
      const { modelId, mode, resolution, audio, durationSec, aspectRatio } = input;
      requests.push([modelId, mode, resolution, audio, durationSec, aspectRatio]);
      return { status: 'unavailable' };
    });
    for (const film of buildReel(locale, null)) {
      await quote(film.id, film.resolution, film.audio, film.mode);
    }
    assert.deepEqual(requests, [
      ['happywan', 't2v', '480p', false, 5, '16:9'],
      ['magi-2', 'i2v', '1080p', true, 5, '16:9'],
      ['wan-3', 't2v', '480p', false, 5, '16:9'],
      ['seedance-2-5', 't2v', '480p', false, 5, '16:9'],
      ['kling-v4', 't2v', '720p', true, 5, '16:9'],
    ], locale);
  }
});

test('the approved demonstrations are immutable, have no private paths and share the measured edit boundary', () => {
  const paths = [
    ...[demos.create, demos.edit, demos.extend].flatMap(item => [item.clip, item.cover, item.poster]),
    demos.studio.reference, demos.studio.clip, demos.dialogue,
    demos.vesper.original, demos.vesper.edited, demos.vesper.clip,
  ];
  assert.equal(new Set(paths).size, 15);
  assert.equal(existsSync('frontend/public/assets/home-cinema'), false, 'keep demo binaries out of the public repository');
  const files = paths.map(url => {
    assert.match(url, /^https:\/\/media\.maxvideoai\.com\/marketing\/home-cinema\/[a-f0-9]{64}\.(mp4|webp|m4a)$/);
    return url.slice(url.lastIndexOf('/') + 1);
  });
  // Lock the role-to-content mapping, including the order of covers and posters.
  // Verify CDN bytes and range responses separately at publication time.
  assert.equal(
    createHash('sha256').update(files.join('\n')).digest('hex'),
    '4ba22cb0eb7c643427ea52f4b443c62cd850b7b95685fb9d87c309b1f8813f34',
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

test('The Vesper wipe is pinned to the original driver and the corrected public release', () => {
  assert.equal(vesperPair.source, films.driver.sha256);
  assert.equal(vesperPair.source, films.vesper.inputs.find(i => i.ext === 'mp4')?.sha256);
  assert.equal(vesperPair.result, publicVideos.sources.find(v => v.assetId === 'magi-2-vesper-edit')?.sha256);
  assert.notEqual(vesperPair.result, films.vesper.sha256);
  for (const locale of ['en', 'fr', 'es'] as const) {
    const example = (host: string | null, enabled: boolean) => buildStories(locale, host, enabled).find(s => s.key === 'video')!;
    const sample = example('http://127.0.0.1:42000', true);
    assert.equal(sample.cover, demos.vesper.original);
    assert.equal(sample.editedPoster, demos.vesper.edited);
    assert.equal(sample.clip, demos.vesper.clip);
    assert.equal(sample.stills?.length, 1);
    for (const poster of [example(null, true), example(null, false), example('http://127.0.0.1:42000', false)]) {
      assert.equal(poster.clip, undefined, 'the hosted pair requires a match in the public video lookup');
      assert.equal(poster.editedPoster, undefined);
      assert.ok(poster.watch?.endsWith('/video/magi-2-boutonniere-vesper'));
    }
  }
});
