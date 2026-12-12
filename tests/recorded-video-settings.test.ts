import assert from 'node:assert/strict';
import test from 'node:test';
import { mapGalleryVideoRow, type VideoRow } from '../frontend/server/videos-normalization';
import { deriveWatchPageSignals } from '../frontend/server/watch-page-signals';
import { projectExampleWatchDetail } from '../frontend/server/example-watch-detail';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { prepareMarketingSnapshot } from '../frontend/server/marketing-media/snapshot';
import { buildVideoSitemapXml } from '../frontend/server/sitemaps/video-xml';
import { VIDEO_SEO_WATCHLIST } from '../frontend/config/video-seo-watchlist';

const prompt = 'A woman runs across a parking garage towards a yellow taxi.';
const kling = {
  schemaVersion: 1, engineId: 'kling-v4', surface: 'video', mode: 't2v', prompt, outputCount: 1,
  references: [], settings: { durationSec: 18, resolution: '720p', aspectRatio: '16:9' },
  falQueueReceiptRequired: true,
};
const seedance = {
  schemaVersion: 1, engineId: 'seedance-2-5', surface: 'video', mode: 't2v', prompt, outputCount: 1,
  references: [], settings: { durationSec: 15, resolution: '480p', aspectRatio: '16:9', audio: true },
  byteplusTransport: { receipt: 'private-receipt' },
};
function row(settings: Record<string, unknown>, engine = kling.engineId, duration = 18): VideoRow {
  return {
    job_id: 'recorded-video', user_id: 'private-actor', engine_id: engine, engine_label: engine,
    duration_sec: duration, prompt, thumb_url: 'https://media.example/cover.jpg',
    video_url: 'https://media.example/clip.mp4', preview_video_url: null, keyframe_urls: null,
    aspect_ratio: '16:9', has_audio: true, can_upscale: false, created_at: '2026-10-12T12:00:00Z',
    visibility: 'public', indexable: true, featured: false, featured_order: null, final_price_cents: null,
    currency: null, settings_snapshot: settings,
  };
}
function plan(snapshot: Record<string, unknown>, engine?: string, duration?: number) {
  return prepareMarketingSnapshot({ job: { ...row(snapshot, engine, duration), status: 'completed', surface: 'video' } });
}

for (const request of [kling, seedance]) {
  test(request.engineId + ' keeps the actual text recipe without fabricating a setting or sharing transport data', () => {
    const { engineId, settings } = request;
    const saved = structuredClone(request);
    const video = mapGalleryVideoRow(row(request, engineId, settings.durationSec));
    const signals = deriveWatchPageSignals({ video });
    assert.equal(signals.mode, 't2v');
    assert.equal(signals.resolution, settings.resolution);
    assert.deepEqual((video.settingsSnapshot as { core: unknown }).core, settings);
    const copy = plan(request, engineId, settings.durationSec);
    assert.equal(copy.recreationSnapshot.inputMode, 't2v');
    assert.deepEqual(copy.recreationSnapshot.core, settings);
    assert.deepEqual(copy.recreationSnapshot.refs, {});
    assert.equal(copy.recreationSnapshot.prompt, prompt);
    assert.deepEqual(copy.sourceSnapshot, saved);
    assert.deepEqual(request, saved);
    assert.doesNotMatch(JSON.stringify([video.settingsSnapshot, copy.publication]), /private-|byteplusTransport|falQueue/);
  });
}

for (const [mode, tag, display] of [
  ['i2v', 'image-to-video', 'Image-to-video workflow'],
  ['ref2v', 'reference-to-video', 'Reference-to-video workflow'],
]) {
  test('admin, public details and sitemap share ' + mode + ' without publishing any inputs or inventing a text price', async () => {
    const references = [
      { kind: 'asset', role: 'reference', assetId: 'private-asset' },
      { kind: 'https', role: 'first_frame', mediaKind: 'image', url: 'https://private-host/image?token=secret' },
    ];
    const saved = { ...seedance, mode, references, settings: { ...seedance.settings, fps: 24, secret: 'private-token' } };
    const video = mapGalleryVideoRow(row(saved, seedance.engineId, 15));
    assert.equal(video.generationMode, mode);
    const signals = deriveWatchPageSignals({ video });
    assert.equal(signals.mode, mode);
    assert.equal(signals.fps, 24);
    assert.equal(signals.whatThisShows[0], display);
    assert.ok(signals.capabilityTags.includes(tag));
    assert.ok(!signals.capabilityTags.includes('text-to-video'));
    assert.deepEqual(signals.sourceImages, []);
    const xml = buildVideoSitemapXml([{ video, signals, related: [], entry: { ...VIDEO_SEO_WATCHLIST[0], id: video.id } }]);
    assert.ok(xml.includes('<video:tag>' + tag + '</video:tag>'));
    assert.doesNotMatch(xml, /text-to-video|private-|secret/);
    const detail = await projectExampleWatchDetail(video, null, async () => assert.fail('Unexpected text quote'), getBaseEngines());
    assert.ok(detail);
    assert.equal(detail.scenario, null);
    assert.deepEqual(detail.quotes, []);
    assert.deepEqual(detail.references, []);
    assert.doesNotMatch(JSON.stringify([video.settingsSnapshot, signals, detail]), /private-|secret|byteplusTransport/);
    assert.equal(video.recreationSnapshot, undefined);
  });
}

test('existing workspace and marketing modes do not get a text summary', () => {
  for (const mode of ['ref2v', 'r2v', 'v2v', 'fl2v', 'extend', 'a2v']) {
    const snapshot = { schemaVersion: 1, surface: 'video', engineId: kling.engineId, inputMode: mode,
      prompt, core: kling.settings, refs: {} };
    const video = mapGalleryVideoRow({ ...row(snapshot), generation_mode: mode });
    assert.deepEqual(video.settingsSnapshot, snapshot);
    const signals = deriveWatchPageSignals({ video });
    assert.doesNotMatch(signals.whatThisShows[0], /Text-to-video|Video generation$/i, mode);
    if (mode === 'ref2v') assert.equal(signals.whatThisShows[0], 'Reference-to-video workflow');
  }
});

test('launch records convey a verified image mode only, without becoming a reusable recipe', () => {
  const snapshot = { surface: 'video', source: 'p0-launch-production-import', mode: 'i2v',
    sourceKind: 'image', launchAssetId: 'launch', sourceAssetIds: ['private-source'], modelId: 'ltx-2-5-pro' };
  const video = mapGalleryVideoRow(row(snapshot, snapshot.modelId));
  assert.equal(deriveWatchPageSignals({ video }).mode, 'i2v');
  assert.doesNotMatch(JSON.stringify(video.settingsSnapshot), /private-source/);
  assert.throws(() => plan(snapshot, snapshot.modelId), /settings/i);
  assert.equal(mapGalleryVideoRow(row(snapshot)).generationMode, undefined);
});

for (const inputMode of ['i2v', 'ref2v', 't2v'] as const) {
  test('workspace ' + inputMode + ' preserves comparisons and distinguishes text-only proposals', async () => {
    const saved = { schemaVersion: 1, surface: 'video', inputMode, prompt, engineId: kling.engineId,
      core: kling.settings, refs: inputMode === 't2v' ? {} : { imageUrl: 'https://media.example/reference.jpg' } };
    const video = mapGalleryVideoRow({ ...row(saved), generation_mode: inputMode, output_width: 1280, output_height: 720 });
    const detail = await projectExampleWatchDetail(video, null, async () => ({ totalCents: 20, currency: 'USD' }), getBaseEngines());
    assert.ok(detail?.quotes.length);
    assert.equal(detail.scenario?.resolution, '720p');
    assert.equal(detail.textOnlyProposal, inputMode === 't2v' ? undefined : true);
    assert.ok(detail.quotes.every(quote => quote.amountCents === 20 && !quote.href.includes('reference.jpg')));
    assert.deepEqual(detail.references, []);
  });
}

test('unsupported and inconsistent requests cannot become partial public recipes', () => {
  for (const patch of [
    { mode: 'unknown' }, { surface: 'image' }, { schemaVersion: 2 }, { engineId: 'other' },
    { prompt: 'wrong film' }, { outputCount: 2 }, { references: null }, { settings: {} },
    { settings: { ...kling.settings, durationSec: 12 } }, { settings: { ...kling.settings, audio: 'false' } },
    { settings: { ...kling.settings, documentUrl: 'https://private-host/image?token=secret' } },
    { sourceJobId: 'private-job' }, { operation: 'kling-edit' }, { subjects: [{}] },
    { mode: 'i2v', references: [] }, { mode: 'ref2v', references: [{ kind: 'asset', assetId: 'private-asset', role: 'reference' }] },
  ]) assert.throws(() => plan({ ...kling, ...patch }), /settings|reference|recipe|input/i);
  const malformed = { ...kling, mode: 'ref2v', engineId: 'wrong-film', references: [{ assetId: 'private-asset' }] };
  const publicRow = mapGalleryVideoRow(row(malformed));
  assert.equal(publicRow.generationMode, undefined);
  assert.equal(publicRow.settingsSnapshot, undefined);
  const personal = { ...malformed, engineId: 'ltx-2-5-pro' };
  assert.deepEqual(mapGalleryVideoRow({ ...row(personal, personal.engineId), visibility: 'private' }).settingsSnapshot, personal);
});

test('preserves explicit false controls and rejects unverified URLs', () => {
  const settings = { ...kling.settings, durationSec: 10, audio: false, enablePromptExpansion: false };
  const result = plan({ ...kling, engineId: 'wan-3', settings }, 'wan-3', 10);
  assert.deepEqual(result.recreationSnapshot.advanced, { extraInputValues: { enable_prompt_expansion: false } });
  assert.equal((result.recreationSnapshot.core as { audio: boolean }).audio, false);
  assert.throws(() => plan({ ...kling, mode: 'i2v', references: [
    { kind: 'https', mediaKind: 'image', role: 'first_frame', url: 'https://private-host/unknown.jpg' },
  ] }), /reference/i);
});

function referencePlan(engineId: string, mode: string, sources: string[], settings: Record<string, unknown> = {}) {
  const referenceAssets = sources.map((source, i) => {
    const kind = source.split('/')[1];
    return { id: String(i), public_id: 'ma_' + String(i).padStart(32, '0'), user_id: 'private-actor',
      kind, mime_type: kind === 'image' ? 'image/png' : kind === 'video' ? 'video/mp4' : 'audio/mpeg',
      url: 'https://media.maxvideoai.com/owner/input-' + i };
  });
  const references = sources.map((source, i) => ({
    kind: 'asset', role: source.split('/')[0], assetId: referenceAssets[i].public_id,
  }));
  const saved = { ...seedance, engineId, mode, settings: { ...seedance.settings, ...settings }, references,
    providerVideoCopy: { key: 'private-execution' }, byteplusStorageCopy: { owner: 'private-actor' } };
  const copy = prepareMarketingSnapshot({
    job: { ...row(saved, engineId, 15), status: 'completed' }, referenceAssets: referenceAssets.toReversed(),
  });
  assert.deepEqual(copy.sourceSnapshot, saved);
  assert.doesNotMatch(JSON.stringify(copy.recreationSnapshot), /private-|ma_000|assetId|providerVideoCopy|byteplus/);
  return (copy.recreationSnapshot.refs as { inputs: {slotId: string; url: string}[] }).inputs;
}

test('reference slots follow the request order and active fields, independent of database ordering', () => {
  const refs = referencePlan('seedance-2-5', 'ref2v', ['reference/image', 'reference/image', 'reference/video']);
  assert.deepEqual(refs.map(ref => ref.slotId), ['image_urls', 'image_urls', 'video_urls']);
  assert.deepEqual(refs.map(ref => ref.url.split('-').at(-1)), ['0', '1', '2']);
  assert.deepEqual(referencePlan('minimax-h3', 'i2v', ['first_frame/image', 'reference/audio'])
    .map(ref => ref.slotId), ['image_url', 'target_audio_url']);
  assert.deepEqual(referencePlan('ltx-2-5-fast', 'a2v', ['source/audio', 'first_frame/image'], { aspectRatio: 'auto' })
    .map(ref => ref.slotId), ['audio_url', 'image_url']);
});

test('incomplete frame pairs, wrong roles, duplicate slots and missing source videos cannot be copied', () => {
  assert.throws(() => referencePlan('veo-3-1-lite', 'fl2v', ['first_frame/image']), /reference/i);
  assert.throws(() => referencePlan('seedance-2-5', 'i2v', ['first_frame/image', 'first_frame/image']), /reference/i);
  assert.throws(() => referencePlan('seedance-2-5', 'ref2v', ['last_frame/image']), /reference/i);
  assert.throws(() => referencePlan('wan-3-prime', 'v2v', ['reference/image']), /reference/i);
});

test('launch records and requests cannot override an existing workspace recipe or an editorial gate', () => {
  const workspace = { ...kling, mode: 'i2v', inputMode: 't2v', core: { resolution: '1080p' }, refs: {} };
  assert.equal(deriveWatchPageSignals({ video: mapGalleryVideoRow(row(workspace)) }).resolution, '1080p');
  const id = 'private-asset';
  const record = { ...kling, prompt: 'A cat.', mode: 'i2v', references: [{ kind: 'asset', role: 'first_frame', assetId: id }] };
  const video = mapGalleryVideoRow({ ...row(record), prompt: record.prompt });
  const signals = deriveWatchPageSignals({ video });
  assert.equal(signals.mode, 'i2v');
  assert.deepEqual(signals.sourceImages, []);
  assert.equal(signals.indexable, false);
});
