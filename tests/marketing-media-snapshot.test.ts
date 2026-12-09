import assert from 'node:assert/strict';
import test from 'node:test';
import { completeMarketingSnapshot, prepareMarketingSnapshot } from '../frontend/server/marketing-media/snapshot';

export function sourceFixture() {
  return {
    job: {
      job_id: 'existing-watch-id',
      user_id: 'owner',
      status: 'completed',
      surface: 'video',
      visibility: 'public',
      indexable: true,
      engine_id: 'luma-ray-3-2',
      engine_label: 'Luma',
      duration_sec: 5,
      prompt: 'Preserve this exact prompt.\nSecond line.',
      video_url: 'https://media.example/original.mp4',
      thumb_url: 'https://media.example/poster.jpg',
      preview_video_url: 'https://media.example/preview.mp4',
      created_at: '2026-10-22T12:00:00Z',
      aspect_ratio: '9:16',
      has_audio: true,
      final_price_cents: 100,
      settings_snapshot: {
        schemaVersion: 1,
        surface: 'video',
        engineId: 'luma-ray-3-2',
        engineLabel: 'Luma',
        inputMode: 'v2v',
        prompt: 'Preserve this exact prompt.\nSecond line.',
        negativePrompt: 'no blur',
        core: { durationSec: 5, resolution: '1080p', aspectRatio: '9:16', fps: 24, audio: true },
        advanced: { seed: 123, extraInputValues: { strength: 0.65, keyframe_times: [0, 3.2] } },
        refs: {
          videoUrls: ['https://media.example/reference.mov'],
          inputs: [
            null,
            {
              slotId: 'video_url',
              kind: 'video',
              url: 'https://media.example/reference.mov',
              assetId: 'private-owner-asset',
              segment: { start: 2, end: 7 },
            },
          ],
        },
        meta: { memberTier: 'Pro' },
        providerRequest: { apiKey: 'never-public' },
        receipt: 'never-public',
      },
    },
    output: { width: 1080, height: 1920 },
  };
}

test('marketing copy preserves exact generation settings and stable video identity while detaching all media references', () => {
  const source = sourceFixture();
  const before = structuredClone(source);
  const plan = prepareMarketingSnapshot(source);
  assert.equal(plan.media.length, 4, 'reference repeated in inputs is copied once');
  const copies = plan.media.map((item, index) => ({
    sourceUrl: item.sourceUrl,
    url: `https://media.example/marketing-media/copy/${index}`,
    key: `marketing-media/copy/${index}`,
    sizeBytes: 100,
    mime: item.kind + '/fixture',
    sha256: 'a'.repeat(64),
  }));
  const result = completeMarketingSnapshot(plan, copies);
  assert.equal(result.publication.job_id, 'existing-watch-id');
  assert.equal(result.publication.visibility, 'public');
  assert.equal(result.publication.indexable, true);
  assert.equal(result.publication.prompt, 'Preserve this exact prompt.\nSecond line.');
  assert.equal(result.publication.user_id, null, 'site copy has no customer quota owner');
  assert.deepEqual(result.recreationSnapshot.core, {
    durationSec: 5,
    resolution: '1080p',
    aspectRatio: '9:16',
    fps: 24,
    audio: true,
  });
  assert.deepEqual(result.recreationSnapshot.advanced, {
    seed: 123,
    extraInputValues: { strength: 0.65, keyframe_times: [0, 3.2] },
  });
  assert.equal(result.recreationSnapshot.negativePrompt, 'no blur');
  const refs = result.recreationSnapshot.refs as any;
  assert.equal(refs.inputs[0], null);
  assert.equal(refs.inputs[1].slotId, 'video_url');
  assert.deepEqual(refs.inputs[1].segment, { start: 2, end: 7 });
  assert.equal(refs.inputs[1].url, refs.videoUrls[0]);
  assert.match(refs.videoUrls[0], /marketing-media/);
  assert.equal(refs.inputs[1].assetId, undefined, 'reuse must not claim another account’s asset ID');
  assert.doesNotMatch(
    JSON.stringify(result.recreationSnapshot),
    /private-owner|never-public|memberTier|reference\.mov/,
  );
  assert.deepEqual(plan.sourceSnapshot, source.job.settings_snapshot, 'private provenance remains complete');
  assert.deepEqual(source, before, 'promotion never mutates the customer record');
});

test('public recreation retains the exact Modify, Extend and Reframe operation without private source bindings', () => {
  for (const [engineId, mode, operation] of [
    ['kling-o3-pro', 'v2v', 'kling-edit'],
    ['kling-o3-4k', 'v2v', 'kling-reference'],
    ['minimax-h3-max', 'v2v', 'h3-recast'],
    ['minimax-h3-max', 'v2v', 'h3-relight'],
    ['flux-3', 'v2v', 'flux-fast-edit'],
    ['flux-3-draft', 'v2v', 'flux-draft-enhance'],
    ['luma-ray-3-2', 'extend', 'luma-extend'],
    ['ltx-2-3', 'reframe', 'ltx23-reframe'],
  ]) {
    const source = sourceFixture();
    source.job.engine_id = source.job.settings_snapshot.engineId = engineId;
    source.job.settings_snapshot.inputMode = mode;
    Object.assign(source.job.settings_snapshot, {
      operation,
      sourceJobId: 'private-source-job',
      sourceOutputId: 'private-source-output',
    });
    const plan = prepareMarketingSnapshot(source);
    const result = completeMarketingSnapshot(plan, plan.media.map((file, index) => ({
      sourceUrl: file.sourceUrl,
      url: `https://media.example/marketing-media/copy/${index}`,
      key: `marketing-media/copy/${index}`,
      sizeBytes: 1,
      mime: `${file.kind}/fixture`,
      sha256: 'a'.repeat(64),
    })));
    assert.equal(result.recreationSnapshot.inputMode, mode, operation);
    assert.equal(result.recreationSnapshot.operation, operation, 'mode alone cannot distinguish the source operation');
    assert.equal((result.publication.settings_snapshot as Record<string, unknown>).operation, operation);
    assert.doesNotMatch(JSON.stringify(result.recreationSnapshot), /private-source|private-owner/);
  }
});

test('unavailable references or incomplete settings cannot silently become a ready marketing copy', () => {
  const plan = prepareMarketingSnapshot(sourceFixture());
  assert.throws(() => completeMarketingSnapshot(plan, []), /incomplete/i);
  assert.throws(
    () => prepareMarketingSnapshot({ job: { ...sourceFixture().job, settings_snapshot: null } }),
    /settings/i,
  );
  assert.throws(() => prepareMarketingSnapshot({ job: { ...sourceFixture().job, status: 'running' } }), /completed/i);
  const source = sourceFixture();
  (source.job.settings_snapshot.refs as any).firstFrameUrl = 'blob:gone';
  assert.throws(() => prepareMarketingSnapshot(source), /reference/i);
  const remoteState = sourceFixture();
  (remoteState.job.settings_snapshot.advanced.extraInputValues as any).previous_interaction_id =
    'provider-private-state';
  assert.throws(() => prepareMarketingSnapshot(remoteState), /interaction/i);
});

test('media values in model-specific inputs are copied while literal prompt text remains intact', () => {
  const source = sourceFixture();
  (source.job.settings_snapshot.advanced.extraInputValues as any).edit_keyframe_urls = [
    'https://media.example/frame.png',
  ];
  source.job.settings_snapshot.prompt = source.job.prompt = 'Describe https://example.com without changing this text';
  const plan = prepareMarketingSnapshot(source);
  assert.ok(plan.media.some((item) => item.sourceUrl === 'https://media.example/frame.png'));
  assert.ok(!plan.media.some((item) => item.sourceUrl === 'https://example.com'));
  const reordered = { ...source, job: Object.fromEntries(Object.entries(source.job).reverse()) };
  assert.equal(
    prepareMarketingSnapshot(reordered).fingerprint,
    plan.fingerprint,
    'JSONB object order cannot invalidate a source',
  );
});

test('promotion retains existing public prompt text while recreation uses the exact saved inputs', () => {
  const source = sourceFixture();
  source.job.prompt = 'Existing published description';
  const plan = prepareMarketingSnapshot(source);
  assert.equal(plan.publication.prompt, 'Existing published description');
  assert.equal(plan.recreationSnapshot.prompt, source.job.settings_snapshot.prompt);
});

test('model-specific media fields without a URL suffix are detached while textual descriptions remain exact', () => {
  const source = sourceFixture();
  const extras = source.job.settings_snapshot.advanced.extraInputValues as any;
  extras.input_image = 'https://media.example/provider-image.png';
  extras.elements = [{ video: 'https://media.example/element.mp4', description: 'https://example.com/literal' }];
  const plan = prepareMarketingSnapshot(source);
  assert.ok(plan.media.some((file) => file.sourceUrl === extras.input_image));
  assert.ok(plan.media.some((file) => file.sourceUrl === extras.elements[0].video && file.kind === 'video'));
  assert.ok(!plan.media.some((file) => file.sourceUrl === extras.elements[0].description));
  const result = completeMarketingSnapshot(
    plan,
    plan.media.map((file, index) => ({
      sourceUrl: file.sourceUrl,
      url: `https://media.example/marketing-media/copy/${index}`,
      key: `marketing-media/copy/${index}`,
      sizeBytes: 1,
      mime: 'image/png',
      sha256: 'a'.repeat(64),
    })),
  );
  const copied = (result.recreationSnapshot.advanced as any).extraInputValues;
  assert.match(copied.input_image, /marketing-media/);
  assert.match(copied.elements[0].video, /marketing-media/);
  assert.equal(copied.elements[0].description, extras.elements[0].description);
});

test('nested credentials in model-specific settings cannot enter a public recreation payload', () => {
  const source = sourceFixture();
  (source.job.settings_snapshot.advanced.extraInputValues as any).configuration = { access_token: 'private' };
  assert.throws(() => prepareMarketingSnapshot(source), /credentials/i);
});

test('registered authored demos require their explicit rendition-preserving migration', () => {
  const source = sourceFixture();
  source.job.video_url =
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/6e299d72-22dd-46f4-8260-4d6887777558.mp4';
  assert.throws(() => prepareMarketingSnapshot(source), /authored demo/i);
});

test('managed S3 aliases cannot detach an authored demo from its prepared playback renditions', () => {
  const previous = { bucket: process.env.S3_BUCKET, region: process.env.S3_REGION, base: process.env.S3_PUBLIC_BASE_URL };
  process.env.S3_BUCKET = 'marketing-identity-fixture';
  process.env.S3_REGION = 'us-east-1';
  process.env.S3_PUBLIC_BASE_URL = 'https://media.maxvideoai.com';
  const path = '/renders/301cc489-d689-477f-94c4-0b051deda0bc/6e299d72-22dd-46f4-8260-4d6887777558.mp4';
  try {
    for (const host of ['marketing-identity-fixture.s3.amazonaws.com', 'marketing-identity-fixture.s3.us-east-1.amazonaws.com']) {
      const source = sourceFixture();
      source.job.video_url = `https://${host}${path}`;
      assert.throws(() => prepareMarketingSnapshot(source), /authored demo/i, host);
    }
    const unrelated = sourceFixture();
    unrelated.job.video_url = `https://another-bucket.s3.amazonaws.com${path}`;
    assert.equal(prepareMarketingSnapshot(unrelated).media[0].sourceUrl, unrelated.job.video_url);
  } finally {
    for (const [key, value] of Object.entries({ S3_BUCKET: previous.bucket, S3_REGION: previous.region, S3_PUBLIC_BASE_URL: previous.base })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('a prepared hover clip stays bound to its copied original and is included in storage accounting', () => {
  const plan = prepareMarketingSnapshot(sourceFixture());
  const copies = plan.media.map((file, index) => {
    const key = 'marketing-media/copy/' + index;
    const url = 'https://media.example/' + key;
    const wideKey = 'marketing-media/copy/hover-v1/' + 'b'.repeat(64) + '.mp4';
    const hoverPreview = { sourceUrl: url, url: 'https://media.example/' + wideKey, key: wideKey,
      sizeBytes: 240, mime: 'video/mp4', sha256: 'b'.repeat(64) };
    return {
      sourceUrl: file.sourceUrl, url, key, sizeBytes: 100, mime: file.kind + '/fixture', sha256: 'a'.repeat(64),
      ...(file.role === 'original' ? { hoverPreview } : {}),
    };
  });
  const result = completeMarketingSnapshot(plan, copies);
  const original = copies.find(file => file.hoverPreview)!;
  assert.equal(result.publication.video_url, original.url);
  assert.deepEqual(result.publication.hover_preview, { sourceUrl: original.url, url: original.hoverPreview.url });
  assert.equal(result.files.length, copies.length + 1);
  assert.deepEqual(result.files.find(file => file.key === original.hoverPreview.key), original.hoverPreview);
  assert.equal(result.sizeBytes, copies.length * 100 + 240);
});
