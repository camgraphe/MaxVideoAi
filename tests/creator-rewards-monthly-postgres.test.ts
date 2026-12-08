import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createQueryExecutor, withDbTransaction } from '../frontend/src/lib/db';
import { CREATOR_REWARD_POLICY } from '../frontend/lib/creator-rewards-contract';
import { admitCreator, applyPostRewards } from '../frontend/server/creator-rewards/awards';
import { parseCreatorAction } from '../frontend/server/creator-rewards/input';
import { inspectCreatorPost, parseCreatorPostUrl } from '../frontend/server/creator-rewards/evidence';
import { registerMember, recordCreatorPost } from '../frontend/server/creator-rewards/submissions';
import { readCreatorDashboard } from '../frontend/server/creator-rewards/reads';
import { startDisposablePostgres, createPaidGenerationTestSchema } from './helpers/disposable-postgres';

test('URL-only submission and one-click rechecks need no creator note', () => {
  const postUrl = 'https://www.instagram.com/reel/qa1234/';
  const submit = parseCreatorAction({ action: 'submit', postUrl });
  assert.equal(submit.action, 'submit');
  assert.equal(
    parseCreatorAction({ action: 'requestRecheck', claimId: '01234567-89ab-cdef-0123-456789abcdef' }).action,
    'requestRecheck',
  );
  assert.throws(() => parseCreatorAction({ action: 'submit', postUrl, proofNote: 1 }));
});

test('one slot per paid publication in its UTC submission month, including crossposts and zero base', async (t) => {
  const pg = await startDisposablePostgres('creator-slots');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const name of [
    '111_creator_wallet.sql',
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ])
    await pg.pool.query(readFileSync('neon/migrations/' + name, 'utf8'));
  const sql = createQueryExecutor(pg.pool);
  const scope = { pool: pg.pool };
  const userId = 'monthly-creator';
  const policy = {
    ...CREATOR_REWARD_POLICY,
    monthlyPostLimit: 1,
    lifetimeCents: 50000,
    budgetCents: 50000,
    originalCents: 200,
    crosspostCents: 50,
    welcomeCents: 0,
    observationDays: 365,
    eligiblePlatforms: ['instagram', 'youtube'],
    viewTiers: [
      { minViews: 2000, bonusCents: 500 },
      { minViews: 10000, bonusCents: 700 },
    ],
  };
  await withDbTransaction(async (tx) => {
    await registerMember(tx, userId);
    await admitCreator(tx, userId, 'tester', policy);
  }, scope);
  const evidence = await inspectCreatorPost('https://www.instagram.com/reel/qa1234/');
  async function submit(url: string) {
    return withDbTransaction(
      (tx) => recordCreatorPost(tx, userId, parseCreatorPostUrl(url)!, '', evidence),
      scope,
    );
  }
  const earlier = await submit('https://www.instagram.com/reel/slot0000/');
  const repost = await submit('https://www.youtube.com/shorts/abcdefghijk');
  const other = await submit('https://www.instagram.com/reel/slot0001/');
  await pg.pool.query(
    "UPDATE creator_reward_posts SET submitted_at=(date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 second' WHERE id=$1",
    [earlier],
  );
  const blocked = await submit('https://www.instagram.com/reel/slot0002/');
  const dates = await pg.pool.query<{ id: string; submitted_at: Date }>(
    'SELECT id,submitted_at FROM creator_reward_posts',
  );
  const when = (id: string) => dates.rows.find((row) => row.id === id)!.submitted_at;
  const pay = (postId: string, workId: string, views: number, rates = policy) =>
    withDbTransaction(
      (tx) =>
        applyPostRewards(tx, rates, policy, {
          userId,
          postId,
          workId,
          platform: postId === repost ? 'youtube' : 'instagram',
          views,
          at: new Date(),
          submittedAt: when(workId),
        }),
      scope,
    );
  await pay(earlier, earlier, 0);
  await Promise.all([pay(repost, earlier, 100), pay(other, other, 0)]);
  const issued = (id: string) =>
    pg.pool
      .query<{
        total: number;
      }>('SELECT COALESCE(SUM(amount_cents),0)::int AS total FROM creator_reward_issues WHERE post_id=$1', [id])
      .then((x) => x.rows[0].total);
  const crossWon = (await issued(repost)) === 50;
  assert.equal(await issued(earlier), 200);
  assert.equal(await issued(other), crossWon ? 0 : 200);
  assert.equal((await readCreatorDashboard(userId, sql)).member?.monthlyUsage.used, 1);
  const funded = crossWon ? repost : other,
    work = crossWon ? earlier : other;
  const before = await issued(funded);
  await Promise.all([pay(funded, work, 2000), pay(funded, work, 2000)]);
  await pay(funded, work, 10000);
  assert.equal(await issued(funded), before + 700);
  assert.equal((await readCreatorDashboard(userId, sql)).member?.monthlyUsage.used, 1);
  await pay(blocked, blocked, 10000, { ...policy, originalCents: 0 });
  assert.equal(await issued(blocked), 0);
});
