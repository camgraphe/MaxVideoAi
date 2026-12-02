import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { startStudioAuthFixture, STUDIO_FIXTURE_OWNERS } from './helpers/studio-auth-fixture';

test('creator OAuth, owned observations and grant locking use the same local account and live consent', async (t) => {
  const pg = await startDisposablePostgres('creator-youtube');
  t.after(() => pg.cleanup());
  for (const migration of [
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ]) {
    await pg.pool.query(readFileSync('neon/migrations/' + migration, 'utf8'));
  }
  const supabase = await startStudioAuthFixture();
  t.after(() => supabase.close());
  const base = 'https://maxvideoai.example';
  const client = 'test-google-client',
    secret = 'test-google-secret';
  for (const [key, value] of Object.entries({
    DATABASE_URL: pg.databaseUrl,
    NEXT_PUBLIC_SUPABASE_URL: supabase.origin,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabase.anonKey,
    CREATOR_YOUTUBE_OAUTH_ENABLED: '1',
    CREATOR_REWARDS_ENABLED: '1',
    CREATOR_YOUTUBE_OAUTH_CLIENT_ID: client,
    CREATOR_YOUTUBE_OAUTH_CLIENT_SECRET: secret,
    CREATOR_YOUTUBE_OAUTH_REDIRECT_URI: base + '/api/creator-rewards/youtube/callback',
    CREATOR_YOUTUBE_TOKEN_KEY: randomBytes(32).toString('hex'),
  })) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    });
  }
  const frontendRequire = createRequire(resolve('frontend/package.json'));
  const { NextRequest } = frontendRequire('next/server') as typeof import('next/server');
  t.mock.method(frontendRequire('next/headers'), 'cookies', async () => ({ getAll: () => [] }));
  const route = await import('../frontend/app/api/creator-rewards/youtube/route');
  const callback = await import('../frontend/app/api/creator-rewards/youtube/callback/route');
  const { getDb, withDbTransaction } = await import('../frontend/src/lib/db');
  const dbPool = getDb();
  t.after(() => dbPool.end());
  const { getCreatorYouTubeObservation, lockCreatorYouTubeObservation } = await import(
    '../frontend/server/creator-rewards/youtube-observation'
  );
  const [user, other] = STUDIO_FIXTURE_OWNERS;
  const auth = supabase.createSession(user).access_token,
    otherAuth = supabase.createSession(other).access_token;
  const endpoint = base + '/api/creator-rewards/youtube';
  const request = (method: string, token?: string, action?: string, origin = base) =>
    new NextRequest(endpoint, {
      method,
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        origin,
        'content-type': 'application/json',
      },
      ...(action ? { body: JSON.stringify({ action }) } : {}),
    });
  const finish = (state: string, code: string, token = auth) =>
    callback.GET(
      new NextRequest(endpoint + '/callback?' + new URLSearchParams({ state, code }), {
        headers: { authorization: 'Bearer ' + token },
      }),
    );
  const consent = async (token = auth) =>
    new URL((await (await route.POST(request('POST', token, 'connect'))).json()).authorizationUrl);
  const channel = 'UC' + 'a'.repeat(22),
    id = 'A123456789B',
    link = 'https://youtu.be/' + id,
    tracking = 'official42';
  let ownedChannel = channel,
    videoChannel = channel,
    privacy = 'public',
    description = 'Max Video AI · https://maxvideoai.com/r/' + tracking,
    grantValid = true,
    denyRevoke = false;
  let scopes = '',
    challenge = '',
    allowAnalytics = true,
    sourceColumns = ['insightTrafficSourceType', 'views'],
    sourceRows: unknown[][] = [];
  let analyticsCalls = 0,
    exchanges = 0,
    revocations = 0;
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input instanceof Request ? input.url : input));
    const reply = (body: unknown, status = 200) => Response.json(body, { status });
    if (u.origin === supabase.origin) return realFetch(input, init);
    if (u.href === 'https://oauth2.googleapis.com/token') {
      const params = init?.body as URLSearchParams;
      assert.equal(params.get('client_secret'), secret);
      if (params.get('grant_type') === 'authorization_code') {
        exchanges++;
        assert.equal(
          createHash('sha256').update(params.get('code_verifier')!).digest('base64url'),
          challenge,
        );
        return reply({
          token_type: 'Bearer',
          scope: scopes,
          access_token: 'access-fixture',
          refresh_token: 'refresh-fixture',
        });
      }
      assert.equal(params.get('refresh_token'), 'refresh-fixture');
      return grantValid
        ? reply({ token_type: 'Bearer', access_token: 'access-fixture' })
        : reply({ error: 'invalid_grant' }, 400);
    }
    if (u.href === 'https://oauth2.googleapis.com/revoke') {
      revocations++;
      return denyRevoke ? reply({}, 503) : reply({});
    }
    assert.deepEqual(init?.headers, { Authorization: 'Bearer access-fixture' });
    if (u.pathname === '/youtube/v3/channels') {
      assert.equal(u.searchParams.get('mine'), 'true');
      return reply({ items: [{ id: ownedChannel, snippet: { title: 'Demo channel' } }] });
    }
    if (u.pathname === '/youtube/v3/videos') {
      assert.equal(u.searchParams.get('id'), id);
      return reply({
        items: [
          {
            id,
            snippet: {
              channelId: videoChannel,
              title: 'My short',
              description,
              publishedAt: '2026-03-07T22:00:00Z',
            },
            status: { privacyStatus: privacy },
            statistics: { viewCount: '25000' },
            paidProductPlacementDetails: { hasPaidProductPlacement: true },
          },
        ],
      });
    }
    if (u.origin === 'https://youtubeanalytics.googleapis.com') {
      analyticsCalls++;
      assert.equal(u.searchParams.get('ids'), 'channel==' + channel);
      assert.equal(u.searchParams.get('filters'), 'video==' + id);
      assert.equal(u.searchParams.get('startDate'), '2026-03-08');
      assert.equal(u.searchParams.get('metrics'), 'views');
      if (!allowAnalytics) return reply({}, 403);
      if (u.searchParams.get('dimensions') === 'day') {
        assert.equal(u.searchParams.get('endDate'), '2026-03-10');
        return reply({
          columnHeaders: [{ name: 'day' }, { name: 'views' }],
          rows: [
            ['2026-03-08', 2000],
            ['2026-03-09', 3000],
          ],
        });
      }
      assert.equal(u.searchParams.get('endDate'), '2026-03-09');
      return reply({ columnHeaders: sourceColumns.map((name) => ({ name })), rows: sourceRows });
    }
    throw Error('Unexpected request ' + u.origin + u.pathname);
  });
  const window = { startAt: '2026-03-07T19:00:00Z', endAt: '2026-03-11T08:30:00Z', trackingCode: tracking };
  const observe = () => getCreatorYouTubeObservation(user, link, window);
  assert.equal((await route.GET(request('GET'))).status, 401);
  assert.equal((await route.POST(request('POST', auth, 'connect', 'https://other.example'))).status, 403);
  const url = await consent();
  const state = url.searchParams.get('state')!;
  scopes = url.searchParams.get('scope')!;
  challenge = url.searchParams.get('code_challenge')!;
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match((await finish(state, 'code', otherAuth)).headers.get('location')!, /youtube=error$/);
  assert.equal(exchanges, 0);
  assert.match((await finish(state, 'code')).headers.get('location')!, /youtube=connected$/);
  assert.match((await finish(state, 'code')).headers.get('location')!, /youtube=error$/);
  assert.equal(exchanges, 1);
  const stored = (await pg.pool.query('SELECT encrypted_token FROM creator_youtube_connections')).rows[0]
    .encrypted_token;
  assert.match(stored, /^v1\./);
  assert.ok(!stored.includes('refresh-fixture'));
  assert.equal((await (await route.GET(request('GET', auth))).json()).channel.title, 'Demo channel');
  assert.equal((await (await route.GET(request('GET', otherAuth))).json()).channel, null);
  sourceRows = [
    ['SHORTS', 2100],
    ['YT_SEARCH', 1700],
    ['EXT_URL', 9000],
    ['ADVERTISING', 8000],
    ['NO_LINK_EMBEDDED', 4000],
    ['NO_LINK_OTHER', 3000],
  ];
  const first = await observe();
  assert.ok(first);
  assert.equal(first.organicViews, 2100);
  assert.equal(first.publicViews, 25000);
  assert.deepEqual(first.coverage, {
    startDate: '2026-03-08',
    endDate: '2026-03-10',
    lastReportedDate: '2026-03-09',
    trafficSource: 'SHORTS',
  });
  assert.equal(first.paidProductPlacement, true);
  assert.ok(first.creatorLink && first.brandMention);
  assert.equal(first.author, channel);
  assert.ok(await withDbTransaction((tx) => lockCreatorYouTubeObservation(tx, user, first)));
  assert.equal(await withDbTransaction((tx) => lockCreatorYouTubeObservation(tx, other, first)), false);
  for (const status of ['private', 'unlisted']) {
    privacy = status;
    const before = analyticsCalls;
    const result = await observe();
    assert.equal(result?.privacyStatus, status);
    assert.equal(result?.organicViews, null);
    assert.equal(result?.publicViews, null);
    assert.equal(analyticsCalls, before);
  }
  privacy = 'public';
  description = 'https://maxvideoai.com/r/' + tracking;
  assert.equal((await observe())?.brandMention, false);
  description = 'MaxVideoAI https://maxvideoai.com/r/official420';
  assert.equal((await observe())?.creatorLink, false);
  videoChannel = 'UC' + 'b'.repeat(22);
  assert.equal(await observe(), null);
  videoChannel = channel;
  ownedChannel = 'UC' + 'c'.repeat(22);
  assert.equal(await observe(), null, 'a public video cannot prove ownership after a channel transfer');
  ownedChannel = channel;
  for (const rows of [
    [['ADVERTISING', 5000]],
    [],
    [
      ['SHORTS', 4],
      ['SHORTS', 8],
    ],
    [['SHORTS', 99999]],
    [['SHORTS', -4]],
  ]) {
    sourceRows = rows;
    assert.equal((await observe())?.organicViews, null);
  }
  sourceColumns = ['views', 'day'];
  assert.equal((await observe())?.organicViews, null);
  allowAnalytics = false;
  assert.equal((await observe())?.organicViews, null);
  const conflict = await consent(otherAuth);
  challenge = conflict.searchParams.get('code_challenge')!;
  assert.match(
    (await finish(conflict.searchParams.get('state')!, 'code', otherAuth)).headers.get('location')!,
    /youtube=conflict$/,
  );
  const stale = await consent();
  await pg.pool.query("UPDATE creator_youtube_oauth_states SET expires_at=now()-interval '1 minute'");
  assert.match(
    (await finish(stale.searchParams.get('state')!, 'code')).headers.get('location')!,
    /youtube=error$/,
  );
  const replaced = await consent();
  challenge = replaced.searchParams.get('code_challenge')!;
  assert.match(
    (await finish(replaced.searchParams.get('state')!, 'code')).headers.get('location')!,
    /youtube=connected$/,
  );
  assert.equal(await withDbTransaction((tx) => lockCreatorYouTubeObservation(tx, user, first)), false);
  denyRevoke = true;
  assert.equal((await route.POST(request('POST', auth, 'disconnect'))).status, 503);
  assert.equal(await observe(), null);
  denyRevoke = false;
  const disconnected = await route.POST(request('POST', auth, 'disconnect'));
  assert.equal((await disconnected.json()).channel, null);
  assert.equal(revocations, 2);
  const reconnect = await consent();
  challenge = reconnect.searchParams.get('code_challenge')!;
  assert.match(
    (await finish(reconnect.searchParams.get('state')!, 'code')).headers.get('location')!,
    /youtube=connected$/,
  );
  const { maintainCreatorYouTubeConsents } = await import('../frontend/server/creator-rewards/youtube-oauth');
  assert.equal(await maintainCreatorYouTubeConsents(), 0);
  await pg.pool.query("UPDATE creator_youtube_connections SET next_consent_check_at=now()-interval '1 day'");
  assert.equal(await maintainCreatorYouTubeConsents(), 1);
  assert.notEqual((await (await route.GET(request('GET', auth))).json()).channel, null);
  grantValid = false;
  await pg.pool.query("UPDATE creator_youtube_connections SET next_consent_check_at=now()-interval '1 day'");
  assert.equal(await maintainCreatorYouTubeConsents(), 1);
  assert.equal(await observe(), null);
  assert.equal((await (await route.GET(request('GET', auth))).json()).channel, null);
  process.env.CREATOR_YOUTUBE_OAUTH_ENABLED = '0';
  assert.equal((await route.POST(request('POST', auth, 'connect'))).status, 503);
  assert.equal((await (await route.GET(request('GET', auth))).json()).available, false);
  process.env.CREATOR_REWARDS_ENABLED = '0';
  assert.equal((await route.GET(request('GET', auth))).status, 404);
});
