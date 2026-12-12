import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import type { JobOutputRecord } from '../frontend/server/media-library-records';

const origin = 'https://owned-job-fixture.s3.us-east-1.amazonaws.com';
process.env.S3_BUCKET = 'owned-job-fixture';
process.env.S3_REGION = 'us-east-1';
process.env.S3_ACCESS_KEY_ID = 'fixture-access-key';
process.env.S3_SECRET_ACCESS_KEY = 'fixture-secret';
process.env.S3_PUBLIC_BASE_URL = origin;

const accessModule = () => import('../frontend/server/media-library/job-video-read-access');
const owner = 'video-owner';
const jobId = 'owned-job';
const ownerPath = createHash('sha256').update(owner).digest('hex').slice(0, 32);
const base = `${origin}/editorial/drafts/owned-media/by-content/${ownerPath}`;
const original = `${base}/master.mp4`;
const poster = `${base}/poster.webp`;
const loop = `${base}/preview.mp4`;
const playback = `${base}/playback.mp4`;
const lastFrame = `${base}/last-frame.webp`;

const output: JobOutputRecord = {
  id: `${jobId}:video:0`, jobId, userId: owner, kind: 'video', url: original, storageUrl: original,
  thumbUrl: poster, previewUrl: loop, mimeType: 'video/mp4', width: 1280, height: 720,
  durationSec: 8, position: 0, status: 'ready', metadata: { playbackVideoUrl: playback },
};
const frame: JobOutputRecord = {
  ...output, id: `${jobId}:image:0`, kind: 'image', url: lastFrame, storageUrl: lastFrame, thumbUrl: null,
  previewUrl: null, durationSec: null, mimeType: 'image/webp', metadata: { role: 'last_frame' },
};

function assertGrant(grant: string | undefined, canonical: string) {
  const url = new URL(grant ?? '');
  assert.equal(`${url.origin}${url.pathname}`, canonical);
  assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
  assert.ok(url.searchParams.get('X-Amz-Signature'));
}

test('private video roles receive exact owner grants without replacing canonical identity', async () => {
  const { projectOwnedJobVideoReadAccess } = await accessModule();
  const job = { jobId, videoUrl: original, lastFrameUrl: lastFrame };
  const access = await projectOwnedJobVideoReadAccess(owner, job, [output, frame]);
  assert.deepEqual(access.readAccessRef, { type: 'job-output', jobId, outputId: output.id, kind: 'video' });
  assert.equal(access.readAccessOwnerId, owner);
  assert.match(access.readAccessRevision ?? '', /^ra_[a-f0-9]{64}$/);
  assertGrant(access.accessUrl, original);
  assertGrant(access.thumbnailAccessUrl, poster);
  assertGrant(access.previewAccessUrl, loop);
  assertGrant(access.playbackAccessUrl, playback);
  assert.deepEqual(access.lastFrameReadAccess?.readAccessRef, { type: 'job-output', jobId, outputId: frame.id, kind: 'image' });
  assertGrant(access.lastFrameReadAccess?.accessUrl, lastFrame);
  assert.deepEqual(job, { jobId, videoUrl: original, lastFrameUrl: lastFrame });
});

test('missing, deleted, foreign and wrong-job rows cannot acquire private grants', async () => {
  const { projectOwnedJobVideoReadAccess } = await accessModule();
  const job = { jobId, videoUrl: original, lastFrameUrl: lastFrame };
  assert.deepEqual(await projectOwnedJobVideoReadAccess('another-user', job, [output, frame]), {});
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, job, undefined), {});
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, job, [{ ...output, status: 'deleted' }, frame]), {});
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, job, [{ ...output, userId: 'another-user' }, frame]), {});
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, job, [{ ...output, jobId: 'another-job' }, frame]), {});
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, { ...job, videoUrl: `${origin}/public/video.mp4` }, [output, frame]), {});
});

test('files created through the same bucket’s global Preview endpoint retain owner read grants', async () => {
  const { projectOwnedJobVideoReadAccess } = await accessModule();
  const previewOrigin = 'https://owned-job-fixture.s3.amazonaws.com';
  const previewUrl = (url: string) => url.replace(origin, previewOrigin);
  const previewOutput = {
    ...output, url: previewUrl(original), storageUrl: previewUrl(original),
    thumbUrl: previewUrl(poster), previewUrl: previewUrl(loop), metadata: {},
  };
  const job = { jobId, videoUrl: previewOutput.url };
  const access = await projectOwnedJobVideoReadAccess(owner, job, [previewOutput]);
  assertGrant(access.accessUrl, original);
  assertGrant(access.thumbnailAccessUrl, poster);
  assertGrant(access.previewAccessUrl, loop);
  assert.deepEqual(await projectOwnedJobVideoReadAccess('another-user', job, [previewOutput]), {});

  const foreignUrl = previewOutput.url.replace(previewOrigin, 'https://another-bucket.s3.amazonaws.com');
  assert.deepEqual(await projectOwnedJobVideoReadAccess(owner, { ...job, videoUrl: foreignUrl }, [
    { ...previewOutput, url: foreignUrl, storageUrl: foreignUrl },
  ]), {});
});

test('a protected canonical path never qualifies for a public video share or download', async () => {
  const { createOrGetVideoShareLink, getSharedVideo, publicExampleDownloadSource } = await import('../frontend/server/video-shares');
  const lookup = (async (statement: string) => {
    assert.doesNotMatch(statement, /INSERT/);
    if (statement.includes('FROM video_share_links')) {
      return [{ token: 'A'.repeat(32), user_id: owner, source_type: 'job_output', source_id: output.id }];
    }
    return [{ id: output.id, url: original, thumb_url: poster }];
  }) as Parameters<typeof getSharedVideo>[1];
  assert.equal(await createOrGetVideoShareLink({ userId: owner, url: original, sourceOutputId: output.id }, lookup), null);
  assert.equal(await getSharedVideo('A'.repeat(32), lookup), null);
  assert.equal(publicExampleDownloadSource(original.replace(origin, 'https://media.maxvideoai.com')), null);
  assert.ok(publicExampleDownloadSource('https://media.maxvideoai.com/public/video.mp4'));
});
