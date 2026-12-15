import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModerationTableView } from '../frontend/components/admin/moderation/ModerationTableView';
import { ModerationWallView } from '../frontend/components/admin/moderation/ModerationWallView';
import type { ModerationVideo } from '../frontend/components/admin/moderation/moderation-types';

Object.assign(globalThis, { React });

const requireFrontend = createRequire(resolve('frontend/package.json'));
const publicHost = 'https://media.maxvideoai.com';
const signedHost = 'https://moderation-fixture.s3.us-east-1.amazonaws.com';
const owner = 'job-owner-not-admin';
const ownerHash = createHash('sha256').update(owner).digest('hex').slice(0, 32);
const privateBase = `${publicHost}/editorial/drafts/owned-media/by-content/${ownerHash}`;
const original = `${privateBase}/original.mp4`;
const poster = `${privateBase}/poster.jpg`;
const recapturedPoster = `${privateBase}/recaptured.jpg`;
const legacyOriginal = `${publicHost}/renders/${owner}/legacy.mp4`;
const legacyPoster = `${publicHost}/renders/${owner}/legacy.jpg`;

function assertGrant(value: unknown, canonicalUrl: string) {
  assert.equal(typeof value, 'string');
  const url = new URL(value as string);
  assert.equal(url.origin, signedHost);
  assert.equal(url.pathname, new URL(canonicalUrl).pathname);
  assert.ok(url.searchParams.get('X-Amz-Signature'));
  assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
}

test('Modération uses the existing owned S3 read path for stored private media', async (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'admin-moderation-access-'));
  const env = {
    S3_BUCKET: 'moderation-fixture', S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'fixture-key', S3_SECRET_ACCESS_KEY: 'fixture-secret',
    S3_PUBLIC_BASE_URL: publicHost, MARKETING_MEDIA_ENABLED: '0',
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);

  const job = {
    job_id: 'happywan-job', user_id: owner, engine_id: 'happywan', engine_label: 'HappyWan', duration_sec: 8,
    status: 'completed', prompt: 'fixture', thumb_url: poster, video_url: original,
    preview_video_url: `${privateBase}/preview.mp4`, surface: 'video', aspect_ratio: '9:16',
    visibility: 'private', indexable: false, featured: false, message: null,
    created_at: '2026-12-08T17:07:23Z', updated_at: '2026-12-08T17:12:37Z',
  };
  const fixture = {
    authorized: true, queryCount: 0,
    rows: [
      job,
      { ...job, job_id: 'legacy-job', engine_id: 'kling-v4', engine_label: 'Kling 4.0', thumb_url: legacyPoster, video_url: legacyOriginal },
      { ...job, job_id: 'foreign-job', user_id: 'wrong-owner' },
    ],
    newThumb: recapturedPoster, writes: [] as unknown[],
  };
  const globals = globalThis as typeof globalThis & { __moderationMedia?: typeof fixture };
  globals.__moderationMedia = fixture;
  t.after(() => {
    delete globals.__moderationMedia;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(temp, { recursive: true, force: true });
  });

  // Exercise the HTTP handlers and real storage signer with offline credentials.
  // Substitute only the external session, database, and thumbnail generation/side-effect boundaries.
  const outfile = join(temp, 'routes.cjs');
  await build({
    stdin: { loader: 'ts', resolveDir: process.cwd(), contents: `
      export { GET as pending } from './frontend/app/api/admin/videos/pending/route';
      export { POST as capture } from './frontend/app/api/admin/videos/[videoId]/thumbnail/route';
    ` },
    outfile, bundle: true, platform: 'node', format: 'cjs', packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'moderation-read-test-fixtures', setup(builder) {
      const mocks: Record<string, string> = {
        '@/server/admin': `export async function requireAdmin() {
          if (!globalThis.__moderationMedia.authorized) throw Error('denied');
          return 'admin-not-job-owner';
        }
        export async function isUserAdmin() { return false; }
        export function adminErrorToResponse() { return new Response(null, {status:403}); }`,
        './mcp-output-assets': 'export function promoteCompletedMcpJobOutputs(){throw Error("unexpected promotion")}',
        '@/lib/db': `export const isDatabaseConfigured=()=>true;
          export function isTransactionQueryExecutor(){return false}
          export function withDbTransaction(){throw Error("unexpected write")}
          export async function query(sql, params) {
            const f=globalThis.__moderationMedia; f.queryCount++;
            if (sql.includes('ORDER BY created_at DESC')) {
              if (!sql.includes('audio_url') || !sql.includes('render_ids')) throw Error('missing media projection');
              if (params[0] === 'audio') return [{...f.rows[0],job_id:'audio-job',video_url:null,thumb_url:null,
                audio_url:f.rows[0].video_url.replace('original.mp4','music.wav')}];
              if (params[0] === 'image') return [{...f.rows[0],job_id:'image-job',video_url:null,thumb_url:null,render_ids:[
                {url:f.rows[0].video_url.replace('original.mp4','a.png'),thumb_url:f.rows[0].thumb_url,width:1280,height:720},
                {url:f.rows[0].video_url.replace('original.mp4','b.png')},
                {url:f.rows[0].video_url.replace(/by-content[/][a-f0-9]+/, 'by-content/wrong-owner')}
              ]}];
              return f.rows;
            }
            if (sql.includes('FROM job_outputs')) return [];
            if (sql.includes('FROM playlist_items')) return [];
            if (sql.includes('WHERE job_id = $1') && !sql.includes('UPDATE')) return f.rows.filter(row=>row.job_id===params[0]);
            f.writes.push(params); return [];
          }`,
        '@/server/admin-moderation-seo': 'export async function moderationSeoMembership(){return new Map()}',
        '@/server/admin-moderation-creator-results': 'export async function readModerationCreatorResults(){return new Map()}',
        '@/lib/schema': 'export async function ensureBillingSchema(){} export async function ensureMediaLibrarySchema(){throw Error("unexpected DDL")}',
        '@/server/marketing-media/thumbnail': 'export async function refreshMarketingThumbnail(){return null}',
        '@/server/marketing-media/revalidate': 'export async function revalidateMarketingPublication(){}',
        '@/server/thumbnails': 'export async function ensureJobThumbnail(){return globalThis.__moderationMedia.newThumb}',
        '@/server/admin-audit': 'export async function logAdminAction(args){globalThis.__moderationMedia.writes.push(args)}',
        '@/server/media-library': 'export async function upsertLegacyJobOutputs(row){globalThis.__moderationMedia.writes.push(row)}',
      };
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'fixture' }
        : /^(next\/server|@aws-sdk\/client-s3|@aws-sdk\/s3-request-presigner)$/.test(path) ? { path: requireFrontend.resolve(path), external: true } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: mocks[path], loader: 'ts' }));
    } }],
  });

  const routes = requireFrontend(outfile) as {
    pending(req: Request): Promise<Response>;
    capture(req: Request, context: { params: Promise<{ videoId: string }> }): Promise<Response>;
  };
  const pending = () => routes.pending(new Request('https://example.test/api/admin/videos/pending'));
  const capture = () => routes.capture(new Request('https://example.test/api/admin/videos/happywan-job/thumbnail', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seekSec: 2 }),
  }), { params: Promise.resolve({ videoId: job.job_id }) });

  await t.test('the existing queue gives an admin the exact private original and thumbnail', async () => {
    const response = await pending();
    assert.equal(response.status, 200);
    const { videos } = await response.json();
    assertGrant(videos[0].videoUrl, original);
    assertGrant(videos[0].thumbUrl, poster);
    assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/);
    assert.equal(videos[0].isPublishedOnSite, false);
    assert.deepEqual(fixture.writes, []);
  });

  await t.test('audio originals and every image variant use the owner grant without exposing a foreign output', async () => {
    const load = (surface: string) => routes.pending(new Request(`https://example.test/api/admin/videos/pending?surface=${surface}`));
    const audio = (await (await load('audio')).json()).videos[0];
    assert.equal(audio.media[0].kind, 'audio');
    assertGrant(audio.audioUrl, `${privateBase}/music.wav`);
    assertGrant(audio.media[0].url, `${privateBase}/music.wav`);
    const image = (await (await load('image')).json()).videos[0];
    assert.equal(image.media.length, 2);
    assert.equal(image.media[0].width, 1280);
    assertGrant(image.media[0].url, `${privateBase}/a.png`);
    assertGrant(image.media[0].thumbUrl, poster);
    assertGrant(image.media[1].url, `${privateBase}/b.png`);
    assert.doesNotMatch(JSON.stringify(image), /wrong-owner/);
    assert.deepEqual(fixture.writes, []);
  });

  await t.test('wall, table and frame picker deliver the grants directly to the browser', async () => {
    const { videos } = await (await pending()).json() as { videos: ModerationVideo[] };
    const [video] = videos;
    const common = {
      bucket: 'all' as const, displayItems: [video], isLoadingMore: false, nextCursor: null,
      loadBucket: () => {}, renderModerationActions: () => null, renderPlaylistControls: () => null, surface: 'video' as const,
    };
    const wall = renderToStaticMarkup(React.createElement(ModerationWallView, {
      ...common, selectedVideo: video, onSelectVideo: () => {}, onThumbnailUpdated: () => {}, playlistAssignments: {},
    }));
    const table = renderToStaticMarkup(React.createElement(ModerationTableView, { ...common, isPending: false }));
    const wallDom = new JSDOM(wall);
    const tableDom = new JSDOM(table);
    try {
      const wallDocument = wallDom.window.document;
      const players = Array.from(wallDocument.querySelectorAll('video'));
      assert.equal(players.length, 2, 'selected item and frame picker use the same original');
      for (const player of players) {
        assert.equal(player.getAttribute('src'), video.videoUrl);
        assert.equal(player.getAttribute('poster'), video.thumbUrl);
      }
      assert.equal(wallDocument.querySelector('a[target="_blank"]')?.getAttribute('href'), video.videoUrl);
      assert.equal(tableDom.window.document.querySelector('video')?.getAttribute('src'), video.videoUrl);
      assert.equal(tableDom.window.document.querySelector('video')?.getAttribute('poster'), video.thumbUrl);
      const posters = Array.from(wallDocument.querySelectorAll('img')).map((image) => image.getAttribute('src'));
      assert.ok(posters.includes(video.thumbUrl ?? null));
      assert.ok(posters.every((src) => !src?.startsWith('/_next/image')));
    } finally {
      wallDom.window.close();
      tableDom.window.close();
    }
  });

  await t.test('legacy public files still use the CDN, and a mismatched job owner gets no private URLs', async () => {
    const { videos } = await (await pending()).json();
    assert.equal(videos[1].videoUrl, legacyOriginal);
    assert.equal(videos[1].thumbUrl, legacyPoster);
    assert.equal(videos[2].videoUrl, undefined);
    assert.equal(videos[2].thumbUrl, undefined);
  });

  await t.test('recapturing a frame returns a readable thumbnail while writes use its canonical URL', async () => {
    const response = await capture();
    assert.equal(response.status, 200);
    assertGrant((await response.json()).thumbUrl, recapturedPoster);
    assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/);
    const writes = JSON.stringify(fixture.writes);
    assert.ok(writes.includes(recapturedPoster));
    assert.doesNotMatch(writes, /X-Amz-/i);
  });

  await t.test('denied requests cannot read or update private media', async () => {
    fixture.authorized = false;
    const queries = fixture.queryCount;
    const writes = fixture.writes.length;
    assert.equal((await pending()).status, 403);
    assert.equal((await capture()).status, 403);
    assert.equal(fixture.queryCount, queries);
    assert.equal(fixture.writes.length, writes);
  });
});
