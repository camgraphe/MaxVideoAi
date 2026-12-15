import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { edits, watchPromptSql } from '../scripts/seo/watch-prompts-2026-12-15';

test('watch editorial batch applies and reverses atomically, preserving other fields and refusing stale edits', async () => {
  const db = await startDisposablePostgres('watch-prompt-rollout');
  try {
    const client = await db.pool.connect();
    try {
      for (const migration of ['23_video_seo_pages', '24_video_seo_canonical_slug', '25_video_seo_visual_context', '40_video_seo_rollout_exclusions']) {
        await client.query(readFileSync('neon/migrations/' + migration + '.sql', 'utf8'));
      }
      const rows = (state: 'before' | 'after') => edits.map(e => ({
        video_id: e.slug, canonical_slug: e.slug, model_slug: e.model, seo_status: 'approved', seo_title: e[state].seo_title,
        h1: e[state].h1 ?? 'original', meta_description: e[state].meta_description ?? 'keep',
        editorial_prompt_breakdown: e[state].editorial_prompt_breakdown ?? 'unchanged', video_object_name: 'Same film',
      }));
      const expected = rows('before');
      const columns = Object.keys(expected[0]).join(', ');
      for (const row of expected) {
        await client.query('INSERT INTO video_seo_pages (' + columns + ') VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', Object.values(row));
      }
      const snapshot = async () => (await client.query('SELECT ' + columns + ' FROM video_seo_pages ORDER BY canonical_slug COLLATE "C"')).rows;
      const forward = watchPromptSql('forward');
      const reverse = watchPromptSql('reverse');
      await client.query(forward);
      assert.deepEqual(await snapshot(), rows('after'));
      await client.query(reverse);
      assert.deepEqual(await snapshot(), expected);

      const conflict = async (script: string) => {
        const previous = await snapshot();
        await assert.rejects(client.query(script), /Stale editorial entry/);
        await client.query('ROLLBACK');
        assert.deepEqual(await snapshot(), previous);
      };
      const last = edits.at(-1)!;
      const alter = (clause: string) => client.query('UPDATE video_seo_pages SET ' + clause + ' WHERE canonical_slug = $1', [last.slug]);
      await alter("seo_status = 'draft'");
      await conflict(forward);
      await alter("seo_status = 'approved', rollout_excluded = TRUE");
      await conflict(forward);
      await alter('rollout_excluded = FALSE');
      await client.query(forward);
      await alter("seo_title = 'Newer editorial title'");
      await conflict(reverse);
    } finally { client.release(); }
  } finally { await db.cleanup(); }
});
