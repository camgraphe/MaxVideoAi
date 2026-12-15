import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('placement from moderation follows the app and legacy readers, even on retries', async t => {
  const database = await startDisposablePostgres('adminstarters');
  process.env.DATABASE_URL = database.databaseUrl;
  process.env.EXAMPLES_PLAYLIST_SLUG = 'examples';
  process.env.STARTER_PLAYLIST_SLUG = 'starter';
  process.env.MARKETING_MEDIA_ENABLED = '0';
  const { getDb } = await import('../frontend/src/lib/db');
  try {
    const { insertLegacyPlacement } = await import('../frontend/server/playlists/legacy-placement');
    const { getPlaylistItems } = await import('../frontend/server/playlists/queries');
    const { listPlacementTargets } = await import('../frontend/server/playlists/destinations');
    const { reorderPlaylistItems } = await import('../frontend/server/playlists/mutations');
    const { listStarterMedia } = await import('../frontend/server/starter-media');
    const { sortItemsForDisplay, serializePlaylistOrder } = await import('../frontend/components/admin/playlists/playlist-helpers');
    const { CurationError } = await import('../frontend/server/playlists/curation-store');
    const { pool } = database;
    await pool.query(`
      CREATE TABLE playlists(id text PRIMARY KEY, slug text, name text, is_public boolean default true);
      CREATE TABLE playlist_items(playlist_id text, video_id text, order_index int NOT NULL CHECK (order_index >= 0),
        pinned bool, created_at timestamptz DEFAULT now(), PRIMARY KEY(playlist_id,video_id));
      CREATE TABLE media_assets(user_id text,url text,status text,deleted_at timestamptz);
      CREATE TABLE job_outputs(job_id text, user_id text default 'test', kind text, status text, url text, storage_url text, thumb_url text, created_at timestamptz);
      CREATE TABLE app_jobs(job_id text PRIMARY KEY, user_id text default 'test', status text default 'completed', engine_label text, surface text, hidden boolean default false,
        visibility text default 'public', indexable boolean default true, audio_url text, thumb_url text,
        video_url text, prompt text, aspect_ratio text, duration_sec int);
      INSERT INTO playlists(id,slug,name) VALUES ('a','starter-audio','Audio'), ('i','starter-image','Images'),
        ('v','custom','Films'), ('old','welcome','Stale'), ('e','examples','Main');
      INSERT INTO app_jobs(job_id, surface, audio_url)
        SELECT 'audio-' || n, 'audio', '/assets/app-starters/' || n || '.mp3' FROM generate_series(1,15) n;
      INSERT INTO app_jobs(job_id, surface, thumb_url) VALUES ('image', 'image', '/assets/app-starters/one.webp');
      INSERT INTO app_jobs(job_id, surface, video_url)
        SELECT 'film-' || n, 'video', '/local_' || n || '.mp4' FROM generate_series(1,3) n;
      INSERT INTO playlist_items(playlist_id, video_id, order_index, pinned) VALUES
        ('a','audio-2',0,true), ('v','film-2',0,true);
    `);
    const display = async (id: string) => sortItemsForDisplay(await getPlaylistItems(id));
    const displayIds = async (id: string) => (await display(id)).map(row => row.videoId);
    const audioIds = async () => (await listStarterMedia('audio')).map(row => row.id);
    const rejected = (dest: string, media: string) =>
      assert.rejects(insertLegacyPlacement(dest, media, 'first'), (e: unknown) => e instanceof CurationError && e.status === 409);

    await t.test('voice and music use ascending public order and preserve pins on reorder', async () => {
      const results = await Promise.all([
        insertLegacyPlacement('a', 'audio-1', 'first'),
        insertLegacyPlacement('a', 'audio-3', 'last'),
        insertLegacyPlacement('a', 'audio-1', 'first'),
      ]);
      assert.equal(results.filter(row => row.added).length, 2);
      assert.deepEqual(await displayIds('a'), ['audio-1', 'audio-2', 'audio-3']);
      assert.deepEqual(await audioIds(), await displayIds('a'));
      const original = await display('a');
      assert.equal(original[1].pinned, true);
      assert.equal(original[0].starter?.src, '/assets/app-starters/1.mp3');
      await reorderPlaylistItems('a', serializePlaylistOrder(original.reverse()));
      assert.deepEqual(await audioIds(), ['audio-3', 'audio-2', 'audio-1']);
      assert.deepEqual(await audioIds(), await displayIds('a'));
      assert.equal((await display('a'))[1].pinned, true);
    });

    await t.test('only compatible public outputs reach a sample list', async () => {
      await insertLegacyPlacement('i','image','first');
      assert.deepEqual((await listStarterMedia('image')).map(item => item.id), ['image']);
      assert.equal((await display('i'))[0].thumbUrl, '/assets/app-starters/one.webp');
      await pool.query(`UPDATE app_jobs SET hidden=TRUE WHERE job_id='audio-4';
        UPDATE app_jobs SET visibility='private' WHERE job_id='audio-5';
        UPDATE app_jobs SET indexable=FALSE WHERE job_id='audio-6';
        UPDATE app_jobs SET audio_url='https://media.maxvideoai.com/output.mp3?private=1' WHERE job_id='audio-7';`);
      for (const id of ['audio-4', 'audio-5', 'audio-6', 'audio-7', 'not-there', 'image', 'film-1']) await rejected('a', id);
      await rejected('i', 'audio-2');
      await rejected('v', 'audio-2');
      await pool.query(`INSERT INTO playlist_items(playlist_id, video_id, order_index) VALUES ('a','audio-4',4),('a','audio-7',5)`);
      const admin = await display('a');
      assert.equal(admin.at(-1)?.starter?.src, null);
      assert.equal(admin.at(-2)?.starter?.src, null);
      assert.equal(JSON.stringify(admin).includes('?private='), false);
      assert.deepEqual(await audioIds(), ['audio-3', 'audio-2', 'audio-1']);
      await pool.query("DELETE FROM playlist_items WHERE video_id IN ('audio-4','audio-7')");
    });

    await t.test('retired or pending media cannot be included from stale columns or a previous assignment', async () => {
      await pool.query(`
        UPDATE app_jobs SET status='failed' WHERE job_id='audio-8';
        INSERT INTO job_outputs(job_id,kind,status,url) VALUES
          ('audio-9','audio','pending','/assets/app-starters/9.mp3'),
          ('audio-3','audio','deleted','/assets/app-starters/3.mp3'),
          ('film-1','video','deleted','/local_1.mp4');
        INSERT INTO job_outputs(job_id,user_id,kind,status,storage_url) VALUES
          ('audio-11','another','audio','ready','/assets/app-starters/11.mp3');
        INSERT INTO media_assets(user_id,url,deleted_at) VALUES
          ('test','/assets/app-starters/10.mp3', now()),
          ('test','/assets/app-starters/one.webp', now());
      `);
      for (const id of ['audio-8','audio-9','audio-10','audio-11']) await rejected('a',id);
      await rejected('v','film-1');
      assert.deepEqual(await audioIds(), ['audio-2','audio-1']);
      assert.equal((await display('a'))[0].starter?.src, null);
      assert.equal((await display('i'))[0].thumbUrl, null);
      assert.equal((await listStarterMedia('image')).length, 3, 'empty selection falls back to bundled images');
      await pool.query("DELETE FROM job_outputs; DELETE FROM media_assets; UPDATE app_jobs SET status='completed'");
    });

    await t.test('the first twelve slots match the live reader and moving a later title to the front works', async () => {
      await pool.query(`UPDATE app_jobs SET hidden=FALSE,visibility='public',indexable=TRUE,
        audio_url='/assets/app-starters/clip.mp3' WHERE surface='audio'`);
      for (let n = 4; n <= 14; n++) await insertLegacyPlacement('a', 'audio-' + n, 'last');
      assert.equal((await audioIds()).length, 12);
      assert.ok(!(await audioIds()).includes('audio-14'));
      await insertLegacyPlacement('a','audio-15','first');
      assert.equal((await audioIds())[0], 'audio-15');
      assert.deepEqual(await audioIds(), (await displayIds('a')).slice(0,12));
    });

    await t.test('legacy video order is descending and a repeated add cannot undo a placement', async () => {
      await insertLegacyPlacement('v','film-1','first');
      await insertLegacyPlacement('v','film-3','last');
      assert.deepEqual(await insertLegacyPlacement('v','film-1','last'), { slug: 'custom', added: false });
      assert.deepEqual(await displayIds('v'), ['film-1', 'film-2', 'film-3']);
      const items = await display('v');
      assert.equal(items[1].pinned, true);
      await reorderPlaylistItems('v', serializePlaylistOrder(items.reverse()));
      assert.deepEqual(await displayIds('v'), ['film-3', 'film-2', 'film-1']);
    });

    await t.test('historical, curated and hidden destinations cannot be written through quick placement', async () => {
      await rejected('old','film-1');
      await pool.query(`CREATE TABLE playlist_curations(playlist_id text);
        INSERT INTO playlist_curations VALUES ('v');
        UPDATE playlists SET is_public=FALSE WHERE id='i';`);
      await rejected('e','film-1');
      await rejected('v','film-2');
      await pool.query("INSERT INTO app_jobs(job_id, surface, thumb_url) VALUES ('image-2', 'image', '/assets/app-starters/two.webp')");
      await rejected('i','image-2');
      const destinations = await listPlacementTargets();
      assert.equal(destinations.some(d => d.playlistId === 'old' || d.playlistId === 'i'), false);
      assert.equal(destinations.find(d => d.playlistId === 'a')?.kind, 'audio');
      assert.equal(destinations.find(d => d.playlistId === 'e')?.supportsCuration, true);
      assert.equal(destinations.find(d => d.playlistId === 'a')?.supportsCuration, false);
    });
  } finally {
    await getDb().end();
    await database.cleanup();
  }
});
