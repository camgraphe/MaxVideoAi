import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectCreatorMention,
  inspectCreatorPost,
  parseCreatorPostUrl,
  resolveCreatorPostUrl,
} from '../frontend/server/creator-rewards/evidence';

const id = 'Lw6A0Z-cDw8';
test('alternate links identify a single post independent of tracking, handle or format', () => {
  for (const url of [
    'https://youtu.be/' + id + '?si=abc',
    'https://m.youtube.com/watch?v=' + id,
    'https://www.youtube.com/shorts/' + id,
  ]) {
    assert.equal(parseCreatorPostUrl(url)?.canonicalUrl, 'https://www.youtube.com/watch?v=' + id);
  }
  assert.equal(
    parseCreatorPostUrl('https://www.instagram.com/reels/DfNYRcpviAh/?igsh=a')?.postKey,
    'instagram:DfNYRcpviAh',
  );
  assert.equal(
    parseCreatorPostUrl('https://www.tiktok.com/@demo/video/7697404919778692374')?.postKey,
    'tiktok:7697404919778692374',
  );
  assert.equal(
    parseCreatorPostUrl('https://twitter.com/test/status/1234567890')?.postKey,
    parseCreatorPostUrl('https://x.com/i/web/status/1234567890')?.postKey,
  );
});

test('rejects profile and redirect links, invalid host, credentials or schemes', () => {
  for (const url of [
    'https://www.youtube.com/@creator',
    'https://youtube.com/redirect?q=abc',
    'http://youtu.be/' + id,
    'https://youtu.be.evil.example/' + id,
    'https://u@youtu.be/' + id,
    'https://youtu.be:8888/' + id,
    'https://vm.tiktok.com/short',
    'javascript:alert(1)',
  ]) {
    assert.equal(parseCreatorPostUrl(url), null);
  }
});

test('detects brand spelling variants, authentic domains and creator-specific links independently', () => {
  for (const name of ['@MaxVideoAI', 'Max Video AI', 'MAX VIDEO_AI', 'Max‑VideoAI'.replace('‑', '-')]) {
    assert.equal(detectCreatorMention(name).brandMention, true);
  }
  assert.equal(detectCreatorMention('climaxvideoAI').brandMention, false);
  for (const text of [
    'https://maxvideoai.com.invalid.test',
    'https://maxvideoai.com@other.test/',
    'person@maxvideoai.com',
    'sub.maxvideoai.com',
  ]) {
    assert.equal(detectCreatorMention(text).brandLink, false);
  }
  assert.deepEqual(detectCreatorMention('https://maxvideoai.com/r/abc?src=test', 'abc'), {
    brandMention: true,
    brandLink: true,
    creatorLink: true,
  });
  assert.equal(detectCreatorMention('maxvideoai.com/r/abc2', 'abc').creatorLink, false);
  assert.equal(detectCreatorMention('sub.maxvideoai.com then maxvideoai.com').brandLink, true);
});

test('oEmbed is bounded, ignores HTML, and can never certify a view count', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.origin, 'https://www.tiktok.com');
    assert.equal(init.redirect, 'error');
    return Response.json({
      title: 'Using Max Video AI',
      author_name: 'Tester',
      html: '<script>unsafe</script>',
      views: 99999,
    });
  });
  const result = await inspectCreatorPost('https://www.tiktok.com/@tester/video/1234567890123456789');
  assert.deepEqual(
    [result.brandMention, result.views, result.author, result.source],
    [true, null, 'Tester', 'oembed'],
  );
});

test('YouTube reports a dated public statistic and recognizes the right campaign link', async (t) => {
  const prior = process.env.CREATOR_YOUTUBE_DATA_API_KEY;
  process.env.CREATOR_YOUTUBE_DATA_API_KEY = 'test-fixture';
  t.after(() => {
    if (prior === undefined) delete process.env.CREATOR_YOUTUBE_DATA_API_KEY;
    else process.env.CREATOR_YOUTUBE_DATA_API_KEY = prior;
  });
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.origin, 'https://www.googleapis.com');
    assert.equal(url.searchParams.get('id'), id);
    return Response.json({
      items: [
        {
          id,
          snippet: {
            title: 'Demo',
            description: 'Made using Max Video AI https://maxvideoai.com/r/person',
            publishedAt: '2026-11-28T11:00:00Z',
          },
          statistics: { viewCount: '6500' },
        },
      ],
    });
  });
  const result = await inspectCreatorPost('https://youtu.be/' + id, 'person');
  assert.deepEqual(
    [result.status, result.views, result.brandLink, result.creatorLink],
    ['available', 6500, true, true],
  );
});

test('manual review survives unavailable, oversized and unsupported metadata', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response('x'.repeat(70000)));
  assert.equal(
    (await inspectCreatorPost('https://www.tiktok.com/@tester/video/1234567890123456789')).status,
    'manual',
  );
  mock.mock.mockImplementation(async () => {
    throw Error('offline');
  });
  assert.equal(
    (await inspectCreatorPost('https://www.tiktok.com/@tester/video/1234567890123456789')).status,
    'manual',
  );
  assert.equal((await inspectCreatorPost('https://www.instagram.com/reel/DfNYRcpviAh/')).status, 'manual');
  assert.equal((await inspectCreatorPost('https://invalid.example/')).status, 'manual');
  assert.equal(mock.mock.callCount(), 2);
});

test('TikTok mobile sharing resolves only platform-owned hops and removes share parameters', async (t) => {
  const destinations = [
    'https://www.tiktok.com/t/abcd1234',
    'https://www.tiktok.com/@demo/video/7697404919778692374?is_copy_url=1',
  ];
  const fetcher = t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.search, '');
    assert.equal(init.redirect, 'manual');
    return Response.redirect(destinations.shift()!, 302);
  });
  assert.equal(
    (await resolveCreatorPostUrl('https://vm.tiktok.com/abcd1234/?shared=abc'))?.postKey,
    'tiktok:7697404919778692374',
  );
  assert.equal(fetcher.mock.callCount(), 2);
});
test('a short-link cross-site redirect is discarded without following it', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () =>
    Response.redirect('https://other.invalid/path', 302),
  );
  assert.equal(await resolveCreatorPostUrl('https://www.tiktok.com/t/abcd1234/'), null);
  assert.equal(await resolveCreatorPostUrl('https://vm.tiktok.com.invalid/path/'), null);
  assert.equal(fetcher.mock.callCount(), 1);
});
