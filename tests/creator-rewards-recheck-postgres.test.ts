import assert from 'node:assert/strict';
import { createCipheriv, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runCreatorAction } from '../frontend/server/creator-rewards/submissions';
import { getDb } from '../frontend/src/lib/db';
import { CREATOR_REWARD_POLICY } from '../frontend/lib/creator-rewards-contract';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

test('a requested YouTube reading wakes only an eligible connected post and bounds retries', async (t) => {
  const pg = await startDisposablePostgres('creator-recheck');
  t.after(() => pg.cleanup());
  await createPaidGenerationTestSchema(pg.pool);
  for (const name of [
    '112_creator_rewards_program.sql',
    '113_creator_youtube_connections.sql',
    '114_creator_reward_verification.sql',
  ]) {
    await pg.pool.query(readFileSync('neon/migrations/' + name, 'utf8'));
  }
  const key = randomBytes(32);
  for (const [name, value] of Object.entries({
    DATABASE_URL: pg.databaseUrl,
    CREATOR_REWARDS_ENABLED: '1',
    CREATOR_REWARDS_AUTOMATION_ENABLED: '1',
    CREATOR_YOUTUBE_OAUTH_ENABLED: '1',
    CREATOR_YOUTUBE_OAUTH_CLIENT_ID: 'test',
    CREATOR_YOUTUBE_OAUTH_CLIENT_SECRET: 'fixture',
    CREATOR_YOUTUBE_OAUTH_REDIRECT_URI: 'https://test.example/api/creator-rewards/youtube/callback',
    CREATOR_YOUTUBE_TOKEN_KEY: key.toString('hex'),
  })) {
    const old = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (old === undefined) delete process.env[name];
      else process.env[name] = old;
    });
  }
  const pool = getDb();
  t.after(() => pool.end());
  const user = 'creator-request',
    channel = 'UC' + 'a'.repeat(22);
  await pg.pool.query(
    `INSERT INTO creator_reward_members(user_id,tracking_code,admitted_at,admitted_by,policy_version,policy)
    VALUES($1,'abcd',now(),'team',$2,$3)`,
    [user, CREATOR_REWARD_POLICY.version, CREATOR_REWARD_POLICY],
  );
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify([user, channel])));
  const encrypted = Buffer.concat([cipher.update('refresh'), cipher.final()]);
  await pg.pool.query(
    `INSERT INTO creator_youtube_connections(user_id,channel_id,connection_id,encrypted_token)
    VALUES($1,$2,$3,$4)`,
    [
      user,
      channel,
      randomUUID(),
      [
        'v1',
        iv.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        encrypted.toString('base64url'),
      ].join('.'),
    ],
  );
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    assert.equal(String(input), 'https://oauth2.googleapis.com/token');
    calls++;
    return Response.json({ error: 'temporarily_unavailable' }, { status: 503 });
  });
  const create = async (platform: string, status = 'verified') => {
    const id = randomUUID(),
      key = id.replace(/-/g, '').slice(0, 11);
    await pg.pool.query(
      `INSERT INTO creator_reward_posts(id,user_id,platform,post_key,canonical_url,proof_note,evidence,status,
      previously_qualified,verification_status,verification_checked_at,verification_next_at)
      VALUES($1,$2,$3,$4,$5,'','{}','approved',true,$6,now()-interval '2 hours',now()+interval '12 hours')`,
      [id, user, platform, platform + ':' + key, 'https://youtu.be/' + key, status],
    );
    return id;
  };
  const ask = (id: string) => runCreatorAction(user, { action: 'requestRecheck', claimId: id });
  const read = async (id: string) =>
    (await pg.pool.query('SELECT * FROM creator_reward_posts WHERE id=$1', [id])).rows[0];
  const id = await create('youtube');
  await ask(id);
  assert.equal(calls, 1);
  assert.equal((await read(id)).verification_reason, 'source_unavailable');
  assert.ok((await read(id)).recheck_at);
  await assert.rejects(ask(id), { code: 'recheck_pending', status: 409 });
  await pg.pool.query('UPDATE creator_reward_posts SET recheck_at=NULL WHERE id=$1', [id]);
  await assert.rejects(ask(id), { code: 'recheck_cooldown', status: 429 });
  await pg.pool.query("UPDATE creator_reward_posts SET submitted_at=now()-interval '31 days' WHERE id=$1", [
    id,
  ]);
  await assert.rejects(ask(id), { code: 'recheck_closed', status: 409 });
  const held = await create('youtube', 'needs_review'),
    instagram = await create('instagram');
  for (const manual of [held, instagram]) {
    const before = (await read(manual)).verification_next_at;
    await ask(manual);
    assert.ok((await read(manual)).recheck_at);
    assert.deepEqual((await read(manual)).verification_next_at, before);
  }
  const running = await create('youtube');
  await pg.pool.query(
    "UPDATE creator_reward_posts SET verification_lease=$2,verification_lease_until=now()+interval '5 minutes' WHERE id=$1",
    [running, randomUUID()],
  );
  await ask(running);
  assert.ok((await read(running)).verification_lease);
  const offline = await create('youtube');
  await pg.pool.query('DELETE FROM creator_youtube_connections');
  await ask(offline);
  assert.equal(calls, 1);
  assert.ok((await read(offline)).recheck_at);
});
