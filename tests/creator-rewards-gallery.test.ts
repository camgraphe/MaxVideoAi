import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import {
  editorialPosts,
  rankPosts,
} from '../frontend/app/(localized)/[locale]/(marketing)/createurs/_lib/gallery';

test('editorial records carry their observed date, original social post and approved local image', async () => {
  const sources = new Set<string>();
  for (const post of editorialPosts) {
    assert.ok(Number.isFinite(Date.parse(post.reviewedAt)));
    assert.ok(Number.isSafeInteger(post.views) && post.views >= 0);
    assert.ok(post.handle.trim(), 'every historical post identifies its account');
    assert.equal(new URL(post.url).protocol, 'https:');
    assert.match(post.image || '', /^\/assets\/creators\/posts\/[\w-]+\.webp$/);
    const bytes = await readFile(join('frontend/public', post.image!));
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    sources.add(post.platform);
  }
  assert.deepEqual([...sources].sort(), ['instagram', 'tiktok', 'x', 'youtube']);
});

test('public ranking merges a verified post with its historical Shorts or X address', () => {
  for (const platform of ['youtube', 'x']) {
    const old = editorialPosts.find((post) => post.platform === platform)!;
    const id = new URL(old.url).pathname.split('/').filter(Boolean).at(-1);
    const url =
      platform === 'youtube' ? 'https://www.youtube.com/watch?v=' + id : 'https://x.com/i/status/' + id;
    const result = rankPosts([
      { ...old, id: 'public', image: undefined, url, views: 999_999, title: 'Post vérifié' },
    ]);
    assert.equal(result.length, editorialPosts.length);
    assert.equal(result[0].url, url);
    assert.equal(result[0].views, 999_999);
    assert.equal(result[0].title, old.title);
    assert.equal(result[0].image, old.image);
    assert.notEqual(old.views, result[0].views);
  }
});

test('unknown totals retain the date of the last known reading and sort after measured zero', () => {
  const prior = editorialPosts[0];
  const unknown = {
    ...prior,
    id: 'unknown',
    url: 'https://www.instagram.com/reel/qaUnknown/',
    platform: 'instagram',
    views: null,
  };
  const knownZero = { ...unknown, id: 'zero', url: 'https://www.instagram.com/reel/qaZero/', views: 0 };
  const ranked = rankPosts([{ ...prior, views: null, reviewedAt: '2027-01-01' }, unknown, knownZero]);
  assert.equal(ranked.find((row) => row.id === prior.id)?.views, prior.views);
  assert.equal(ranked.find((row) => row.id === prior.id)?.reviewedAt, prior.reviewedAt);
  assert.deepEqual(
    ranked.slice(-2).map((row) => [row.id, row.views]),
    [
      ['zero', 0],
      ['unknown', null],
    ],
  );
});
