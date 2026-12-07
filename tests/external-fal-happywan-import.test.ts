import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { externalFalImportPlan, importDigest, parseExternalFalImport } from '../frontend/server/external-fal-import/contract';
import { verifyExternalFalEvidence, verifyImportJournal } from '../frontend/server/external-fal-import/evidence';
import type { ImportAsset } from '../frontend/server/external-fal-import';
import { externalFalImportInventory } from '../frontend/server/external-fal-import/inventory';
import { happyWanImportSettings, isHappyWanExternalFalImport } from '../frontend/server/external-fal-import/happywan';
import { HAPPYWAN_ENGINE_IDS, HAPPYWAN_MODES, happyWanFalEndpoint, type HappyWanEngineId, type HappyWanMode } from '../frontend/lib/happywan';

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const provider = {
  start: 'https://v3b.fal.media/files/demo/first.png',
  end: 'https://v3b.fal.media/files/demo/last.png',
  video: 'https://v3b.fal.media/files/demo/source.mp4',
  result: 'https://v3b.fal.media/files/demo/generated.mp4',
  audio: 'https://v3b.fal.media/files/demo/guide.wav',
};
const reference = (slotId: string, kind: 'image' | 'video' | 'audio', url: string, key: string) => ({
  slotId, kind, providerUrl: url, assetId: `ma_${key.repeat(32)}`, sha256: key.repeat(64),
});

function fixture(engineId: HappyWanEngineId, mode: HappyWanMode) {
  const opening = reference('start_image_url', 'image', provider.start, '1');
  const closing = reference('end_image_url', 'image', provider.end, '2');
  const source = reference('video_url', 'video', provider.video, '3');
  const image = reference('reference_image_urls.0', 'image', provider.start, '1');
  const video = reference('reference_video_urls.0', 'video', provider.video, '3');
  const audio = reference('reference_audio_urls.0', 'audio', provider.audio, '4');
  const modeInputs = {
    t2v: { body: { duration: 45, aspect_ratio: '21:9' }, references: [] },
    i2v: { body: { duration: 3, aspect_ratio: 'adaptive', end_image_url: provider.end,
      ...(engineId === 'happywan' ? { start_image_url: provider.start } : {}) },
    references: engineId === 'happywan' ? [opening, closing] : [closing] },
    ref2v: { body: { duration: 3, aspect_ratio: 'adaptive', reference_image_urls: [provider.start],
      reference_video_urls: [provider.video], reference_audio_urls: [provider.audio] }, references: [image, video, audio] },
    v2v: { body: { video_url: provider.video }, references: [source] },
    extend: { body: { duration: 3, video_url: provider.video }, references: [source] },
  }[mode];
  return { schemaVersion: 1, engineId, mode, endpoint: happyWanFalEndpoint(engineId, mode),
    ownerUserId: '11111111-1111-4111-8111-111111111111', providerRequestId: '99999999-9999-4999-8999-999999999999',
    providerInput: { prompt: 'The subject crosses the set.', resolution: '480p', audio: engineId === 'happywan', ...modeInputs.body },
    videoAssetId: `ma_${'5'.repeat(32)}`, videoSha256: '6'.repeat(64), evidenceSha256: '7'.repeat(64),
    references: modeInputs.references };
}

test('HappyWan private import supports every native mode and keeps the submitted request exact', () => {
  for (const engineId of HAPPYWAN_ENGINE_IDS) {
    for (const mode of HAPPYWAN_MODES) {
      const manifest = fixture(engineId, mode);
      const input = parseExternalFalImport(manifest);
      assert.deepEqual(input.providerInput, manifest.providerInput);
      assert.deepEqual(input.references, manifest.references);
      const plan = externalFalImportPlan(input);
      assert.equal(plan.visibility, 'private');
      assert.equal(plan.indexable, false);
      assert.equal(plan.financialWrites, 0);
      assert.equal(plan.timingSamples, 0);
    }
  }
});

test('HappyWan Prime inventory uses the Prime model and shared HappyWan family only as pending placements', () => {
  const inventory = externalFalImportInventory(fixture('happywan-prime', 'i2v'));
  assert.equal(inventory.verified, false);
  assert.equal(inventory.currentCuration, null);
  assert.deepEqual(inventory.placements.map(({ destination, status }) => [destination, status]), [
    ['examples-happywan-prime', 'pending-review'], ['family-happywan', 'pending-review'], ['selected-video-seo', 'pending-review'],
  ]);
});

test('HappyWan rejects noncanonical endpoint, resolution, source fields and reference copies', () => {
  const edit = fixture('happywan-prime', 'v2v');
  const refs = fixture('happywan', 'ref2v');
  assert.throws(() => parseExternalFalImport({ ...edit, endpoint: happyWanFalEndpoint('happywan', 'v2v') }), /ENDPOINT_MODE/);
  assert.throws(() => parseExternalFalImport({ ...edit, providerInput: { ...edit.providerInput, duration: 3 } }), /NOT_CANONICAL/);
  assert.throws(() => parseExternalFalImport({ ...edit, providerInput: { ...edit.providerInput, aspect_ratio: '16:9' } }), /NOT_CANONICAL/);
  assert.throws(() => parseExternalFalImport({ ...edit, providerInput: { prompt: 'No source', resolution: '480p', audio: true }, references: [] }), /SOURCE|source/);
  assert.throws(() => parseExternalFalImport({ ...edit, providerInput: { ...edit.providerInput, resolution: '4k' } }));
  assert.throws(() => parseExternalFalImport({ ...refs, references: [...refs.references].reverse() }), /REFERENCE_MAPPING/);
  assert.throws(() => parseExternalFalImport({ ...refs, references: refs.references.map(item => ({ ...item, kind: 'image' })) }), /REFERENCE_MAPPING/);
  const transformed = refs.references.map(item => ({ ...item, storedRepresentation: { transform: 'canonical-png-normalization-v1', sha256: '8'.repeat(64) } }));
  assert.throws(() => parseExternalFalImport({ ...refs, references: transformed }), /TRANSFORM_KIND/);
});

test('HappyWan recipes retain real mode settings and use only owned media in typed reuse slots', () => {
  for (const mode of HAPPYWAN_MODES) {
    const input = parseExternalFalImport(fixture('happywan-prime', mode));
    assert.ok(isHappyWanExternalFalImport(input));
    const assets = input.references.map(ref => ({ public_id: ref.assetId, url: `https://media.maxvideoai.com/owner/${ref.assetId}`,
      mime_type: ref.kind + '/test', size_bytes: 10, width: 640, height: 360 }));
    const proof = input.references.map(ref => ({ assetId: ref.assetId, providerSha256: ref.sha256, durableSha256: ref.sha256,
      transform: 'none' as const, ...(ref.kind === 'image' ? {} : { durationSec: 3 }) }));
    const settings = happyWanImportSettings(input, assets, proof);
    assert.deepEqual(settings.refs.inputs.map(slot => [slot.slotId, slot.kind, slot.url, slot.durationSec]), input.references.map((ref, index) => [
      ref.slotId.replace(/\.\d+$/, ''), ref.kind, assets[index].url, proof[index].durationSec,
    ]));
    assert.equal(settings.core.durationSec, input.providerInput.duration ?? null);
    assert.equal(settings.core.aspectRatio, input.providerInput.aspect_ratio === 'adaptive' ? 'auto' : input.providerInput.aspect_ratio ?? null);
    assert.equal(settings.core.audio, false);
  }
});

function captured(input: ReturnType<typeof fixture>, intent: object) {
  const url = `https://queue.fal.run/alibaba/happy-wan/requests/${input.providerRequestId}`;
  const submission = { request_id: input.providerRequestId, status: 'IN_QUEUE', response_url: url, status_url: url + '/status' };
  const doc = { intent, submission, status: { ...submission, status: 'COMPLETED' }, result: { video: { url: provider.result }, duration: 3 } };
  return { format: 'maxvideoai-happywan-recorded-files-v1', assembledAt: '2026-12-07T21:00:00Z',
    files: Object.fromEntries(Object.entries(doc).map(([name, value]) => {
      const utf8 = JSON.stringify(value, null, 2) + '\n';
      return [name, { utf8, sha256: sha(utf8) }];
    })) as Record<keyof typeof doc, { utf8: string; sha256: string }> };
}

test('HappyWan I2V preserves an omitted aspect ratio in the Fal evidence and reuses the provider default', () => {
  for (const engineId of HAPPYWAN_ENGINE_IDS) {
    const manifest = fixture(engineId, 'i2v');
    const opening = reference('start_image_url', 'image', provider.start, '1');
    const providerInput = { prompt: manifest.providerInput.prompt, resolution: '720p', audio: true,
      duration: 3, start_image_url: provider.start };
    const bundle = captured(manifest, { model: engineId, endpoint: manifest.endpoint, payload: providerInput });
    const evidence = Buffer.from(JSON.stringify(bundle));
    const input = parseExternalFalImport({ ...manifest, providerInput, references: [opening], evidenceSha256: sha(evidence) });
    assert.ok(isHappyWanExternalFalImport(input));
    assert.deepEqual(input.providerInput, providerInput);
    assert.equal(verifyImportJournal(input, evidence), importDigest(JSON.parse(bundle.files.result.utf8)));

    const asset = { public_id: opening.assetId, url: 'https://media.maxvideoai.com/owner/first.png',
      mime_type: 'image/png', size_bytes: 300, width: 1278, height: 720 };
    const settings = happyWanImportSettings(input, [asset], []);
    assert.equal(settings.core.aspectRatio, 'auto');
    assert.equal(settings.refs.inputs[0].url, asset.url);
    assert.deepEqual([settings.refs.inputs[0].width, settings.refs.inputs[0].height], [1278, 720]);
  }

  const text = fixture('happywan', 't2v');
  const { aspect_ratio: _aspect, ...providerInput } = text.providerInput;
  assert.throws(() => parseExternalFalImport({ ...text, providerInput }), /NOT_CANONICAL/);
});

test('HappyWan accepts the observed separate Fal files and rejects substituted evidence', () => {
  const film = fixture('happywan', 't2v');
  const edit = fixture('happywan-prime', 'v2v');
  for (const bundle of [
    captured(film, { model: film.engineId, endpoint: film.endpoint, payload: film.providerInput }),
    captured(edit, { mode: 'edit-video', endpoint: edit.endpoint, input: edit.providerInput }),
  ]) {
    const manifest = JSON.parse(bundle.files.intent.utf8).mode === 'edit-video' ? edit : film;
    const verify = () => {
      const evidence = Buffer.from(JSON.stringify(bundle));
      return verifyImportJournal(parseExternalFalImport({ ...manifest, evidenceSha256: sha(evidence) }), evidence);
    };
    assert.equal(verify(), importDigest(JSON.parse(bundle.files.result.utf8)));
    const wrongIdentity = { ...JSON.parse(bundle.files.status.utf8), request_id: 'changed' };
    const utf8 = JSON.stringify(wrongIdentity);
    bundle.files.status = { utf8, sha256: sha(utf8) };
    assert.throws(verify, /FILES_BINDING/);
    bundle.files.status.sha256 = 'f'.repeat(64);
    assert.throws(verify, /FILE_HASH/);
  }
});

function pcmWav(seconds: number) {
  const bytes = Buffer.alloc(44 + seconds * 8000 * 2);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(16000, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(bytes.length - 44, 40);
  return bytes;
}

test('HappyWan verifies GET-only originals, typed owned copies, and separate measured media budgets', async () => {
  const video = readFileSync('tests/fixtures/studio-media/pattern-a.mp4');
  const image = await sharp({ create: { width: 32, height: 18, channels: 3, background: '#123456' } }).png().toBuffer();
  const audio = pcmWav(24);
  const bytes = { image, video, audio };
  const manifest = fixture('happywan-prime', 'ref2v');
  manifest.videoSha256 = sha(video);
  manifest.references.forEach((ref) => { ref.sha256 = sha(bytes[ref.kind]); });
  const copies = new Map<string, Buffer>([[provider.result, video]]);
  const makeAsset = (assetId: string, kind: 'image' | 'video' | 'audio', content: Buffer): ImportAsset => {
    const url = `https://media.maxvideoai.com/user-assets/${manifest.ownerUserId}/${assetId}`;
    copies.set(url, content);
    return { id: assetId, public_id: assetId, user_id: manifest.ownerUserId, kind, url, thumb_url: null,
      mime_type: { image: 'image/png', video: 'video/mp4', audio: 'audio/wav' }[kind],
      width: kind === 'video' ? 320 : null, height: kind === 'video' ? 180 : null, size_bytes: content.length,
      source_job_id: null, source_output_id: null, status: 'ready', deleted_at: null };
  };
  const output = makeAsset(manifest.videoAssetId, 'video', video);
  output.thumb_url = 'https://media.maxvideoai.com/poster.png';
  copies.set(output.thumb_url, image);
  const assets = [output, ...manifest.references.map(ref => {
    copies.set(ref.providerUrl, bytes[ref.kind]);
    return makeAsset(ref.assetId, ref.kind, bytes[ref.kind]);
  })];
  const verify = (value: typeof manifest) => {
    const bundle = captured(value, { mode: 'reference-to-video', endpoint: value.endpoint, input: value.providerInput });
    const journal = Buffer.from(JSON.stringify(bundle));
    const input = parseExternalFalImport({ ...value, evidenceSha256: sha(journal) });
    return verifyExternalFalEvidence(input, assets, { journal,
      readUrl: async ({ url, userId }) => { assert.equal(userId, value.ownerUserId); return url; },
      fetcher: async (url, init) => {
        assert.equal(init?.method, 'GET'); assert.equal(init?.redirect, 'error');
        const content = copies.get(String(url));
        return content ? new Response(new Uint8Array(content)) : new Response(null, { status: 404 });
      },
      provider: {
        status: async (endpoint, requestId) => {
          assert.equal(endpoint, value.endpoint); assert.equal(requestId, value.providerRequestId);
          return JSON.parse(bundle.files.status.utf8);
        },
        result: async (endpoint, requestId) => {
          assert.equal(endpoint, value.endpoint); assert.equal(requestId, value.providerRequestId);
          return { requestId, data: JSON.parse(bundle.files.result.utf8) };
        },
      },
    });
  };
  const verified = await verify(manifest);
  assert.equal(verified.video.mediaFacts.durationSec, 6);
  assert.deepEqual(verified.referenceProofs?.map(ref => [ref.assetId, ref.durationSec, ref.fps]), [
    [manifest.references[0].assetId, undefined, undefined], [manifest.references[1].assetId, 6, 30], [manifest.references[2].assetId, 24, undefined],
  ]);
  const repeatedAudio = { ...manifest.references[2], slotId: 'reference_audio_urls.1' };
  await assert.rejects(verify({ ...manifest, providerInput: { ...manifest.providerInput, reference_audio_urls: [provider.audio, provider.audio] },
    references: [...manifest.references, repeatedAudio] }), /AUDIO_DURATION_LIMIT/);
  copies.set(assets[2].url, audio);
  await assert.rejects(verify(manifest), /REFERENCE_HASH_MISMATCH/);
});
