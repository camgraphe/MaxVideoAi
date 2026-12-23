import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';

const requireFrontend = createRequire(resolve('frontend/package.json'));
const { S3Client, GetObjectCommand, PutObjectCommand } = requireFrontend('@aws-sdk/client-s3') as typeof import('@aws-sdk/client-s3');
const sharp = requireFrontend('sharp') as typeof import('sharp');
const base = 'https://library-thumb-fixture.s3.us-east-1.amazonaws.com';
Object.assign(process.env, {
  S3_BUCKET: 'library-thumb-fixture', S3_REGION: 'us-east-1', S3_PUBLIC_BASE_URL: base,
  S3_ACCESS_KEY_ID: 'fixture-access', S3_SECRET_ACCESS_KEY: 'fixture-secret', S3_UPLOAD_ACL: 'public-read',
});

test('owned image preparation reads only the stored source and makes a small, protected, signable thumbnail', async t => {
  const { prepareOwnedImageThumbnail } = await import('../frontend/server/media-library/owned-image-thumbnail');
  const { createLibraryMediaReadAccess } = await import('../frontend/server/media-library/read-access');
  const original = base + '/angle/alice/view.png';
  const bytes = await sharp({ create: { width: 800, height: 400, channels: 3, background: '#126' } }).png().toBuffer();
  const puts: Array<InstanceType<typeof PutObjectCommand>['input']> = [];
  let reads = 0;
  t.mock.method(S3Client.prototype, 'send', async command => {
    if (command instanceof GetObjectCommand) {
      reads++;
      assert.equal(command.input.Key, 'angle/alice/view.png');
      assert.equal(command.input.Range, 'bytes=0-33554432');
      return { Body: bytes };
    }
    assert.ok(command instanceof PutObjectCommand);
    puts.push(command.input);
    return {};
  });
  for (const url of [original.replace('alice', 'bob'), original + '?token=ephemeral', 'https://external.invalid/a.png']) {
    assert.equal(await prepareOwnedImageThumbnail('alice', url), null);
  }
  assert.equal(reads, 0);
  const thumbUrl = await prepareOwnedImageThumbnail('alice', original);
  assert.ok(thumbUrl);
  assert.equal(reads, 1);
  assert.equal(puts.length, 1);
  const put = puts[0];
  const owner = createHash('sha256').update('alice').digest('hex').slice(0, 32);
  assert.ok(put.Key?.startsWith('editorial/drafts/owned-media/by-content/' + owner + '/'));
  assert.equal(put.ACL, undefined);
  assert.equal(put.CacheControl, 'private, no-store');
  assert.ok(Buffer.isBuffer(put.Body));
  const { width, height, format } = await sharp(put.Body).metadata();
  assert.deepEqual({ width, height, format }, { width: 640, height: 320, format: 'webp' });
  const asset = { id: 'a', publicId: null, kind: 'image' as const, source: 'angle' as const, url: original, thumbUrl, metadata: {} };
  const access = await createLibraryMediaReadAccess('alice', asset);
  assert.ok(new URL(access.thumbnailAccessUrl!).searchParams.has('X-Amz-Signature'));
  assert.deepEqual(await createLibraryMediaReadAccess('bob', asset), {});
  assert.equal((await createLibraryMediaReadAccess('alice', { ...asset, thumbUrl: thumbUrl.replace(owner, 'b'.repeat(32)) })).thumbnailAccessUrl, undefined);
});

test('older provider outputs can use a protected poster and preview without signing the external original', async () => {
  const { createLibraryMediaReadAccess } = await import('../frontend/server/media-library/read-access');
  const owner = createHash('sha256').update('alice').digest('hex').slice(0, 32);
  const asset = {
    id: 'output', publicId: null, kind: 'video' as const, source: 'saved_job_output' as const,
    url: 'https://media.fal.media/files/source.mp4',
    thumbUrl: base + '/editorial/drafts/owned-media/by-content/' + owner + '/thumbnail.webp',
    previewUrl: base + '/renders/previews/alice/clip.mp4', metadata: {},
  };
  const reference = { type: 'job-output', outputId: 'output', jobId: 'job', kind: 'video' } as const;
  const access = await createLibraryMediaReadAccess('alice', asset, reference);
  assert.equal(access.accessUrl, asset.url);
  assert.equal(access.readAccessOwnerId, 'alice');
  assert.ok(new URL(access.thumbnailAccessUrl!).searchParams.has('X-Amz-Signature'));
  assert.ok(new URL(access.previewAccessUrl!).searchParams.has('X-Amz-Signature'));
  assert.deepEqual(await createLibraryMediaReadAccess('bob', asset, reference), {});
  assert.deepEqual(await createLibraryMediaReadAccess('alice', asset), {});
  for (const url of [base + '/renders/bob/clip.mp4', 'https://outside.invalid/source.mp4', 'https://fal.media.invalid/clip.mp4']) {
    assert.deepEqual(await createLibraryMediaReadAccess('alice', { ...asset, url }, reference), {});
  }
});
