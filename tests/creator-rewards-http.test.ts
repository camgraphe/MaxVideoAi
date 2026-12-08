import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { startStudioAuthFixture, STUDIO_FIXTURE_OWNERS } from './helpers/studio-auth-fixture';

// Exercise the exported Next handlers. A cookie store is normally supplied by Next's
// request context. Bearer verification, role lookup and data projections run locally.
test('creator HTTP routes isolate private records and only count deliberate GET visits', async (t) => {
  const pg = await startDisposablePostgres('cr-http');
  t.after(() => pg.cleanup());
  const auth = await startStudioAuthFixture();
  t.after(() => auth.close());
  const env = {
    DATABASE_URL: pg.databaseUrl,
    CREATOR_REWARDS_ENABLED: '0',
    NEXT_PUBLIC_SUPABASE_URL: auth.origin,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: auth.anonKey,
  };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }
  const frontendRequire = createRequire(resolve('frontend/package.json'));
  const { NextRequest } = frontendRequire('next/server') as typeof import('next/server');
  t.mock.method(frontendRequire('next/headers'), 'cookies', async () => ({ getAll: () => [] }));
  const owner = await import('../frontend/app/api/creator-rewards/route');
  const admin = await import('../frontend/app/api/admin/creator-rewards/route');
  const gallery = await import('../frontend/app/api/creator-rewards/gallery/route');
  const link = await import('../frontend/app/(core)/r/[code]/route');
  const { getDb } = await import('../frontend/src/lib/db');
  const pool = getDb();
  t.after(() => pool.end());
  const request = (method: string, token?: string, headers?: Record<string, string>) =>
    new NextRequest('https://maxvideoai.example/test', {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    });
  const code = 'abcdef012345abcdef012345';
  const params = { params: Promise.resolve({ code }) };
  const [creatorId, reviewerId] = STUDIO_FIXTURE_OWNERS;
  const creator = auth.createSession(creatorId).access_token;
  const reviewer = auth.createSession(reviewerId).access_token;
  const db = pg.pool;
  await createPaidGenerationTestSchema(db);
  await db.query(readFileSync('neon/migrations/112_creator_rewards_program.sql', 'utf8'));
  for (const migration of ['113_creator_youtube_connections.sql', '114_creator_reward_verification.sql'])
    await db.query(readFileSync('neon/migrations/' + migration, 'utf8'));
  await db.query('CREATE TABLE user_roles (user_id text, role text)');
  await db.query("INSERT INTO user_roles VALUES ($1,'admin')", [reviewerId]);
  await db.query('INSERT INTO creator_reward_members(user_id,tracking_code) VALUES($1,$2)', [
    creatorId,
    code,
  ]);
  const approvedUrl = 'https://www.instagram.com/reel/Approved/';
  const posts = await db.query(
    `INSERT INTO creator_reward_posts(id,user_id,platform,post_key,canonical_url,proof_note,evidence,status)
    VALUES (gen_random_uuid(),$1,'instagram','Approved',$2,'private proof','{}','approved'),
           (gen_random_uuid(),$1,'instagram','Pending','https://www.instagram.com/reel/Pending/','pending proof','{}','submitted') RETURNING id,status`,
    [creatorId, approvedUrl],
  );
  const post = posts.rows.find((row) => row.status === 'approved');
  assert.ok(post);
  await db.query(
    `INSERT INTO creator_reward_reviews(post_id,reviewer,status,note,author,verified_views,organic_views,organic_evidence,
    ownership_verified,brand_verified,disclosure_verified,link_verified)
    VALUES ($1,$2,'approved','internal note','fixture',15200,10000,'private analytics',true,true,true,true)`,
    [post.id, reviewerId],
  );

  await t.test(
    'closed pilot hides all four entry points, including authenticated routes and redirects',
    async () => {
      for (const response of await Promise.all([
        owner.GET(request('GET', creator)),
        admin.GET(request('GET', reviewer)),
        gallery.GET(),
        link.GET(request('GET'), params),
      ])) {
        assert.equal(response.status, 404);
        assert.equal((await response.json()).code, 'closed');
      }
    },
  );
  process.env.CREATOR_REWARDS_ENABLED = '1';
  await t.test('private dashboards enforce session and admin role on reads and writes', async () => {
    for (const method of ['GET', 'POST'] as const) {
      assert.equal((await owner[method](request(method))).status, 401);
      assert.equal((await admin[method](request(method))).status, 401);
      assert.equal((await admin[method](request(method, creator))).status, 403);
    }
    assert.equal(
      (await owner.POST(request('POST', creator, { origin: 'https://other.example' }))).status,
      403,
    );
    const account = await owner.GET(request('GET', creator));
    assert.equal(account.status, 200);
    const accountBody = await account.text();
    assert.match(accountBody, /private proof/);
    assert.doesNotMatch(accountBody, /internal note|private analytics/);
    const staff = await admin.GET(request('GET', reviewer));
    assert.equal(staff.status, 200);
    assert.match(await staff.text(), /private analytics/);
  });
  await t.test('the anonymous gallery contains the approved public projection only', async () => {
    const response = await gallery.GET();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const { posts } = await response.json();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].canonicalUrl, approvedUrl);
    assert.deepEqual(Object.keys(posts[0]).sort(), [
      'author',
      'canonicalUrl',
      'observedAt',
      'platform',
      'rewarded',
      'verifiedViews',
    ]);
    assert.doesNotMatch(JSON.stringify(posts), /private proof|private analytics|internal note|Pending/);
  });
  await t.test('a creator submits a link and requests a new reading without entering evidence', async () => {
    const postAction = (payload: object) =>
      owner.POST(
        new NextRequest('https://maxvideoai.example/api/creator-rewards', {
          method: 'POST',
          headers: { authorization: `Bearer ${creator}`, 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }),
      );
    const postUrl = 'https://www.instagram.com/reel/OnlyLink/';
    const submitted = await postAction({ action: 'submit', postUrl });
    assert.equal(submitted.status, 200);
    const saved = await db.query(
      'SELECT proof_note FROM creator_reward_posts WHERE user_id=$1 AND canonical_url=$2',
      [creatorId, postUrl],
    );
    assert.deepEqual(saved.rows, [{ proof_note: '' }]);
    const recheck = await postAction({ action: 'requestRecheck', claimId: post.id });
    assert.equal(recheck.status, 200);
    const refreshed = await db.query('SELECT recheck_note,recheck_at FROM creator_reward_posts WHERE id=$1', [
      post.id,
    ]);
    assert.equal(refreshed.rows[0].recheck_note, '');
    assert.ok(refreshed.rows[0].recheck_at);
  });
  await t.test('HEAD and prefetch resolve the campaign link without incrementing clicks', async () => {
    for (const response of [
      await link.HEAD(request('HEAD'), params),
      await link.GET(request('GET', undefined, { 'next-router-prefetch': '1' }), params),
      await link.GET(request('GET', undefined, { 'sec-purpose': 'prefetch' }), params),
    ]) {
      assert.equal(response.status, 307);
      const target = new URL(response.headers.get('location')!, 'https://maxvideoai.example');
      assert.equal(target.origin, 'https://maxvideoai.example');
      assert.equal(target.searchParams.get('utm_source'), 'creator');
      assert.equal(target.searchParams.get('utm_content'), code);
    }
    const clicks = async () =>
      (await db.query('SELECT COALESCE(SUM(clicks),0)::int AS n FROM creator_reward_daily_clicks')).rows[0].n;
    assert.equal(await clicks(), 0);
    const redirect = await link.GET(request('GET'), params);
    assert.equal(redirect.status, 307);
    assert.equal(
      new URL(redirect.headers.get('location')!, 'https://maxvideoai.example').searchParams.get(
        'utm_content',
      ),
      code,
    );
    assert.equal(await clicks(), 1);
  });
});
