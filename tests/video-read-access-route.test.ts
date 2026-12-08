import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const requireFrontend = createRequire(resolve('frontend/package.json'));

test('video GET preserves public sharing and limits private videos to their owner', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'video-read-access-'));
  const fixture = {
    configured: true, userId: null as string | null, authCalls: 0, bootstrapCalls: 0,
    video: null as Record<string, unknown> | null,
    personalVideo: null as Record<string, unknown> | null, isAdmin: false,
    seoVideo: null as Record<string, unknown> | null, seoReads: 0, outputReads: 0,
    reviewSource: null as Record<string, unknown> | null, reviewReads: 0,
    selections: [] as Array<{ modelSlug: string; jobId: string; referenceImages: string[] }>,
  };
  const globals = globalThis as typeof globalThis & { __videoReadFixture?: typeof fixture };
  globals.__videoReadFixture = fixture;
  t.after(() => { delete globals.__videoReadFixture; rmSync(folder, { recursive: true, force: true }); });
  const output = join(folder, 'route.cjs');
  await build({
    entryPoints: ['frontend/app/api/videos/[videoId]/route.ts'], outfile: output,
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'video-read-fixtures', setup(builder) {
      const mocks: Record<string, string> = {
        '@/lib/db': 'export function isDatabaseConfigured(){return globalThis.__videoReadFixture.configured;}',
        '@/lib/schema': 'export async function ensureBillingSchema(){globalThis.__videoReadFixture.bootstrapCalls++; throw new Error("Schema writes are forbidden on this read-only connection");}',
        '@/server/media-library/job-outputs': 'export function applyOutputsToJobPayload(job){return job;} export async function listJobOutputsByJobIds(_ids,opts){globalThis.__videoReadFixture.outputReads++; if(opts.userId!==globalThis.__videoReadFixture.userId||opts.ensureSchema!==false) throw new Error("unscoped read"); return new Map();}',
        '@/server/media-library/job-video-read-access': 'export async function projectOwnedJobVideoReadAccess(userId,job){return {readAccessOwnerId:userId,accessUrl:job.videoUrl+"?grant=fixture"};}',
        '@/server/videos': 'export async function getVideoById(){return globalThis.__videoReadFixture.video;} export async function getPersonalVideoById(){return globalThis.__videoReadFixture.personalVideo;} export async function getSeoVideoById(){globalThis.__videoReadFixture.seoReads++;return globalThis.__videoReadFixture.seoVideo;} export async function updateVideoIndexableForUser(){throw new Error("No writes in GET tests");}',
        '@/server/admin': 'export async function isUserAdmin(){return globalThis.__videoReadFixture.isAdmin;}',
        '@/server/happywan-gallery-review-watch': 'export async function readHappyWanReviewWorkspaceSource(){globalThis.__videoReadFixture.reviewReads++; return globalThis.__videoReadFixture.reviewSource;}',
        '@/config/model-keyframe-demos.json': 'export default {get demos(){return globalThis.__videoReadFixture.selections;}};',
        '@/lib/supabase-ssr': 'export async function getRouteAuthContext(){globalThis.__videoReadFixture.authCalls++; return {userId:globalThis.__videoReadFixture.userId};}',
      };
      builder.onResolve({ filter: /.*/ }, (args) => args.path in mocks
        ? { path: args.path, namespace: 'fixture' }
        : args.path === 'next/server' ? { path: requireFrontend.resolve(args.path), external: true } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({ contents: mocks[args.path], loader: 'ts' }));
    } }],
  });
  const { GET } = requireFrontend(output) as { GET(req: Request, props: { params: Promise<{ videoId: string }> }): Promise<Response> };
  const request = () => GET(new Request('http://localhost/api/videos/example'), { params: Promise.resolve({ videoId: 'example' }) });
  const video = { id: 'example', userId: 'owner', visibility: 'public', indexable: true, prompt: 'Example prompt', videoUrl: 'https://example.test/video.mp4' };

  await t.test('protected review source requires sign-in and explicit text recreation flags', async () => {
    const id = 'hwr_' + '1'.repeat(32);
    const read = (query: string) => GET(new Request(`https://preview.example/api/videos/${id}${query}`), { params: Promise.resolve({ videoId: id }) });
    fixture.reviewSource = { id, prompt: 'Recorded prompt', engineId: 'happywan', generationMode: 't2v',
      videoUrl: `/api/preview-media/happywan/gallery/${id}/original` };
    fixture.userId = 'viewer';
    for (const query of ['', '?remix=1&mode=ref2v', '?remix=1&mode=t2v&mode=v2v']) {
      assert.equal((await read(query)).status, 404);
    }
    fixture.userId = null;
    assert.equal((await read('?remix=1&mode=t2v')).status, 404);
    assert.equal(fixture.reviewReads, 0);
    fixture.userId = 'viewer';
    const success = await read('?remix=1&mode=t2v');
    assert.equal(success.status, 200);
    assert.deepEqual(await success.json(), { ok: true, video: fixture.reviewSource });
    assert.equal(success.headers.get('cache-control'), 'private, no-store');
    assert.equal(success.headers.get('x-robots-tag'), 'noindex, nofollow');
    fixture.reviewSource = null;
    assert.equal((await read('?remix=1&mode=t2v')).status, 404);
    assert.equal(fixture.reviewReads, 2);
    fixture.userId = null;
  });

  await t.test('public videos stay readable anonymously even when excluded from search', async () => {
    for (const indexable of [true, false]) {
      fixture.video = { ...video, indexable }; fixture.authCalls = 0; fixture.userId = null;
      const response = await request();
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true, video: fixture.video });
      assert.equal(fixture.authCalls, 0);
      assert.equal(fixture.bootstrapCalls, 0, 'sharing an existing video must work with read-only storage');
      assert.equal(fixture.seoReads, 0, 'ordinary shared videos do not fetch teaching recipes');
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
    }
  });
  await t.test('an explicitly selected Max example exposes only its approved public keyframe recipe', async () => {
    const images = ['https://media.maxvideoai.com/references/start.png', 'https://media.maxvideoai.com/references/end.png'];
    fixture.selections = [{ modelSlug: 'flux-3-max', jobId: 'example', referenceImages: images }];
    fixture.video = { ...video, engineId: 'flux-3-max', durationSec: 20 };
    fixture.seoVideo = { ...fixture.video, thumbUrl: 'https://media.maxvideoai.com/render.jpg',
      settingsSnapshot: { engineId: 'flux-3-max', inputMode: 'ref2v', prompt: video.prompt,
        core: { durationSec: 20, resolution: '720p', aspectRatio: 'auto', audio: true },
        advanced: { seed: 9, extraInputValues: { keyframe_indexes: '0,480', reasoning_level: 'high' } },
        refs: { referenceImages: images }, meta: { privateNote: 'secret' } } };
    const response = await request();
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload.video.keyframeRecipe.keyframes, [{ imageUrl: images[0], frameIndex: 0 }, { imageUrl: images[1], frameIndex: 480 }]);
    assert.equal('settingsSnapshot' in payload.video, false);
    assert.doesNotMatch(JSON.stringify(payload), /privateNote|secret/);
    fixture.seoVideo = null;
    assert.deepEqual((await (await request()).json()).video, fixture.video, 'removal from the public eligible reader removes the recipe');
    fixture.selections = [];
  });
  await t.test('private videos are indistinguishable from missing ones for guests and other accounts', async () => {
    for (const userId of [null, 'other-user']) {
      fixture.video = { ...video, visibility: 'private' }; fixture.userId = userId;
      const denied = await request();
      fixture.video = null;
      const missing = await request();
      assert.equal(denied.status, 404);
      assert.equal(missing.status, 404);
      assert.deepEqual(await denied.json(), await missing.json());
      assert.equal(denied.headers.get('cache-control'), 'private, no-store');
    }
  });
  await t.test('the owner can still reuse a private video without exposing extra settings', async () => {
    fixture.video = { ...video, visibility: 'private' }; fixture.userId = 'owner';
    const response = await request();
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.deepEqual(payload.video, fixture.video);
    assert.equal('settingsSnapshot' in payload.video, false);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  });
  await t.test('canonical owned bytes remain private even when indexed and work in the owner’s reuse link', async () => {
    const videoUrl = 'https://media.maxvideoai.com/editorial/drafts/owned-media/by-content/0123456789abcdef0123456789abcdef/master.mp4';
    fixture.video = { ...video, videoUrl };
    for (const userId of [null, 'other-user']) {
      fixture.userId = userId;
      assert.equal((await request()).status, 404);
    }
    assert.equal(fixture.outputReads, 0);
    fixture.userId = 'owner';
    const response = await request();
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).video, {
      ...fixture.video, mediaReadAccess: { readAccessOwnerId: 'owner', accessUrl: `${videoUrl}?grant=fixture` },
    });
    assert.equal(fixture.outputReads, 1);
  });
  await t.test('retired and private marketing copies preserve only their personal owner’s access', async () => {
    for (const projected of [null, { ...video, visibility: 'private', userId: null, recreationSnapshot: { schemaVersion: 1 } }]) {
      fixture.video = projected;
      fixture.personalVideo = video; // A once-public original must not resurrect the retired public link.
      for (const userId of [null, 'other-user', 'owner']) {
        fixture.userId = userId;
        const response = await request();
        assert.equal(response.status, userId === 'owner' ? 200 : 404);
        if (userId === 'owner') assert.deepEqual((await response.json()).video, video);
      }
    }
    fixture.personalVideo = null;
    fixture.isAdmin = true;
    fixture.userId = 'admin';
    assert.equal((await request()).status, 200, 'admins can preview an unpublished independent copy');
    fixture.isAdmin = false;
  });
  await t.test('a private video with no owner fails closed and unavailable data stays a 503', async () => {
    fixture.video = { ...video, visibility: 'private', userId: null }; fixture.userId = null;
    assert.equal((await request()).status, 404);
    fixture.configured = false;
    assert.equal((await request()).status, 503);
  });
});
