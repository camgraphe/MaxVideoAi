import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  withDbTransaction,
  createQueryExecutor,
  type TransactionQueryExecutor,
} from '../frontend/src/lib/db';
import {
  CREATOR_REWARD_POLICY,
  getCreatorRewardPolicy,
  type CreatorAdminAction,
  type CreatorEvidence,
} from '../frontend/lib/creator-rewards-contract';
import { parseCreatorPostUrl } from '../frontend/server/creator-rewards/evidence';
import { parseReviewAction } from '../frontend/server/creator-rewards/input';
import {
  changeOwnPost,
  recordCreatorPost,
  registerMember,
  trackCreatorLink,
} from '../frontend/server/creator-rewards/submissions';
import { admitCreator } from '../frontend/server/creator-rewards/awards';
import { reviewPost } from '../frontend/server/creator-rewards/review';
import {
  readAdminDashboard,
  readCreatorDashboard,
  listCreatorGallery,
} from '../frontend/server/creator-rewards/reads';
import { startDisposablePostgres, createPaidGenerationTestSchema } from './helpers/disposable-postgres';

// These exact payouts and edge cases describe the original pilot. A freshly selected catalog
// version has its own amounts and budget; the default production path is exercised separately below.
const pilotV1 = getCreatorRewardPolicy('pilot-draft-v1');
function admitPilotMember(tx: TransactionQueryExecutor, userId: string, adminId: string) {
  return admitCreator(tx, userId, adminId, pilotV1);
}
function reviewPilotPost(
  tx: TransactionQueryExecutor,
  adminId: string,
  action: Parameters<typeof reviewPost>[2],
) {
  return reviewPost(tx, adminId, action, pilotV1);
}

test('creator cohort, public approval, incremented awards, account history and withdrawal', async (t) => {
  const pg = await startDisposablePostgres('creator-pilot');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const file of [
    '111_creator_wallet.sql',
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + file, 'utf8'));
  const sql = createQueryExecutor(pg.pool);
  const tx = <T>(fn: (q: TransactionQueryExecutor) => Promise<T>) => withDbTransaction(fn, { pool: pg.pool });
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
  const link = 'https://www.tiktok.com/@author/video/12345678901234567';
  const post = (user: string, url = link, originalId: string | null = null) =>
    tx((q) =>
      recordCreatorPost(q, user, parseCreatorPostUrl(url)!, 'Private proof here', evidence, originalId),
    );
  const owner = 'creator-A';
  const id = await post(owner);
  assert.equal(id, await post(owner, link + '?t=abc'));
  const approve = (patch: Partial<Extract<CreatorAdminAction, { decision: 'approve' }>> = {}) => {
    const action = parseReviewAction({
      action: 'review',
      decision: 'approve',
      claimId: id,
      author: '@Author',
      verifiedViews: 18000,
      organicViews: 3400,
      organicEvidence: 'Private analytics report',
      ownershipVerified: true,
      brandVerified: true,
      disclosureVerified: true,
      linkVerified: true,
      note: 'Internal review',
      ...patch,
    });
    assert.ok(action.action === 'review');
    return tx((q) => reviewPilotPost(q, 'admin', action));
  };
  await tx((q) => admitPilotMember(q, owner, 'admin'));
  await Promise.all([
    tx((q) => admitPilotMember(q, owner, 'admin')),
    tx((q) => admitPilotMember(q, owner, 'admin')),
  ]);
  const sum = async () =>
    Number(
      (
        await pg.pool.query('SELECT sum(amount_cents) AS n FROM creator_reward_issues WHERE user_id=$1', [
          owner,
        ])
      ).rows[0].n,
    );
  assert.equal(await sum(), 300);
  await assert.rejects(approve({ author: 'other-handle' }), /correspondre/);
  assert.equal((await listCreatorGallery(sql)).length, 0);
  await Promise.all([approve(), approve()]);
  assert.equal(await sum(), 1000);
  await approve({ organicViews: 2999 });
  assert.equal(await sum(), 1000);
  await tx((q) => changeOwnPost(q, owner, { action: 'requestRecheck', claimId: id, note: 'Updated proof' }));
  await assert.rejects(
    tx((q) => changeOwnPost(q, 'other', { action: 'withdraw', claimId: id })),
    /introuvable/,
  );
  await approve({ organicViews: 0 });
  await approve({ organicViews: 0 });
  const checked = (await readCreatorDashboard(owner, sql)).claims.find((claim) => claim.id === id)!;
  assert.equal(checked.recheckAt, null);
  const zeroReadings = checked.history.filter((review) => review.organicViews === 0);
  assert.equal(zeroReadings.length, 1);
  assert.equal(zeroReadings[0].creatorNote, 'Updated proof');
  assert.equal(await sum(), 1000);
  await approve({ organicViews: 5800 });
  assert.equal(await sum(), 1000);
  const otherId = await post('creator-B', link);
  await assert.rejects(approve({ claimId: otherId }), /autre créateur/);
  const youtube = await post(owner, 'https://youtu.be/abcd1234XYZ', id);
  await approve({ claimId: youtube, organicViews: 6000, originalClaimId: id });
  assert.equal(await sum(), 1050, '5800+6000 views across networks do not reach the 10k tier');
  await approve({ claimId: youtube, organicViews: 10000 });
  assert.equal(await sum(), 1250, '$2 incremental upgrade, not another $7');
  const sameNetwork = await post(owner, 'https://youtu.be/abcd1234ABC', id);
  await assert.rejects(approve({ claimId: sameNetwork }), /déjà été qualifiée/);
  await assert.rejects(post('creator-B', 'https://youtu.be/abcd1234ABC', id), /même compte/);
  const instagram = await post(owner, 'https://www.instagram.com/reel/Abcdefg/', id);
  await approve({ claimId: instagram, verifiedViews: 95000, organicViews: 50000 });
  assert.equal(await sum(), 2600, '$3 welcome + $2 original + $1 crossposts + $20 total cumulative bonus');
  const x = await post(owner, 'https://x.com/author/status/123456789');
  await approve({ claimId: x });
  assert.equal(await sum(), 2600, 'X remains editorial');
  const next = await post(owner, link.replace(/67$/, '68'));
  await approve({ claimId: next, organicViews: 10000 });
  assert.equal(await sum(), 2600, 'The fourth distinct post in this month stays unpaid.');
  const atCapacity = await readCreatorDashboard(owner, sql);
  assert.equal(atCapacity.member?.monthlyUsage.used, 3);
  assert.equal(atCapacity.member?.monthlyUsage.limit, CREATOR_REWARD_POLICY.monthlyPostLimit);
  assert.equal(
    atCapacity.claims.find((claim) => claim.id === next)?.monthlyLimitReached,
    atCapacity.member!.monthlyUsage.used >= CREATOR_REWARD_POLICY.monthlyPostLimit,
    'The dashboard reflects the currently selected catalog even when this test settles at the original rate.',
  );
  // Put a previously funded post in the previous UTC month to exercise a month with one free slot.
  await pg.pool.query(
    `UPDATE creator_reward_posts SET submitted_at =
    (date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 second' WHERE id=$1`,
    [youtube],
  );
  await tx((q) => changeOwnPost(q, owner, { action: 'requestRecheck', claimId: next }));
  await approve({ claimId: next, organicViews: 10000 });
  assert.equal(
    (await readCreatorDashboard(owner, sql)).claims.find((claim) => claim.id === next)?.monthlyLimitReached,
    false,
  );
  assert.equal(
    await sum(),
    2800,
    'A second original can earn a base reward; a tier exceeding remaining headroom is not paid partially.',
  );
  const gallery = await listCreatorGallery(sql);
  assert.equal(gallery.length, 5);
  assert.deepEqual(Object.keys(gallery[0]).sort(), [
    'author',
    'canonicalUrl',
    'observedAt',
    'platform',
    'rewarded',
    'verifiedViews',
  ]);
  const my = await readCreatorDashboard(owner, sql);
  assert.equal(
    my.lots.reduce((a, l) => a + l.remainingCents, 0),
    2800,
  );
  assert.equal(my.lots.find((l) => l.kind === 'welcome')!.amountCents, 300);
  assert.ok(my.claims.find((p) => p.id === id)!.history.some((r) => r.creatorNote === 'Updated proof'));
  assert.ok(!JSON.stringify(my).includes('Private analytics report'));
  assert.ok(!JSON.stringify(await readCreatorDashboard('creator-B', sql)).includes('Internal review'));
  const staff = await readAdminDashboard(0, owner, sql);
  assert.ok(JSON.stringify(staff).includes('Private analytics report'));
  assert.equal(staff.members[0].issuedCents, 2800);
  assert.deepEqual(staff.members[0].verifiedHandles, ['instagram:author', 'tiktok:author', 'youtube:author']);
  const code = my.member!.trackingPath.slice(3);
  assert.match((await trackCreatorLink(code, false, sql))!, /^\/\?utm_/);
  await trackCreatorLink(code, true, sql);
  assert.equal((await readCreatorDashboard(owner, sql)).member!.clicks, 1);
  assert.equal(await trackCreatorLink('invalid', true, sql), null);
  await tx((q) => changeOwnPost(q, owner, { action: 'withdraw', claimId: id }));
  assert.equal((await listCreatorGallery(sql)).length, 4);
  assert.equal(await sum(), 2800);
  await assert.rejects(approve(), /clôturée/);
  // Refreshed totals are allowed after the observation window, but no additional tranches.
  await tx((q) => admitPilotMember(q, 'creator-B', 'admin'));
  const older = await post('creator-B', 'https://www.tiktok.com/@second/video/32345678901234567');
  await pg.pool.query("UPDATE creator_reward_posts SET submitted_at=now()-interval '31 days' WHERE id=$1", [
    older,
  ]);
  await approve({ claimId: older, author: 'second', organicViews: 18000 });
  assert.equal(
    Number(
      (
        await pg.pool.query(
          "SELECT sum(amount_cents) AS n FROM creator_reward_issues WHERE user_id='creator-B'",
        )
      ).rows[0].n,
    ),
    500,
  );
  // Three slots available, six concurrent candidates.
  const applicants = Array.from({ length: 6 }, (_, i) => 'applicant-' + i);
  await Promise.all(applicants.map((uid) => tx((q) => registerMember(q, uid))));
  const admissions = await Promise.allSettled(
    applicants.map((uid) => tx((q) => admitPilotMember(q, uid, 'admin'))),
  );
  assert.equal(admissions.filter((r) => r.status === 'fulfilled').length, 3);
  assert.equal(
    Number(
      (await pg.pool.query("SELECT count(*) AS n FROM creator_reward_issues WHERE kind='welcome'")).rows[0].n,
    ),
    5,
  );

  await t.test('the pilot readout counts attributed external payers and rejects sandbox, self and unknown sources', async () => {
    const report = readFileSync('docs/analytics/creator-pilot-readout.sql', 'utf8');
    const attribution = {
      first_touch_source: 'creator',
      first_touch_medium: 'referral',
      first_touch_campaign: 'creator-pilot',
      first_touch_content: code,
      analytics_consent: 'granted',
      stripe_livemode: true,
      first_recorded_external_payment: 'true',
    };
    const fixtures = [
      ['buyer', {}],
      ['buyer', {}],
      ['admin-buyer', {}],
      [owner, {}],
      ['sandbox-buyer', { stripe_livemode: false }],
      ['known-buyer', { first_recorded_external_payment: 'false' }],
      ['anonymous-buyer', { analytics_consent: 'denied' }],
      ['unattributed-buyer', { first_touch_content: 'unknown' }],
    ] as const;
    for (const [index, [buyer, changes]] of fixtures.entries())
      await pg.pool.query(
        `INSERT INTO app_receipts(user_id,type,amount_cents,currency,stripe_payment_intent_id,metadata)
         VALUES($1,'topup',1250,'USD',$2,$3)`,
        [buyer, 'pi_fixture_' + index, { ...attribution, ...changes }],
      );
    const dates = await pg.pool.query<{ start: string; end: string }>(
      `SELECT ((now() AT TIME ZONE 'UTC')::date-2)::text AS start,
              ((now() AT TIME ZONE 'UTC')::date+1)::text AS "end"`,
    );
    const [day] = dates.rows;
    const [metrics] = (await pg.pool.query(report, [day.start, day.end, ['admin-buyer']])).rows;
    assert.equal(Number(metrics.attributed_first_external_wallet_payers), 1);
    assert.equal(Number(metrics.recorded_clicks), 1);
    assert.ok(Number(metrics.issued_creator_cents) > 0);
    assert.equal((await pg.pool.query(report, [day.end, day.start, []])).rowCount, 0);
  });

  await t.test('an older post queued for bonus verification appears before fifty newer submissions', async () => {
    const queueOwner = 'creator-B';
    const olderPost = await post(queueOwner, 'https://www.instagram.com/reel/returning/');
    await pg.pool.query(
      "UPDATE creator_reward_posts SET status='approved', submitted_at=now()-interval '1 day' WHERE id=$1",
      [olderPost],
    );
    await pg.pool.query(
      `INSERT INTO creator_reward_posts(id,user_id,platform,post_key,canonical_url,proof_note,evidence)
       SELECT gen_random_uuid(),$1,'instagram','instagram:new-'||n,'https://www.instagram.com/reel/new-'||n||'/','','{}'
       FROM generate_series(1,51) n`,
      [queueOwner],
    );
    const before = await readAdminDashboard(0, queueOwner, sql);
    assert.ok(!before.claims.some((claim) => claim.id === olderPost));
    await tx((q) => changeOwnPost(q, queueOwner, { action: 'requestRecheck', claimId: olderPost }));
    const after = await readAdminDashboard(0, queueOwner, sql);
    assert.equal(after.claims[0].id, olderPost);
    assert.ok(after.claims[0].recheckAt);
    assert.equal(after.nextOffset, 50);
    await pg.pool.query(
      `INSERT INTO creator_reward_members(user_id,tracking_code)
       SELECT 'new-applicant-'||n,'queue-fixture-'||n FROM generate_series(1,51) n`,
    );
    const globalQueue = await readAdminDashboard(0, null, sql);
    assert.ok(!globalQueue.members.some((member) => member.userId === queueOwner));
    assert.equal(globalQueue.claims[0].id, olderPost);
    assert.equal(globalQueue.claims[0].reviewAccount.trackingPath, after.members[0].trackingPath);
    assert.equal(globalQueue.claims[0].reviewAccount.platformEligible, true);
  });
});

test('failed wallet grant rolls back cohort admission and issue, then retries cleanly', async (t) => {
  const pg = await startDisposablePostgres('creator-grant-rollback');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  // Install claims first: even an out-of-order wallet rollout must never leave a phantom grant.
  await pg.pool.query(readFileSync('neon/migrations/112_creator_rewards_program.sql', 'utf8'));
  const tx = <T>(fn: (q: TransactionQueryExecutor) => Promise<T>) => withDbTransaction(fn, { pool: pg.pool });
  await tx((q) => registerMember(q, 'candidate'));
  await assert.rejects(
    tx((q) => admitPilotMember(q, 'candidate', 'reviewer')),
    /grant_creator_wallet_credit/,
  );
  const [unadmitted] = (
    await pg.pool.query("SELECT admitted_at,policy FROM creator_reward_members WHERE user_id='candidate'")
  ).rows;
  assert.equal(unadmitted.admitted_at, null);
  assert.equal(unadmitted.policy, null);
  assert.equal((await pg.pool.query('SELECT id FROM creator_reward_issues')).rowCount, 0);
  await pg.pool.query(readFileSync('neon/migrations/111_creator_wallet.sql', 'utf8'));
  await tx((q) => admitPilotMember(q, 'candidate', 'reviewer'));
  const member = (
    await pg.pool.query(
      "SELECT admitted_at,policy_version,policy FROM creator_reward_members WHERE user_id='candidate'",
    )
  ).rows[0];
  assert.ok(member.admitted_at);
  assert.equal(member.policy_version, member.policy.version);
  assert.equal(member.policy.lifetimeCents, 3000);
  const [lot] = (
    await pg.pool.query(
      "SELECT amount_cents, metadata->>'creator_expires_at' AS expires_at FROM app_receipts WHERE user_id='candidate'",
    )
  ).rows;
  assert.equal(lot.amount_cents, 300);
  const expected = new Date(member.admitted_at).getTime() + 14 * 86400000;
  assert.ok(Math.abs(new Date(lot.expires_at).getTime() - expected) < 2);
});

test('earlier posts require a qualifying review after admission, zero base rates keep view tiers, withdrawal preserves reward identity', async (t) => {
  const pg = await startDisposablePostgres('creator-history');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const file of [
    '111_creator_wallet.sql',
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + file, 'utf8'));
  const tx = <T>(fn: (q: TransactionQueryExecutor) => Promise<T>) => withDbTransaction(fn, { pool: pg.pool });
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
  const link = 'https://youtu.be/abcd1234XYZ';
  const post = (user: string, url: string, original: string | null = null) =>
    tx((q) => recordCreatorPost(q, user, parseCreatorPostUrl(url)!, 'From 0:12', evidence, original));
  const owner = 'first';
  const original = await post(owner, link);
  const review = (id: string, author: string, organicViews: number, disclosed: boolean) =>
    tx((q) =>
      reviewPilotPost(q, 'admin', {
        action: 'review',
        decision: 'approve',
        claimId: id,
        author,
        note: 'Reviewed original post',
        verifiedViews: 60000,
        disclosureVerified: disclosed,
        ownershipVerified: true,
        brandVerified: true,
        linkVerified: true,
        organicViews,
        organicEvidence: 'Creator analytics at review',
      }),
    );
  const total = async (userId: string) =>
    Number(
      (
        await pg.pool.query(
          'SELECT COALESCE(sum(amount_cents),0) AS sum FROM creator_reward_issues WHERE user_id=$1',
          [userId],
        )
      ).rows[0].sum,
    );
  await review(original, 'originalhandle', 2500, true);
  await tx((q) => admitPilotMember(q, owner, 'admin'));
  // The earlier editorial review and the admission may be only microseconds apart.
  await pg.pool.query(
    `WITH earlier AS (
      UPDATE creator_reward_reviews SET reviewed_at=date_trunc('milliseconds',reviewed_at)+interval '1 microsecond'
      WHERE post_id=$2 RETURNING reviewed_at
    )
    UPDATE creator_reward_members SET admitted_at=earlier.reviewed_at+interval '1 microsecond',
      policy=policy||'{"originalCents":0,"crosspostCents":0}'::jsonb FROM earlier WHERE user_id=$1`,
    [owner, original],
  );
  assert.equal(await total(owner), 300);
  await review(original, 'originalhandle', 2500, true);
  assert.equal(
    await total(owner),
    800,
    'identical figures still require a fresh dated review after admission',
  );
  await review(original, 'originalhandle', 2500, true);
  assert.equal(await total(owner), 800);
  const cross = await post(owner, 'https://instagram.com/reel/AbcDe4/', original);
  await review(cross, 'originalhandle', 10000, false);
  assert.equal(await total(owner), 800, 'a current view count alone cannot qualify even an eligible member');
  await review(cross, 'originalhandle', 10000, true);
  assert.equal(
    await total(owner),
    1000,
    'zero publication and crosspost rates allow the incremental $2 bonus',
  );
  assert.equal(
    (await pg.pool.query("SELECT id FROM creator_reward_issues WHERE kind IN ('publication','crosspost')"))
      .rowCount,
    0,
  );
  await tx((q) => changeOwnPost(q, owner, { action: 'withdraw', claimId: original }));
  const duplicate = await post('other', link + '?si=alias');
  await tx((q) => admitPilotMember(q, 'other', 'admin'));
  await assert.rejects(review(duplicate, 'newhandle', 50000, true), /déjà été qualifiée/);
  assert.equal(await total('other'), 300);
  const states = (
    await pg.pool.query('SELECT user_id,status FROM creator_reward_posts WHERE id=ANY($1) ORDER BY user_id', [
      [original, duplicate],
    ])
  ).rows;
  assert.deepEqual(states, [
    { user_id: owner, status: 'withdrawn' },
    { user_id: 'other', status: 'submitted' },
  ]);
});

test('all cohorts share the active global stop while earlier members keep their own rates and ceiling', async (t) => {
  const pg = await startDisposablePostgres('creator-budget-versions');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const file of [
    '111_creator_wallet.sql',
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + file, 'utf8'));
  const tx = <T>(fn: (q: TransactionQueryExecutor) => Promise<T>) => withDbTransaction(fn, { pool: pg.pool });
  const current = pilotV1;
  // Historical cohort had a larger budget, higher personal ceiling, and no welcome grant.
  // Leave precisely one current original award in the global budget after its first publication.
  const legacy = {
    ...current,
    version: 'historical-pilot',
    budgetCents: 50000,
    lifetimeCents: 40000,
    originalCents: current.budgetCents - current.welcomeCents - current.originalCents,
    welcomeCents: 0,
  };
  await tx(async (q) => {
    await registerMember(q, 'legacy');
    await q.query(
      "UPDATE creator_reward_members SET admitted_at=now(),admitted_by='admin',policy_version=$1,policy=$2::jsonb WHERE user_id='legacy'",
      [legacy.version, JSON.stringify(legacy)],
    );
    await registerMember(q, 'current');
    await admitPilotMember(q, 'current', 'admin');
  });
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
  for (const [user, id] of [
    ['legacy', 'abcdefgh123'],
    ['current', 'abcdefgh124'],
  ]) {
    const post = await tx((q) =>
      recordCreatorPost(
        q,
        user,
        parseCreatorPostUrl('https://youtu.be/' + id)!,
        'Shown in caption',
        evidence,
      ),
    );
    await tx((q) =>
      reviewPilotPost(q, 'admin', {
        action: 'review',
        decision: 'approve',
        claimId: post,
        author: user,
        note: '',
        verifiedViews: 50000,
        organicViews: 50000,
        organicEvidence: 'Creator analytics',
        ownershipVerified: true,
        brandVerified: true,
        disclosureVerified: true,
        linkVerified: true,
      }),
    );
  }
  const issues = (
    await pg.pool.query(
      'SELECT user_id,policy_version,kind,amount_cents FROM creator_reward_issues ORDER BY user_id,kind',
    )
  ).rows;
  assert.deepEqual(issues, [
    {
      user_id: 'current',
      policy_version: current.version,
      kind: 'publication',
      amount_cents: current.originalCents,
    },
    {
      user_id: 'current',
      policy_version: current.version,
      kind: 'welcome',
      amount_cents: current.welcomeCents,
    },
    {
      user_id: 'legacy',
      policy_version: legacy.version,
      kind: 'publication',
      amount_cents: legacy.originalCents,
    },
  ]);
  assert.equal(
    issues.reduce((total, row) => total + row.amount_cents, 0),
    current.budgetCents,
  );
});

test('default admission persists the selected catalog version and issues its configured welcome lot', async (t) => {
  const pg = await startDisposablePostgres('creator-active-policy');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const file of [
    '111_creator_wallet.sql',
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + file, 'utf8'));
  const userId = 'active-member';
  await withDbTransaction(
    async (tx) => {
      await registerMember(tx, userId);
      await admitCreator(tx, userId, 'admin');
      await admitCreator(tx, userId, 'admin');
    },
    { pool: pg.pool },
  );
  const { member, lots } = await readCreatorDashboard(userId, createQueryExecutor(pg.pool));
  assert.ok(member?.admittedAt);
  assert.deepEqual(member.policy, CREATOR_REWARD_POLICY);
  assert.equal(member.policyVersion, CREATOR_REWARD_POLICY.version);
  assert.equal(member.issuedCents, CREATOR_REWARD_POLICY.welcomeCents);
  assert.equal(lots.length, CREATOR_REWARD_POLICY.welcomeCents > 0 ? 1 : 0);
  if (lots.length) {
    assert.equal(lots[0].kind, 'welcome');
    assert.equal(lots[0].remainingCents, CREATOR_REWARD_POLICY.welcomeCents);
    const expected = new Date(member.admittedAt).getTime() + CREATOR_REWARD_POLICY.welcomeDays * 86400000;
    assert.equal(new Date(lots[0].expiresAt).getTime(), expected);
  }
  t.diagnostic('Active ' + member.policyVersion + '; welcome cents: ' + member.issuedCents);
});
