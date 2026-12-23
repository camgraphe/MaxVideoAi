import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { resolveVideoSitemapDates } from '../frontend/server/sitemaps/video-dates';
import { buildVideoPagesSitemapXml, buildVideoSitemapXml } from '../frontend/server/sitemaps/video-xml';
import type { EligibleSeoWatchVideoRow } from '../frontend/server/video-seo';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('a private video SEO note keeps the public revision day and invalidates a concurrent admin edit', async () => {
  const db = await startDisposablePostgres('watch-revision');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    for (const migration of ['23_video_seo_pages', '24_video_seo_canonical_slug', '25_video_seo_visual_context', '40_video_seo_rollout_exclusions']) {
      await db.pool.query(readFileSync('neon/migrations/' + migration + '.sql', 'utf8'));
    }
    const { upsertVideoSeoEditorialEntry: save, getResolvedVideoSeoEditorialEntry: read } = await import('../frontend/server/video-seo-editorial');
    const react = createRequire(import.meta.url)('react');
    const cache = react.cache;
    if (!cache) react.cache = (fn: unknown) => fn;
    let watch: typeof import('../frontend/server/video-seo');
    try { watch = await import('../frontend/server/video-seo'); }
    finally { if (!cache) delete react.cache; }
    const video = { createdAt: '2025-03-03T08:00:00Z' };
    const row = {
      id: 'public-video-revision', seoStatus: 'approved', seoTitle: 'Scene in the harbour', metaDescription: 'At sunset',
      h1: 'Harbour', videoObjectName: 'Harbour at sunset', shortDescription: 'A boat', targetKeyword: 'port',
      intent: 'model-demo', modelSlug: 'wan-3', examplesSlug: 'wan', canonicalSlug: 'harbour-watch',
    } as const;
    const dates = async () => {
      const current = (await watch.listSeoWatchVideos()).find(meta => meta.id === row.id);
      assert.ok(current);
      const result = resolveVideoSitemapDates(current, video);
      const page = {
        entry: current,
        video: { ...video, videoUrl: 'https://example.test/clip.mp4', thumbUrl: 'https://example.test/clip.jpg' },
        signals: {
          canonicalUrl: 'https://example.test/video/harbour', videoObjectName: 'Harbour',
          metaDescription: 'Dusk', engineLabel: 'Demo', durationSec: 8,
        },
        related: [],
      } as unknown as EligibleSeoWatchVideoRow;
      const rich = buildVideoSitemapXml([page]);
      for (const xml of [rich, buildVideoPagesSitemapXml([page])]) {
        assert.ok(xml.includes(`<lastmod>${result.lastModified}</lastmod>`));
      }
      assert.ok(rich.includes(`<video:publication_date>${result.publicationDate}</video:publication_date>`));
      return result;
    };
    await save(row, null, 'Initial review', { mode: 'create' });
    await db.pool.query("UPDATE video_seo_pages SET updated_at='2025-04-04T06:00:00Z' WHERE video_id=$1", [row.id]);
    const original = (await read(row.id))!;
    const before = await dates();
    assert.equal(before.lastModified, '2025-04-04');
    const migration = readFileSync('neon/migrations/114_video_seo_public_revision.sql', 'utf8');
    await db.pool.query(migration);
    await db.pool.query(migration);
    assert.deepEqual(await dates(), before);
    assert.equal((await read(row.id))!.updatedAt, original.updatedAt);
    const note = await save(row, null, 'Internal note only', { expectedUpdatedAt: original.updatedAt });
    assert.notEqual(note.updatedAt, original.updatedAt);
    assert.equal((await read(row.id))!.notes, 'Internal note only');
    await assert.rejects(save(row, null, null, { expectedUpdatedAt: original.updatedAt }), { name: 'VideoSeoConflictError' });
    assert.deepEqual(await dates(), before, 'a private note must not advance lastmod');
    const noop = await save(row, null, note.notes, { expectedUpdatedAt: note.updatedAt });
    assert.deepEqual(await dates(), before, 'a repeated save has no public effect');
    const changed = await save({ ...row, h1: 'The harbour at dusk' }, null, note.notes, { expectedUpdatedAt: noop.updatedAt });
    const updated = await dates();
    assert.equal(updated.publicationDate, before.publicationDate);
    assert.equal(updated.lastModified, new Date(changed.updatedAt!).toISOString().slice(0, 10));
    assert.notEqual(updated.lastModified, before.lastModified);
    await db.pool.query("UPDATE video_seo_pages SET short_description = 'A boat at sea', updated_at = '2025-08-03T23:59:58Z' WHERE video_id = $1", [row.id]);
    assert.deepEqual(await dates(), { ...before, lastModified: '2025-08-03' });
    await db.pool.query("UPDATE video_seo_pages SET notes = 'Another review', updated_at = now() WHERE video_id = $1", [row.id]);
    assert.equal((await dates()).lastModified, '2025-08-03', 'imports and private reviews use the same policy');
    await db.pool.query("UPDATE video_seo_pages SET show_source_images = TRUE WHERE video_id = $1", [row.id]);
    assert.notEqual((await dates()).lastModified, '2025-08-03', 'an asset change without an explicit clock still counts');
    // The editor displays a computed slug for a legacy empty database value.
    await db.pool.query("UPDATE video_seo_pages SET canonical_slug = '', updated_at = '2025-09-10T00:00:00Z' WHERE video_id = $1", [row.id]);
    const implicit = (await read(row.id))!;
    assert.ok(implicit.canonicalSlug);
    const review = await save(implicit, null, 'Legacy private note', { expectedUpdatedAt: implicit.updatedAt, previous: implicit });
    assert.equal((await dates()).lastModified, '2025-09-10');
    assert.equal(review.notes, 'Legacy private note');
    assert.equal(review.canonicalSlug, implicit.canonicalSlug);
    const stored = await db.pool.query('SELECT canonical_slug FROM video_seo_pages WHERE video_id=$1', [row.id]);
    assert.equal(stored.rows[0].canonical_slug, '');
    const recut = await save({ ...review, canonicalSlug: 'new-scene' }, null, 'Recut', { expectedUpdatedAt: review.updatedAt, previous: review });
    assert.equal(recut.canonicalSlug, 'new-scene');
    assert.equal((await dates()).lastModified, new Date(recut.updatedAt!).toISOString().slice(0, 10));
    assert.equal((await dates()).publicationDate, before.publicationDate);

    const codeId = watch.getBaseSeoWatchVideos().find(entry => entry.watchPageEligible !== false)?.id;
    assert.ok(codeId);
    const fromCode = (await read(codeId))!;
    assert.equal(fromCode.source, 'code');
    const codeDates = async () => resolveVideoSitemapDates((await watch.listSeoWatchVideos()).find(meta => meta.id === codeId)!, video);
    const released = await codeDates();
    const persisted = await save(fromCode, null, 'First private note', { expectedUpdatedAt: null });
    assert.ok(persisted.updatedAt);
    assert.deepEqual(await codeDates(), released, 'the first note on a code-only video preserves its release date');
    const next = await save({ ...fromCode, seoTitle: 'A new editorial title' }, null, null, { expectedUpdatedAt: persisted.updatedAt });
    assert.equal((await codeDates()).lastModified, new Date(next.updatedAt!).toISOString().slice(0, 10));
    assert.equal((await codeDates()).publicationDate, released.publicationDate);
  } finally {
    await getDb()?.end().catch(() => undefined);
    await db.cleanup();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
});
