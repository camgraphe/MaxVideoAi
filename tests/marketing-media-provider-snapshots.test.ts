import assert from 'node:assert/strict';
import test from 'node:test';
import { completeMarketingSnapshot, prepareMarketingSnapshot } from '../frontend/server/marketing-media/snapshot';
import { readSeedanceFinalBindings } from '../frontend/server/marketing-media/canonical-recipe';
import type { QueryExecutor } from '../frontend/src/lib/db';

const prompt = 'Follow the red bicycle over the bridge.';
const videoUrl = 'https://media.maxvideoai.com/private/film.mp4';
const facts = {
  source: 'probe', probe: 'ffprobe', version: 1, durationSec: 8, videoDurationSec: 8,
  audioDurationSec: 8, containerDurationSec: 8, hasAudio: true,
  original: { url: videoUrl, sha256: 'a'.repeat(64), sizeBytes: 5000 },
};
const job = {
  job_id: 'final', user_id: 'owner', status: 'completed', surface: 'video', prompt,
  video_url: videoUrl, duration_sec: 8, aspect_ratio: '16:9', has_audio: true, provider_job_id: 'private-task',
};
const settings = { durationSec: 8, aspectRatio: '16:9', audio: true, resolution: '1080p' };
const assets = ['b', 'a'].map(key => ({
  id: 'private-' + key, public_id: 'ma_' + key.repeat(32), user_id: 'owner',
  url: 'https://media.maxvideoai.com/private/' + key + '.png', kind: 'image', mime_type: 'image/png',
}));

test('MAGI-2 preserves verified Sand output privately without bypassing canonical validation', () => {
  const saved = {
    schemaVersion: 1, surface: 'video', engineId: 'magi-2', mode: 'ref2v', prompt, settings, outputCount: 1,
    references: [{ kind: 'asset', role: 'reference', assetId: assets[0].public_id }],
    sandAiOutput: { taskId: job.provider_job_id, videoUrl, facts },
  };
  const prepare = (snapshot: unknown) => prepareMarketingSnapshot({
    job: { ...job, engine_id: saved.engineId, provider: 'sand_ai_direct', settings_snapshot: snapshot },
    referenceAssets: assets.slice(0, 1),
  });
  const plan = prepare(saved);
  assert.deepEqual(plan.sourceSnapshot, saved);
  assert.deepEqual(plan.recreationSnapshot.core, settings);
  assert.equal(plan.media.length, 2);
  assert.doesNotMatch(JSON.stringify(plan.publication), /sandAiOutput|private-task|sha256|assetId/);
  for (const change of [{ taskId: 'other' }, { videoUrl: assets[0].url }, { facts: {} }])
    assert.throws(() => prepare({ ...saved, sandAiOutput: { ...saved.sandAiOutput, ...change } }), /settings/);
  assert.throws(() => prepare({ ...saved, operation: 'unknown' }), /settings/);
});

function finalSource() {
  const inputs = assets.map(asset => ({
    kind: asset.kind, slotId: 'image_urls', assetId: asset.public_id, url: asset.url,
    name: 'private-filename.png', type: asset.mime_type, size: 125, width: 800, height: 600,
  }));
  const mediaFacts = {
    schemaVersion: 1, mode: 'ref2v', aspectRatio: '16:9', durationSec: 8, durationOption: null,
    hasVideoInput: false, inputVideoDurationSec: 0, attachments: structuredClone(inputs),
    trustedMediaReferences: inputs.map(({ kind, url, slotId, width, height }) =>
      ({ kind, url, fieldId: slotId, width, height, durationSec: null })),
  };
  const saved = {
    schemaVersion: 1, surface: 'video', engineId: 'seedance-2-5', engineLabel: 'Seedance 2.5',
    mode: 'ref2v', inputMode: 'ref2v', prompt, negativePrompt: null, references: [] as unknown[], outputCount: 1,
    settings: { ...settings, fps: 24 },
    core: { ...settings, fps: 24, durationOption: null, iterationCount: 1, numFrames: null },
    meta: { memberTier: 'private-tier' },
    advanced: { cfgScale: null, loop: null, shotType: null, seed: null, cameraFixed: null, safetyChecker: null,
      voiceIds: null, voiceControl: null, multiPrompt: null, extraInputValues: null },
    refs: { inputs, referenceImages: inputs.map(input => input.url), audioUrl: null, imageUrl: null, elements: null,
      videoUrls: null, endImageUrl: null, firstFrameUrl: null, lastFrameUrl: null },
    seedanceWorkflow: { step: 'final', draftJobId: 'private-draft', mediaFacts },
    byteplusInputVideoDurationSec: 0, byteplusTransport: 'modelark',
    byteplusDurableOutput: { providerJobId: job.provider_job_id, videoUrl, videoMediaFacts: facts,
      thumbUrl: 'https://media.maxvideoai.com/private/poster.jpg', costBreakdown: { provider: 'private-receipt' },
      playbackVideoUrl: 'https://media.maxvideoai.com/private/playback.mp4' },
  };
  return {
    job: { ...job, engine_id: saved.engineId, provider: 'byteplus_modelark', settings_snapshot: saved },
    referenceAssets: structuredClone(assets).reverse(), verifiedSeedanceDraftId: saved.seedanceWorkflow.draftJobId,
  };
}

test('Seedance 2.5 final retains the ordered workspace image pair and publishes only portable controls', () => {
  const source = finalSource();
  const before = structuredClone(source);
  const plan = prepareMarketingSnapshot(source);
  assert.deepEqual(source, before);
  assert.deepEqual(plan.sourceSnapshot, before.job.settings_snapshot);
  assert.deepEqual(plan.media.map(item => item.sourceUrl), [videoUrl, ...assets.map(item => item.url)]);
  const completed = completeMarketingSnapshot(plan, plan.media.map(({ sourceUrl }, i) => ({
    sourceUrl, url: 'https://media.maxvideoai.com/marketing-media/copy/' + i, key: 'marketing-media/copy/' + i,
    mime: i ? 'image/png' : 'video/mp4', sha256: 'a'.repeat(64), sizeBytes: 100,
  })));
  assert.deepEqual(completed.recreationSnapshot.core, before.job.settings_snapshot.core);
  assert.deepEqual(completed.recreationSnapshot.refs, {
    referenceImages: completed.files.slice(1).map(file => file.url),
    inputs: completed.files.slice(1).map(file => ({ kind: 'image', slotId: 'image_urls', url: file.url })),
  });
  assert.deepEqual(completed.publication.settings_snapshot, completed.recreationSnapshot);
  assert.doesNotMatch(JSON.stringify(completed.publication), /private|seedanceWorkflow|assetId|draftJobId|byteplus|ma_[ab]{32}/);
});

test('the completed owner link and current assets are checked before copying and under the publication lock', async () => {
  const { job: final, referenceAssets, verifiedSeedanceDraftId } = finalSource();
  const saved = final.settings_snapshot;
  const locks: boolean[] = [];
  let linked = true;
  let selections = 0;
  const db: QueryExecutor = {
    async query<T>(sql: string, values: readonly unknown[] = []) {
      if (sql.includes('seedance_draft_links')) {
        locks.push(sql.includes('FOR SHARE OF d'));
        assert.match(sql, /d.draft_state='ready' AND d.final_state='completed'/);
        assert.match(sql, /j.user_id=d.user_id AND j.provider_job_id=d.provider_task_id/);
        assert.deepEqual(values.slice(0, 4), [final.user_id, verifiedSeedanceDraftId, final.job_id, prompt]);
        assert.deepEqual(values.slice(4).map(value => JSON.parse(String(value))), [
          { ...saved.core, resolution: '480p', fps: null }, saved.advanced, saved.refs, saved.seedanceWorkflow.mediaFacts,
        ]);
        return (linked ? [{ draft_job_id: verifiedSeedanceDraftId }] : []) as T[];
      }
      selections++;
      assert.match(sql, /FROM media_assets/);
      assert.match(sql, /status='ready' AND deleted_at IS NULL/);
      assert.deepEqual(values, [final.user_id, saved.refs.inputs.map(input => input.assetId)]);
      return referenceAssets as T[];
    },
  };
  for (const lock of [false, true])
    assert.deepEqual(await readSeedanceFinalBindings(final, saved, db, lock), { verifiedSeedanceDraftId, referenceAssets });
  linked = false;
  assert.equal(await readSeedanceFinalBindings(final, saved, db, true), null);
  assert.deepEqual(locks, [false, true, true]);
  assert.equal(selections, 2, 'missing lineage prevents the asset lookup');
});

test('an unverifiable, changed or dependent Seedance recipe cannot fall back to the workspace copy path', () => {
  const mutations: ((source: ReturnType<typeof finalSource>) => void)[] = [
    s => { s.verifiedSeedanceDraftId = 'unrelated'; },
    s => { s.job.settings_snapshot.seedanceWorkflow.step = 'draft'; },
    s => { s.job.settings_snapshot.seedanceWorkflow.mediaFacts.attachments.reverse(); },
    s => { s.job.settings_snapshot.seedanceWorkflow.mediaFacts.trustedMediaReferences.reverse(); },
    s => { s.job.settings_snapshot.refs.inputs.pop(); },
    s => { s.job.settings_snapshot.refs.referenceImages.reverse(); },
    s => { s.job.settings_snapshot.settings.fps = 30; },
    s => { s.job.settings_snapshot.references.push({ kind: 'asset', role: 'reference', assetId: 'other' }); },
    s => { Reflect.deleteProperty(s.job.settings_snapshot, 'references'); },
    s => { Object.assign(s.job.settings_snapshot, { sourceJobId: 'other' }); },
    s => { Object.assign(s.job.settings_snapshot.advanced, { extraInputValues: { previous_interaction_id: 'other' } }); },
    s => { s.referenceAssets.pop(); },
    s => { s.referenceAssets[0].user_id = 'other'; },
    s => { s.referenceAssets[0].url = assets[0].url; },
    s => { s.referenceAssets[0].kind = 'video'; },
    s => { s.job.prompt = 'different'; },
  ];
  for (const change of mutations) {
    const source = finalSource();
    change(source);
    assert.throws(() => prepareMarketingSnapshot(source), /settings|reference/, String(change));
  }
});
