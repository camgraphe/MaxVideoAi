import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  withDbTransaction,
  createQueryExecutor,
  type TransactionQueryExecutor,
} from '../frontend/src/lib/db';
import { getCreatorRewardPolicy, type CreatorEvidence } from '../frontend/lib/creator-rewards-contract';
import { parseCreatorPostUrl } from '../frontend/server/creator-rewards/evidence';
import {
  registerMember,
  recordCreatorPost,
  changeOwnPost,
} from '../frontend/server/creator-rewards/submissions';
import { admitCreator } from '../frontend/server/creator-rewards/awards';
import { reviewPost } from '../frontend/server/creator-rewards/review';
import { qualifyCreatorPost } from '../frontend/server/creator-rewards/qualification';
import { processDueCreatorChecks } from '../frontend/server/creator-rewards/verification';
import { purgeCreatorYouTubeEvidence } from '../frontend/server/creator-rewards/youtube-purge';
import { listCreatorGallery, readCreatorDashboard } from '../frontend/server/creator-rewards/reads';
import {
  getCreatorYouTubeReportDates,
  type CreatorYouTubeObservation,
} from '../frontend/server/creator-rewards/youtube-observation';
import { startDisposablePostgres, createPaidGenerationTestSchema } from './helpers/disposable-postgres';

const policy = getCreatorRewardPolicy('pilot-draft-v1');
const evidence: CreatorEvidence = {
  status: 'manual',
  source: 'manual',
  checkedAt: new Date().toISOString(),
  title: null,
  author: null,
  text: null,
  views: null,
  publishedAt: null,
  brandMention: false,
  brandLink: false,
  creatorLink: false,
};
async function setup(t: TestContext) {
  const pg = await startDisposablePostgres('creator-verification');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const sql of [
    '111_creator_wallet',
    '112_creator_rewards_program',
    '113_creator_youtube_connections',
    '114_creator_reward_verification',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + sql + '.sql', 'utf8'));
  const tx = <T>(fn: (q: TransactionQueryExecutor) => Promise<T>) => withDbTransaction(fn, { pool: pg.pool });
  const owner = 'creator';
  await tx(async (q) => {
    await registerMember(q, owner);
    await admitCreator(q, owner, 'admin', policy);
  });
  await pg.pool.query(
    `INSERT INTO creator_youtube_connections(user_id,channel_id,connection_id,encrypted_token)
    VALUES($1,'UC_TEST_CHANNEL_A',gen_random_uuid(),'fixture')`,
    [owner],
  );
  const db = createQueryExecutor(pg.pool);
  const post = async (videoId: string, user = owner, original: string | null = null) =>
    tx((q) =>
      recordCreatorPost(q, user, parseCreatorPostUrl('https://youtu.be/' + videoId)!, '', evidence, original),
    );
  const status = async (id: string) =>
    (
      await db.query<{
        verification_status: string;
        verification_reason: string;
        status: string;
      }>('SELECT verification_status,verification_reason,status FROM creator_reward_posts WHERE id=$1', [id])
    )[0];
  const issues = async () =>
    db.query<{ kind: string; amount_cents: number }>(
      "SELECT kind,amount_cents FROM creator_reward_issues WHERE kind<>'welcome' ORDER BY kind,amount_cents",
    );
  const due = async (id: string) =>
    void (await pg.pool.query('UPDATE creator_reward_posts SET verification_next_at=now() WHERE id=$1', [
      id,
    ]));
  const qualify = async (id: string, original: string | null = null) =>
    tx((q) =>
      qualifyCreatorPost(q, 'team', {
        action: 'qualify',
        claimId: id,
        originalClaimId: original,
        disclosureAtPublication: true,
      }),
    );
  const observation = (
    videoId: string,
    patch: Partial<CreatorYouTubeObservation> = {},
  ): CreatorYouTubeObservation => ({
    source: 'youtube-analytics',
    channelId: 'UC_TEST_CHANNEL_A',
    connectionId: 'test-consent-a',
    author: 'UC_TEST_CHANNEL_A',
    videoId,
    privacyStatus: 'public',
    publicViews: null,
    organicViews: null,
    coverage: null,
    paidProductPlacement: true,
    brandMention: true,
    brandLink: true,
    creatorLink: true,
    checkedAt: new Date().toISOString(),
    publishedAt: new Date().toISOString(),
    ...patch,
  });
  const readings = (observation: CreatorYouTubeObservation | null) => ({
    transaction: tx,
    observe: async () => observation,
    lockConnection: async () => true,
  });
  return {
    pg,
    tx,
    db,
    owner,
    post,
    status,
    issues,
    due,
    qualify,
    observation,
    readings,
  };
}
const coverage = {
  startDate: '2026-01-02',
  lastReportedDate: '2026-01-04',
  endDate: '2026-01-05',
  trafficSource: 'SHORTS',
};

test('a first owned draft and its public release earn the base without counters, then only official tier differences', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0001',
    id = await c.post(key);
  await processDueCreatorChecks(c.readings(c.observation(key, { privacyStatus: 'private' })), id);
  assert.equal((await c.status(id)).verification_reason, 'awaiting_publication');
  assert.deepEqual(await c.issues(), []);
  assert.deepEqual(await listCreatorGallery(c.db), []);
  await c.due(id);
  // Submitting another link while the first draft awaits release does not forfeit its reservation.
  const secondId = await c.post('abcdefg0002');
  const publicReading = c.readings(c.observation(key));
  const jobs = await Promise.all([
    processDueCreatorChecks(publicReading, id),
    processDueCreatorChecks(publicReading, id),
  ]);
  assert.equal(
    jobs.reduce((sum, j) => sum + j.processed, 0),
    1,
  );
  assert.deepEqual(await c.issues(), [{ kind: 'publication', amount_cents: 200 }]);
  assert.equal((await listCreatorGallery(c.db))[0].verifiedViews, null);
  assert.equal((await c.status(id)).verification_reason, 'analytics_pending');
  await c.due(id);
  await processDueCreatorChecks(c.readings(null), id);
  assert.deepEqual(await listCreatorGallery(c.db), []);
  await c.due(id);
  await processDueCreatorChecks(publicReading, id);
  assert.equal((await listCreatorGallery(c.db)).length, 1);
  const observe = async (views: number, organic: number | null, proof = true) => {
    await c.due(id);
    return processDueCreatorChecks(
      c.readings(
        c.observation(key, {
          publicViews: views,
          organicViews: organic,
          coverage: proof ? coverage : null,
        }),
      ),
      id,
    );
  };
  await observe(100000, 100000, false);
  assert.deepEqual(await c.issues(), [{ kind: 'publication', amount_cents: 200 }]);
  await observe(11000, 2500);
  await observe(12000, 10000);
  await observe(11500, 9000);
  await observe(11500, 9000);
  assert.deepEqual(await c.issues(), [
    { kind: 'bonus', amount_cents: 200 },
    { kind: 'bonus', amount_cents: 500 },
    { kind: 'publication', amount_cents: 200 },
  ]);
  assert.equal(
    (await c.db.query('SELECT id FROM creator_reward_reviews WHERE organic_views=9000')).length,
    1,
  );
  await c.due(id);
  await processDueCreatorChecks(c.readings(c.observation(key, { privacyStatus: 'unlisted' })), id);
  assert.deepEqual(await listCreatorGallery(c.db), []);
  // OAuth revocation purges provider readings, keeps the accounting decisions and the used first slot.
  await c.tx((q) => purgeCreatorYouTubeEvidence(q, c.owner));
  assert.deepEqual(await listCreatorGallery(c.db), []);
  const dto = await readCreatorDashboard(c.owner, c.db);
  assert.equal(dto.claims.find((p) => p.id === id)!.history.length, 0);
  await assert.rejects(c.qualify(id, secondId), /déjà fixé/);
  await assert.rejects(
    c.tx((q) =>
      reviewPost(q, 'team', {
        action: 'review',
        decision: 'approve',
        claimId: id,
        originalClaimId: secondId,
        note: '',
        author: 'author',
        verifiedViews: 50000,
        ownershipVerified: true,
        brandVerified: true,
        disclosureVerified: true,
        linkVerified: true,
      }),
    ),
    /groupe/i,
  );
  assert.equal(
    (await c.db.query("SELECT post_id FROM creator_reward_first_drafts WHERE channel_id='UC_TEST_CHANNEL_A'"))
      .length,
    0,
  );
  assert.equal((await c.issues()).length, 3);
  assert.equal(
    (
      await c.db.query(
        'SELECT first_qualified_at FROM creator_reward_posts WHERE id=$1 AND first_qualified_at IS NOT NULL',
        [id],
      )
    ).length,
    1,
  );
});

test('a requested bonus waits for organic evidence, settles a zero reading and pays only a verified increase', async (t) => {
  const c = await setup(t);
  const key = 'claimview01';
  const id = await c.post(key);
  await c.qualify(id);
  const check = async (organicViews: number | null) => {
    await c.due(id);
    return processDueCreatorChecks(c.readings(c.observation(key, {
      publicViews: 60_000, organicViews, coverage: organicViews === null ? null : coverage,
    })), id);
  };
  const ask = (note: string) => c.tx((q) =>
    changeOwnPost(q, c.owner, { action: 'requestRecheck', claimId: id, note }));
  const claim = async () => (await readCreatorDashboard(c.owner, c.db)).claims.find((post) => post.id === id)!;

  await check(0);
  await ask('Le compteur public a augmenté.');
  await check(null);
  await check(null);
  const pending = await claim();
  assert.ok(pending.recheckAt);
  assert.equal(pending.recheckNote, 'Le compteur public a augmenté.');
  assert.equal(pending.history.filter((review) => review.organicViews === null).length, 1);
  assert.ok(pending.history.every((review) => review.creatorNote === null));
  await assert.rejects(ask('Nouvelle tentative'), { code: 'recheck_pending' });

  await check(0);
  const settled = await claim();
  assert.equal(settled.recheckAt, null);
  assert.ok(settled.history.some((review) =>
    review.organicViews === 0 && review.creatorNote === 'Le compteur public a augmenté.'));
  assert.deepEqual(await c.issues(), [{ kind: 'publication', amount_cents: 200 }]);

  await check(2_000);
  await ask('');
  await check(10_000);
  await check(10_000);
  assert.equal((await claim()).recheckAt, null);
  assert.deepEqual(await c.issues(), [
    { kind: 'bonus', amount_cents: 200 },
    { kind: 'bonus', amount_cents: 500 },
    { kind: 'publication', amount_cents: 200 },
  ]);
});

test('public-only, amended disclosure, duplicate or disconnected drafts need intervention; team qualification starts automatic awards', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0011',
    id = await c.post(key);
  const run = async (patch: Partial<CreatorYouTubeObservation> = {}, locked = true) => {
    await c.due(id);
    const deps = c.readings(c.observation(key, patch));
    return processDueCreatorChecks({ ...deps, lockConnection: async () => locked }, id);
  };
  await run();
  assert.equal((await c.status(id)).verification_status, 'needs_review');
  await run({ privacyStatus: 'private' });
  assert.equal((await c.db.query('SELECT post_id FROM creator_reward_first_drafts')).length, 0);
  await c.qualify(id);
  await run({
    creatorLink: false,
    publicViews: 100000,
    organicViews: 100000,
    coverage,
  });
  await run({ paidProductPlacement: false });
  await run({ brandMention: false });
  await run({}, false);
  assert.deepEqual(await c.issues(), []);
  await run({ publicViews: 2000, organicViews: 2000, coverage });
  assert.equal((await c.status(id)).verification_status, 'verified');
  assert.equal((await c.issues()).length, 2);
  // Neither expired nor withdrawn work should make a fresh API call.
  await c.pg.pool.query("UPDATE creator_reward_posts SET submitted_at=now()-interval '31 days' WHERE id=$1", [
    id,
  ]);
  const failIfRead = {
    ...c.readings(null),
    observe: async () => {
      assert.fail('expired work queried remote source');
    },
  };
  await c.due(id);
  await processDueCreatorChecks(failIfRead, id);
  assert.equal((await c.status(id)).verification_reason, 'window_closed');
  await c.tx((q) => changeOwnPost(q, c.owner, { action: 'withdraw', claimId: id }));
  await c.due(id);
  assert.equal((await processDueCreatorChecks(failIfRead, id)).processed, 0);
});

test('draft ownership and qualification are fenced across fresh consent, a second work, withdrawal and superseded workers', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0021',
    id = await c.post(key);
  await processDueCreatorChecks(c.readings(c.observation(key, { privacyStatus: 'unlisted' })), id);
  await c.due(id);
  await processDueCreatorChecks(c.readings(c.observation(key, { connectionId: 'replaced-consent' })), id);
  assert.equal((await c.status(id)).verification_status, 'needs_review');
  const second = await c.post('abcdefg0022');
  await c.due(id);
  await processDueCreatorChecks(c.readings(c.observation(key)), id);
  assert.equal((await c.status(id)).verification_status, 'needs_review');
  await c.qualify(second);
  const obs = c.observation('abcdefg0022', {
    publicViews: 10000,
    organicViews: 10000,
    coverage,
  });
  let start!: () => void, release!: () => void;
  const started = new Promise<void>((r) => (start = r));
  const paused = new Promise<void>((r) => (release = r));
  const stale = processDueCreatorChecks(
    {
      ...c.readings(obs),
      observe: async () => {
        start();
        await paused;
        return obs;
      },
    },
    second,
  );
  await started;
  await c.pg.pool.query(
    "UPDATE creator_reward_posts SET verification_lease_until=now()-interval '1 minute' WHERE id=$1",
    [second],
  );
  await processDueCreatorChecks(
    c.readings(c.observation('abcdefg0022', { privacyStatus: 'private' })),
    second,
  );
  release();
  await stale;
  assert.deepEqual(await c.issues(), []);
  assert.equal((await c.status(second)).verification_reason, 'awaiting_publication');
  await c.due(second);
  const revoked = processDueCreatorChecks(
    {
      ...c.readings(obs),
      observe: async () => {
        await c.tx((q) => changeOwnPost(q, c.owner, { action: 'withdraw', claimId: second }));
        return obs;
      },
    },
    second,
  );
  await revoked;
  assert.deepEqual(await c.issues(), []);
  assert.equal((await c.status(second)).status, 'withdrawn');
});

test('older provider readings disappear while financial decisions persist; expired consent evidence is pruned in bounded batches', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0031',
    id = await c.post(key);
  await c.qualify(id);
  await processDueCreatorChecks(
    c.readings(c.observation(key, { publicViews: 10000, organicViews: 10000, coverage })),
    id,
  );
  await c.pg.pool.query(
    "UPDATE creator_reward_reviews SET reviewed_at=now()-interval '31 days' WHERE post_id=$1",
    [id],
  );
  assert.equal((await listCreatorGallery(c.db)).length, 0);
  assert.equal((await readCreatorDashboard(c.owner, c.db)).claims[0].history.length, 0);
  const { pruneStaleCreatorYouTubeEvidence } = await import(
    '../frontend/server/creator-rewards/youtube-purge'
  );
  await c.tx(pruneStaleCreatorYouTubeEvidence);
  assert.equal((await c.db.query('SELECT id FROM creator_reward_reviews')).length, 0);
  assert.equal((await c.issues()).length, 2);
  assert.equal((await c.status(id)).status, 'submitted');
});

test('late analytics can settle only the frozen days for an already qualified post, never a new base or a new seven-day period', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0041',
    id = await c.post(key);
  await c.qualify(id);
  await processDueCreatorChecks(
    c.readings(c.observation(key, { publicViews: 5000, organicViews: 2500, coverage })),
    id,
  );
  await c.pg.pool.query(
    `UPDATE creator_reward_posts SET submitted_at=now()-interval '31 days',
    first_qualified_at=now()-interval '29 days' WHERE id=$1`,
    [id],
  );
  await c.pg.pool.query(
    "UPDATE creator_reward_members SET admitted_at=now()-interval '32 days' WHERE user_id=$1",
    [c.owner],
  );
  const [{ starts, ends }] = await c.db.query<{ starts: Date; ends: Date }>(
    "SELECT submitted_at AS starts, submitted_at+interval '30 days' AS ends FROM creator_reward_posts WHERE id=$1",
    [id],
  );
  const dates = getCreatorYouTubeReportDates(
    { startAt: starts.toISOString(), endAt: ends.toISOString() },
    new Date().toISOString(),
  )!;
  const late = async (lastReportedDate: string, extraEndDay = false) => {
    await c.due(id);
    return processDueCreatorChecks(
      {
        ...c.readings(null),
        observe: async (_user, _url, window) => {
          assert.equal(window.startAt, starts.toISOString());
          assert.equal(window.endAt, ends.toISOString());
          return c.observation(key, {
            publicViews: 20000,
            organicViews: 10000,
            coverage: {
              ...dates,
              trafficSource: 'SHORTS',
              lastReportedDate,
              endDate: extraEndDay ? '2099-12-30' : dates.endDate,
            },
          });
        },
      },
      id,
    );
  };
  await late(dates.endDate, true);
  assert.equal(
    (await c.issues()).length,
    2,
    'a report including time after expiry cannot earn the next tier',
  );
  await late(dates.endDate);
  assert.equal((await c.status(id)).verification_reason, 'final_report_complete');
  const amounts = await c.issues();
  assert.deepEqual(amounts, [
    { kind: 'bonus', amount_cents: 200 },
    { kind: 'bonus', amount_cents: 500 },
    { kind: 'publication', amount_cents: 200 },
  ]);
  const [lot] = await c.db.query<{
    expiry: Date;
    issued: Date;
  }>(`SELECT (r.metadata->>'creator_expires_at')::timestamptz AS expiry,r.created_at AS issued
    FROM app_receipts r WHERE r.amount_cents=200 ORDER BY r.created_at DESC LIMIT 1`);
  assert.ok(Math.abs(lot.expiry.getTime() - lot.issued.getTime() - policy.rewardDays * 86400000) < 1000);
  assert.equal((await processDueCreatorChecks(c.readings(null), id)).processed, 0);
  await c.pg.pool.query(
    "UPDATE creator_reward_posts SET submitted_at=now()-interval '38 days',first_qualified_at=now()-interval '20 days' WHERE id=$1",
    [id],
  );
  await c.due(id);
  await processDueCreatorChecks({ ...c.readings(null), observe: async () => assert.fail('after grace') }, id);
  assert.equal((await c.status(id)).verification_reason, 'window_closed');
});

test('a late source cannot create a previously withheld base after spending headroom becomes available', async (t) => {
  const c = await setup(t);
  const key = 'abcdefg0051',
    id = await c.post(key);
  await c.pg.pool.query(
    `UPDATE creator_reward_members SET policy=jsonb_set(policy,'{lifetimeCents}',to_jsonb($2::int)) WHERE user_id=$1`,
    [c.owner, policy.welcomeCents],
  );
  await c.qualify(id);
  await processDueCreatorChecks(
    c.readings(c.observation(key, { publicViews: 2000, organicViews: 2000, coverage })),
    id,
  );
  assert.deepEqual(await c.issues(), []);
  await c.pg.pool.query(`UPDATE creator_reward_members SET policy=$2::jsonb WHERE user_id=$1`, [
    c.owner,
    JSON.stringify(policy),
  ]);
  const [{ starts, ends }] = await c.db.query<{ starts: Date; ends: Date }>(
    `UPDATE creator_reward_posts SET submitted_at=now()-interval '31 days',
    first_qualified_at=now()-interval '2 days',verification_next_at=now() WHERE id=$1
    RETURNING submitted_at AS starts, submitted_at+interval '30 days' AS ends`,
    [id],
  );
  const dates = getCreatorYouTubeReportDates(
    { startAt: starts.toISOString(), endAt: ends.toISOString() },
    new Date().toISOString(),
  )!;
  await processDueCreatorChecks(
    c.readings(
      c.observation(key, {
        publicViews: 30000,
        organicViews: 10000,
        coverage: { ...dates, trafficSource: 'SHORTS', lastReportedDate: dates.endDate },
      }),
    ),
    id,
  );
  assert.deepEqual(await c.issues(), []);
});

test('the cron requires a configured secret even locally and when hosting headers are present', async (t) => {
  const { GET } = await import('../frontend/app/api/cron/creator-rewards/route');
  const keys = ['CREATOR_REWARDS_ENABLED', 'CRON_SECRET', 'VERCEL'] as const;
  const previous = keys.map((key) => process.env[key]);
  t.after(() =>
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    }),
  );
  delete process.env.CREATOR_REWARDS_ENABLED;
  delete process.env.CRON_SECRET;
  process.env.VERCEL = '1';
  const route = 'http://localhost/api/cron/creator-rewards';
  assert.equal(
    (
      await GET(
        new Request(route, { headers: { 'x-vercel-cron': '* * * * *', 'user-agent': 'vercel-cron/1.0' } }),
      )
    ).status,
    401,
  );
  process.env.CRON_SECRET = 'local-cron-test-secret';
  assert.equal((await GET(new Request(route))).status, 401);
  const disabled = await GET(
    new Request(route, { headers: { authorization: 'Bearer local-cron-test-secret' } }),
  );
  assert.equal(disabled.status, 200);
  assert.deepEqual(await disabled.json(), { processed: 0 });
});
