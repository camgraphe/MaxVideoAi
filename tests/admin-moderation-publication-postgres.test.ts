import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import type { QueryExecutor } from '../frontend/src/lib/db';
import type { copyMarketingMediaFile } from '../frontend/server/marketing-media/storage';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('Publish on site reuses the site-copy workflow for protected originals', async (t) => {
  const pg = await startDisposablePostgres('moderation-publication');
  const folder = mkdtempSync(join(tmpdir(), 'moderation-publication-route-'));
  const requireFrontend = createRequire(resolve('frontend/package.json'));
  const query: QueryExecutor['query'] = async (sql, params) =>
    (await pg.pool.query(sql, params ? [...params] : undefined)).rows;
  async function transaction<T>(run: (executor: QueryExecutor) => Promise<T>): Promise<T> {
    const client = await pg.pool.connect();
    try {
      await client.query('BEGIN');
      const value = await run({ query: async (sql, params) => (await client.query(sql, params ? [...params] : undefined)).rows });
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const owner = 'fixture-reviewer';
  const revisions: string[] = [];
  const copied: string[] = [];
  let failCopy = false;
  const copyFile: typeof copyMarketingMediaFile = async (file, context) => {
    if (failCopy) throw new Error('Storage unavailable');
    copied.push(file.role);
    const key = `marketing-media/${context.copyId}/${file.role}`;
    return {
      sourceUrl: file.sourceUrl, url: `https://media.maxvideoai.com/${key}`, key,
      mime: file.kind === 'video' ? 'video/mp4' : 'image/jpeg', sizeBytes: 123, sha256: 'a'.repeat(64),
    };
  };
  const state = { query, transaction, copyFile, actor: owner as string | null, revisions };
  const globals = globalThis as typeof globalThis & { __moderationPublication?: typeof state };
  const previous = process.env.MARKETING_MEDIA_ENABLED;
  globals.__moderationPublication = state;
  process.env.MARKETING_MEDIA_ENABLED = '1';
  t.after(async () => {
    if (previous === undefined) delete process.env.MARKETING_MEDIA_ENABLED;
    else process.env.MARKETING_MEDIA_ENABLED = previous;
    delete globals.__moderationPublication;
    rmSync(folder, { recursive: true, force: true });
    await pg.cleanup();
  });

  await query(`CREATE TABLE app_jobs(
    job_id text PRIMARY KEY, user_id text, status text, surface text, engine_id text, engine_label text,
    prompt text, video_url text, thumb_url text, settings_snapshot jsonb, visibility text, indexable boolean,
    hidden boolean NOT NULL DEFAULT false, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE job_outputs(id text PRIMARY KEY,job_id text,kind text,status text,url text,storage_url text,
    thumb_url text,width int,height int,position int,created_at timestamptz DEFAULT now());
  CREATE TABLE media_assets(id text,user_id text,url text,deleted_at timestamptz,status text);`);
  await query(readFileSync('neon/migrations/78_marketing_media.sql', 'utf8'));

  const outfile = join(folder, 'visibility.cjs');
  await build({
    entryPoints: ['frontend/app/api/admin/videos/[videoId]/visibility/route.ts'], outfile,
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'moderation-publication-postgres', setup(builder) {
      const fixtures: Record<string, string> = {
        '@/lib/db': `const state=()=>globalThis.__moderationPublication;
          export const isDatabaseConfigured=()=>true;
          export const query=(...args)=>state().query(...args);
          export const withDbTransaction=(fn)=>state().transaction(fn);`,
        '@/server/admin': `export async function requireAdmin(){
          const actor=globalThis.__moderationPublication.actor;
          if (!actor) throw Error('Forbidden');
          return actor;
        }
        export const adminErrorToResponse=()=>new Response(null,{status:403});`,
        '@/server/marketing-media/revalidate': `export async function revalidateMarketingPublication(id){
          globalThis.__moderationPublication.revisions.push(id);
        }`,
        '@/server/storage': `export async function purgeMarketingStorageObjects(){
          throw new Error('Publish must never purge media');
        }`,
        './storage': 'export const copyMarketingMediaFile=(...args)=>globalThis.__moderationPublication.copyFile(...args);',
      };
      builder.onResolve({ filter: /.*/ }, ({ path, resolveDir }) => {
        if (path in fixtures && (path !== './storage' || resolveDir.endsWith('/frontend/server/marketing-media'))) {
          return { path, namespace: 'fixture' };
        }
        if (path === 'next/server') return { path: requireFrontend.resolve(path), external: true };
        return undefined;
      });
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: fixtures[path], loader: 'ts' }));
    } }],
  });

  const { POST } = requireFrontend(outfile) as {
    POST: (req: Request, context: { params: Promise<{ videoId: string }> }) => Promise<Response>;
  };
  const publish = { visibility: 'public', indexable: true } as const;
  const update = (id: string, payload: Record<string, unknown> = publish) => POST(
    new Request('https://example.test/api/admin/videos/' + id + '/visibility', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    }), { params: Promise.resolve({ videoId: id }) },
  );
  async function insert(id: string, options: { engine?: string; protected?: boolean; userId?: string; hidden?: boolean } = {}) {
    const engine = options.engine ?? 'happywan';
    const paths = options.protected === false ? 'renders/fixtures' : 'editorial/drafts/owned-media/by-content/fixture';
    const original = `https://media.maxvideoai.com/${paths}/${id}.mp4`;
    const settings = { schemaVersion: 1, surface: 'video', engineId: engine, inputMode: 't2v',
      prompt: 'Exact fixture prompt', core: { durationSec: 8, aspectRatio: '9:16' }, refs: {} };
    await query(`INSERT INTO app_jobs(job_id,user_id,status,surface,engine_id,engine_label,prompt,video_url,thumb_url,
      settings_snapshot,visibility,indexable,hidden) VALUES($1,$2,'completed','video',$3,$3,'Exact fixture prompt',$4,$5,$6,'private',false,$7)`,
      [id, options.userId ?? owner, engine, original, original.replace(/\.mp4$/, '.jpg'), settings, options.hidden ?? false]);
    return original;
  }
  const copiesFor = (id: string) => query<{ state: string; publication: Record<string, unknown> }>(
    'SELECT state,publication FROM marketing_media WHERE video_id=$1', [id],
  );
  const sourceFor = async (id: string) => (await query<{ visibility: string; indexable: boolean; video_url: string }>(
    'SELECT visibility,indexable,video_url FROM app_jobs WHERE job_id=$1', [id],
  ))[0];

  await t.test('the owning admin publishes the site copy using the existing button and ID', async () => {
    const original = await insert('private-happywan');
    const before = await sourceFor('private-happywan');
    const response = await update('private-happywan');
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).video, { id: 'private-happywan', visibility: 'public', indexable: true });
    const [copy] = await copiesFor('private-happywan');
    assert.equal(copy.state, 'ready');
    assert.equal(copy.publication.visibility, 'public');
    assert.equal(copy.publication.indexable, true);
    assert.equal(copy.publication.job_id, 'private-happywan');
    assert.match(String(copy.publication.video_url), /\/marketing-media\//);
    assert.equal(before.video_url, original);
    assert.deepEqual(await sourceFor('private-happywan'), before);
    assert.deepEqual(revisions, ['private-happywan']);
    const previousCopies = copied.length;
    assert.equal((await update('private-happywan')).status, 200);
    assert.equal(copied.length, previousCopies, 'repeating Publish on site reuses the existing copy');
  });

  await t.test('a copy failure is retryable for a protected file from another engine', async () => {
    await insert('private-luma', { engine: 'luma-ray-3-2' });
    failCopy = true;
    try {
      assert.equal((await update('private-luma')).status, 502);
      assert.deepEqual(await copiesFor('private-luma'), [{ state: 'failed', publication: {} }]);
      assert.equal((await sourceFor('private-luma')).visibility, 'private');
    } finally {
      failCopy = false;
    }
    assert.equal((await update('private-luma')).status, 200);
    assert.equal((await copiesFor('private-luma'))[0].publication.visibility, 'public');
  });

  await t.test('existing direct publication still works for the legacy CDN', async () => {
    const original = await insert('legacy-kling', { engine: 'kling-v4', protected: false });
    assert.equal((await update('legacy-kling')).status, 200);
    assert.deepEqual(await sourceFor('legacy-kling'), { visibility: 'public', indexable: true, video_url: original });
    assert.deepEqual(await copiesFor('legacy-kling'), []);
  });

  await t.test('another owner, hidden sources and index-only changes never prepare a copy', async () => {
    await insert('foreign-happywan', { userId: 'other-owner' });
    await insert('hidden-happywan', { hidden: true });
    await insert('index-only-happywan');
    for (const [id, payload] of [
      ['foreign-happywan', { ...publish, permissionConfirmed: true }],
      ['hidden-happywan', publish],
      ['index-only-happywan', { indexable: true }],
    ] as const) {
      assert.equal((await update(id, payload)).status, 409);
      assert.deepEqual(await copiesFor(id), []);
      assert.equal((await sourceFor(id)).visibility, 'private');
    }
    await insert('anonymous-happywan');
    state.actor = null;
    assert.equal((await update('anonymous-happywan')).status, 403);
    assert.deepEqual(await copiesFor('anonymous-happywan'), []);
  });
});
