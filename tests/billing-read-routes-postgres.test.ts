import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { missingDisposablePostgresCommand, startDisposablePostgres } from './helpers/disposable-postgres';

const fixtureUser = '00000000-0000-4000-8000-000000000091';
const otherUser = '00000000-0000-4000-8000-000000000092';
const requireFrontend = createRequire(resolve('frontend/package.json'));

test('Billing GETs read only the authenticated ledger and expose database failures', { timeout: 60_000 }, async (t) => {
  const missing = missingDisposablePostgresCommand();
  if (missing) return t.skip(`${missing} is unavailable`);
  const pg = await startDisposablePostgres('billing-read-routes');
  const folder = mkdtempSync(join(tmpdir(), 'billing-get-bundle-'));
  const previousUrl = process.env.DATABASE_URL;
  const fixture = { userId: fixtureUser as string | null, statements: [] as string[], stripeLookups: [] as string[], stripeInvoiceLookups: [] as Array<{ id: string; merchant: string }> };
  const globals = globalThis as typeof globalThis & { __billingReadFixture?: typeof fixture };
  globals.__billingReadFixture = fixture;
  let closeDb: (() => Promise<void>) | undefined;
  t.after(async () => {
    await closeDb?.();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    delete globals.__billingReadFixture;
    rmSync(folder, { recursive: true, force: true });
    await pg.cleanup();
  });
  await pg.pool.query('CREATE TABLE profiles (id uuid PRIMARY KEY, preferred_currency text)');
  const boot = spawnSync('frontend/node_modules/.bin/tsx', [
    '--tsconfig', 'frontend/tsconfig.json', 'scripts/bootstrap-application-schema.ts', '--allow-local-postgres-test',
  ], { env: { PATH: process.env.PATH, NODE_ENV: 'test', APPLICATION_DATABASE_URL: pg.databaseUrl }, encoding: 'utf8' });
  assert.equal(boot.status, 0, boot.stderr);
  await pg.pool.query('INSERT INTO profiles (id, preferred_currency) VALUES ($1, $2), ($3, $4)', [fixtureUser, 'eur', otherUser, 'gbp']);
  await pg.pool.query(`INSERT INTO app_receipts (user_id,type,amount_cents,currency,description,stripe_hosted_invoice_url,stripe_receipt_url) VALUES
    ($1,'topup',2500,'USD','Own top-up','https://example.com/invoice','https://example.com/receipt'),
    ($1,'charge',125,'USD','Own render',NULL,NULL),
    ($1,'refund',25,'USD','Own refund',NULL,NULL),
    ($2,'topup',99999,'GBP','Other private receipt',NULL,NULL)`, [fixtureUser, otherUser]);
  await pg.pool.query("UPDATE app_receipts SET original_amount_cents=2682, original_currency='EUR', metadata='{\"pricing_audit_snapshot\":{\"private\":true}}' WHERE description='Own top-up'");
  const dbPath = resolve('frontend/src/lib/db.ts');
  const output = join(folder, 'routes.cjs');
  await build({
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
      export { GET as getCurrency } from './frontend/app/api/me/currency/route';
      export { GET as getReceipts } from './frontend/app/api/receipts/route';
      export { getDb } from '@/lib/db';
      export { getUserPreferredCurrency } from '@/lib/currency';
      export { getWalletBalancesByCurrency } from '@/lib/wallet';` },
    outfile: output, bundle: true, platform: 'node', format: 'cjs', packages: 'external', tsconfig: 'frontend/tsconfig.json',
    plugins: [{ name: 'billing-route-local-fixture', setup(builder) {
      const mocks: Record<string, string> = {
        '@/lib/supabase-ssr': `export async function getRouteAuthContext(){return {userId:globalThis.__billingReadFixture.userId};}`,
        '@/lib/db': `export * from ${JSON.stringify(dbPath)}; import * as real from ${JSON.stringify(dbPath)};
          export async function query(text, params){globalThis.__billingReadFixture.statements.push(text);return real.query(text,params);}`,
        '@/lib/env': `export const ENV = { STRIPE_SECRET_KEY: 'sk_live_receipt_fixture', STRIPE_ES_SECRET_KEY: 'sk_live_receipt_fixture_es' };`,
        stripe: `export default class Stripe {
          constructor(key) { this.merchant = key.endsWith('_es') ? 'es' : 'fr'; }
          paymentIntents = { retrieve: async (id) => {
            globalThis.__billingReadFixture.stripeLookups.push(id);
            if (id.startsWith('pi_test_')) throw { code: 'resource_missing', statusCode: 404 };
            return { id, latest_charge: { id: 'ch_current', receipt_url: 'https://example.com/current-receipt' } };
          } };
          invoices = { retrieve: async (id) => {
            globalThis.__billingReadFixture.stripeInvoiceLookups.push({ id, merchant: this.merchant });
            return { id, hosted_invoice_url: 'https://example.com/' + this.merchant + '/' + id };
          } };
          charges = { retrieve: async (id) => ({ id, receipt_url: 'https://example.com/current-receipt' }) };
        }`,
      };
      builder.onResolve({ filter: /.*/ }, args => args.path in mocks && (args.path !== '@/lib/env' || args.importer.endsWith('/api/receipts/route.ts')) ? { path: args.path, namespace: 'fixture' }
        : /^(next\/server|stripe|pg)$/.test(args.path) ? { path: requireFrontend.resolve(args.path), external: true } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: mocks[args.path], loader: 'ts', resolveDir: process.cwd() }));
    } }],
  });
  const routes = requireFrontend(output) as {
    getCurrency(req: Request): Promise<Response>; getReceipts(req: Request): Promise<Response>;
    getDb(): { end(): Promise<void>; query(text: string): Promise<{ rows: Array<Record<string, string>> }> };
    getUserPreferredCurrency(userId: string): Promise<string | null>;
    getWalletBalancesByCurrency(userId: string): Promise<unknown[]>;
  };
  const readonlyUrl = new URL(pg.databaseUrl);
  readonlyUrl.searchParams.set('options', '-c default_transaction_read_only=on');
  process.env.DATABASE_URL = readonlyUrl.toString();
  closeDb = () => routes.getDb().end();
  assert.equal((await routes.getDb().query('SHOW default_transaction_read_only')).rows[0].default_transaction_read_only, 'on');

  await t.test('unauthenticated requests do not touch the database', async () => {
    fixture.userId = null;
    for (const read of [routes.getCurrency, routes.getReceipts]) {
      fixture.statements.length = 0;
      assert.equal((await read(new Request('http://localhost/api/read'))).status, 401);
      assert.deepEqual(fixture.statements, []);
    }
    fixture.userId = fixtureUser;
  });
  await t.test('currency and balances preserve exact account values with only SELECTs', async () => {
    fixture.userId = fixtureUser;
    fixture.statements.length = 0;
    const response = await routes.getCurrency(new Request('http://localhost/api/me/currency'));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.currency, 'EUR');
    assert.deepEqual(data.balances, [{ currency: 'USD', balanceCents: 2400 }]);
    assert.equal(data.locked, true);
    assert.equal(fixture.statements.length, 2);
    assert.ok(fixture.statements.every(sql => /^\s*SELECT\b/i.test(sql)));
  });
  await t.test('retired preferences resolve an enabled currency without rewriting historical balances or profiles', async () => {
    fixture.userId = otherUser;
    for (const preferred of ['gbp', 'chf']) {
      await pg.pool.query('UPDATE profiles SET preferred_currency = $2 WHERE id = $1', [otherUser, preferred]);
      for (const [country, expected] of [['GB', 'EUR'], ['US', 'USD']]) {
        fixture.statements.length = 0;
        const response = await routes.getCurrency(new Request('http://localhost/api/me/currency', {
          headers: { 'x-vercel-ip-country': country },
        }));
        const data = await response.json();
        assert.equal(response.status, 200);
        assert.deepEqual(data.enabled, ['EUR', 'USD']);
        assert.equal(data.currency, expected);
        assert.equal(data.locked, false);
        assert.deepEqual(data.balances, [{ currency: 'GBP', balanceCents: 99999 }]);
        assert.equal(fixture.statements.length, 2);
        assert.ok(fixture.statements.every(sql => /^\s*SELECT\b/i.test(sql)));
        assert.equal((await pg.pool.query('SELECT preferred_currency FROM profiles WHERE id = $1', [otherUser])).rows[0].preferred_currency, preferred);
      }
    }
    fixture.userId = fixtureUser;
  });
  await t.test('receipts keep pagination, original cents and stored invoice precedence', async () => {
    fixture.statements.length = 0;
    const first = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=2'));
    assert.equal(first.status, 200);
    const data = await first.json();
    assert.deepEqual(data.receipts.map((row: { amount_cents: number }) => row.amount_cents), [25, 125]);
    assert.ok(data.nextCursor);
    const second = await routes.getReceipts(new Request(`http://localhost/api/receipts?limit=2&cursor=${data.nextCursor}`));
    const next = await second.json();
    assert.equal(next.receipts.length, 1);
    assert.equal(next.receipts[0].description, 'Own top-up');
    assert.equal(next.receipts[0].payment_amount_cents, 2682);
    assert.equal(next.receipts[0].payment_currency, 'EUR');
    assert.equal(next.receipts[0].metadata, undefined);
    assert.equal(next.receipts[0].pricing_snapshot, undefined);
    assert.equal(next.receipts[0].document_type, 'invoice');
    assert.equal(next.receipts[0].document_url, 'https://example.com/invoice');
    assert.equal(next.nextCursor, null);
    assert.equal(fixture.statements.length, 2);
    assert.ok(fixture.statements.every(sql => /^\s*SELECT\b/i.test(sql)));
  });
  await t.test('document scope returns top-ups without wallet charges hiding them', async () => {
    fixture.statements.length = 0;
    const response = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=25&scope=documents'));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.receipts.map((row: { type: string }) => row.type), ['topup']);
    assert.equal(data.receipts[0].description, 'Own top-up');
    assert.equal(data.receipts[0].document_type, 'invoice');
    assert.equal(fixture.statements.length, 1);
    assert.match(fixture.statements[0], /type = 'topup'/);
    assert.match(fixture.statements[0], /stripe_invoice_id IS NOT NULL/);
  });
  await t.test('checkout return finds only the authenticated top-up for the requested session', async sub => {
    await pg.pool.query(`INSERT INTO app_receipts
      (user_id,type,amount_cents,currency,description,stripe_checkout_session_id,stripe_payment_intent_id,metadata) VALUES
      ($1,'topup',1250,'USD','Exact recharge','cs_live_exactRecharge','pi_exact_recharge','{}'),
      ($1,'topup',1900,'USD','Legacy recharge',NULL,NULL,'{"session_id":"cs_live_legacyRecharge"}'),
      ($1,'refund',1250,'USD','Unrelated credit',NULL,NULL,'{"sessionId":"cs_live_exactRecharge"}'),
      ($2,'topup',2300,'USD','Someone else’s recharge','cs_live_otherRecharge',NULL,'{}')`, [fixtureUser, otherUser]);
    sub.after(async () => {
      await pg.pool.query(`DELETE FROM app_receipts WHERE description IN
        ('Exact recharge', 'Legacy recharge', 'Unrelated credit', 'Someone else’s recharge')`);
    });
    const fetchForSession = (id: string) => routes.getReceipts(new Request(`http://localhost/api/receipts?checkoutSessionId=${encodeURIComponent(id)}`));
    fixture.stripeLookups.length = 0;
    const exact = await (await fetchForSession('cs_live_exactRecharge')).json();
    assert.deepEqual(exact.receipts.map((row: { amount_cents: number }) => row.amount_cents), [1250]);
    const legacy = await (await fetchForSession('cs_live_legacyRecharge')).json();
    assert.deepEqual(legacy.receipts.map((row: { amount_cents: number }) => row.amount_cents), [1900]);
    const other = await (await fetchForSession('cs_live_otherRecharge')).json();
    assert.deepEqual(other.receipts, []);
    assert.equal((await fetchForSession('invalid')).status, 400);
    assert.deepEqual(fixture.stripeLookups, [], 'a ledger match must not wait for a Stripe document lookup');
  });
  await t.test('unknown receipt scopes are rejected before database access', async () => {
    fixture.statements.length = 0;
    const response = await routes.getReceipts(new Request('http://localhost/api/receipts?scope=private'));
    assert.equal(response.status, 400);
    assert.deepEqual(fixture.statements, []);
  });
  await t.test('live document reads skip historical test sessions without hiding live documents or rewriting the ledger', async () => {
    const camelMetadata = JSON.stringify({ sessionId: 'cs_test_historical_camel' });
    const snakeMetadata = JSON.stringify({ session_id: 'cs_test_historical_snake' });
    await pg.pool.query(`INSERT INTO app_receipts
      (user_id,type,amount_cents,currency,description,stripe_payment_intent_id,stripe_checkout_session_id,stripe_receipt_url,metadata) VALUES
      ($1,'topup',2500,'USD','Legacy camel test','pi_test_camel',NULL,NULL,$2),
      ($1,'topup',2500,'USD','Legacy snake test','pi_test_snake',NULL,NULL,$3),
      ($1,'topup',2500,'USD','Canonical test','pi_test_canonical','cs_test_canonical',NULL,'{}'),
      ($1,'topup',1000,'USD','Canonical live','pi_current','cs_live_current',NULL,$2),
      ($1,'topup',1000,'USD','Unknown legacy mode','pi_legacy',NULL,NULL,'{}'),
      ($1,'topup',1000,'USD','Cached test receipt','pi_test_cached',NULL,'https://example.com/cached-receipt',$2)`,
    [fixtureUser, camelMetadata, snakeMetadata]);
    const before = (await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows;
    fixture.stripeLookups.length = 0;
    fixture.statements.length = 0;
    for (let visit = 0; visit < 2; visit++) {
      const response = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=100&scope=documents'));
      assert.equal(response.status, 200);
      const data = await response.json();
      const find = (description: string) => data.receipts.find((row: { description: string }) => row.description === description);
      for (const description of ['Legacy camel test', 'Legacy snake test', 'Canonical test']) {
        assert.equal(find(description).document_url, null);
        assert.equal(find(description).amount_cents, 2500);
        assert.equal(find(description).metadata, undefined);
      }
      assert.equal(find('Canonical live').document_url, 'https://example.com/current-receipt');
      assert.equal(find('Unknown legacy mode').document_url, 'https://example.com/current-receipt');
      assert.equal(find('Cached test receipt').document_url, 'https://example.com/cached-receipt');
    }
    assert.ok(fixture.stripeLookups.every(id => !id.startsWith('pi_test_')), 'test objects must not be requested with the live key');
    assert.ok(fixture.stripeLookups.includes('pi_current'), 'the canonical live session takes precedence over legacy metadata');
    assert.ok(fixture.stripeLookups.includes('pi_legacy'), 'unknown mode must not suppress legitimate historical receipts');
    assert.deepEqual((await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows, before);
    assert.ok(fixture.statements.every(sql => /^\s*SELECT\b/i.test(sql)));
  });
  await t.test('invoice lookups use the stored merchant and mode of each receipt', async sub => {
    await pg.pool.query(`INSERT INTO app_receipts
      (user_id,type,amount_cents,currency,description,stripe_invoice_id,metadata) VALUES
      ($1,'topup',1000,'USD','FR invoice fixture','in_fixture_fr','{}'),
      ($1,'topup',1200,'USD','ES invoice fixture','in_fixture_es','{"stripe_merchant":"es","stripe_livemode":true}'),
      ($1,'topup',1200,'USD','ES sandbox fixture','in_fixture_es_test','{"stripe_merchant":"es","stripe_livemode":false}'),
      ($1,'topup',1200,'USD','Unknown merchant fixture','in_fixture_unknown','{"stripe_merchant":"unknown"}')`,
    [fixtureUser]);
    sub.after(async () => {
      await pg.pool.query("DELETE FROM app_receipts WHERE stripe_invoice_id LIKE 'in_fixture_%'");
    });
    fixture.stripeInvoiceLookups.length = 0;
    const response = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=100&scope=documents'));
    assert.equal(response.status, 200);
    const data = await response.json();
    const document = (description: string) => data.receipts.find((row: { description: string }) =>
      row.description === description)?.document_url;
    assert.equal(document('FR invoice fixture'), 'https://example.com/fr/in_fixture_fr');
    assert.equal(document('ES invoice fixture'), 'https://example.com/es/in_fixture_es');
    assert.equal(document('ES sandbox fixture'), null);
    assert.equal(document('Unknown merchant fixture'), null);
    assert.deepEqual(fixture.stripeInvoiceLookups.sort((a, b) => a.merchant.localeCompare(b.merchant)), [
      { id: 'in_fixture_es', merchant: 'es' },
      { id: 'in_fixture_fr', merchant: 'fr' },
    ]);
  });
  await t.test('historical rejected reference links explain recovery without rewriting receipts', async () => {
    await pg.pool.query(`INSERT INTO app_jobs (job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,settings_snapshot)
      VALUES ('veo-link-refusal',$1,'veo-3-1-lite','Veo Lite',6,'private prompt','',$2::jsonb)`,
    [fixtureUser, JSON.stringify({ submissionFailure: { code: 'IMAGE_HOST_NOT_ALLOWED' } })]);
    await pg.pool.query(`INSERT INTO app_receipts (user_id,type,amount_cents,currency,description,job_id)
      VALUES ($1,'refund',24,'USD','Refund Google Veo 3.1 Lite - 6s - MaxVideoAI could not complete this render.','veo-link-refusal')`, [fixtureUser]);
    const before = (await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows;
    fixture.statements.length = 0;
    const response = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=100'));
    assert.equal(response.status, 200);
    const data = await response.json();
    const row = data.receipts.find((receipt: { job_id: string }) => receipt.job_id === 'veo-link-refusal');
    assert.match(row.description, /reference link.*import/i);
    assert.equal(row.amount_cents, 24);
    assert.equal(fixture.statements.length, 1);
    assert.doesNotMatch(JSON.stringify(data), /submissionFailure|IMAGE_HOST_NOT_ALLOWED|private prompt/);
    assert.deepEqual((await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows, before);
  });
  await t.test('historical output refusals are projected without rewriting the ledger or reading another owner', async () => {
    const snapshot = { providerFailure: { provider: 'byteplus_modelark', providerErrorCode: 'OutputAudioSensitiveContentDetected', failureCode: 'seedance_reference_media_blocked' } };
    await pg.pool.query(`INSERT INTO app_jobs (job_id,user_id,engine_id,engine_label,duration_sec,prompt,thumb_url,settings_snapshot)
      VALUES ('audio-refusal',$1,'seedance-2-0-fast','Seedance 2.0 Fast',5,'private prompt','', $3::jsonb),
             ('other-audio-refusal',$2,'seedance-2-0-fast','Seedance 2.0 Fast',5,'other private prompt','', $3::jsonb)`,
    [fixtureUser, otherUser, JSON.stringify(snapshot)]);
    await pg.pool.query(`INSERT INTO app_receipts (user_id,type,amount_cents,currency,description,job_id) VALUES
      ($1,'refund',40,'USD','Refund Seedance 2.0 Fast - 5s - Reference media was blocked by Seedance safety checks.','audio-refusal'),
      ($1,'refund',50,'USD','Refund Wan 3 Prime - 5s - Green net check rejected image (output)','wan-refusal'),
      ($1,'refund',60,'USD','Refund Seedance 2.0 Fast - 5s - Render could not be completed.','other-audio-refusal')`, [fixtureUser]);
    const before = (await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows;
    fixture.statements.length = 0;
    const response = await routes.getReceipts(new Request('http://localhost/api/receipts?limit=100'));
    assert.equal(response.status, 200);
    const data = await response.json();
    const ownAudio = data.receipts.find((row: { job_id: string }) => row.job_id === 'audio-refusal');
    assert.match(ownAudio.description, /generated audio.*blocked/i);
    assert.doesNotMatch(ownAudio.description, /reference media/i);
    assert.equal(ownAudio.amount_cents, 40);
    const wan = data.receipts.find((row: { job_id: string }) => row.job_id === 'wan-refusal');
    assert.match(wan.description, /generated image.*blocked/i);
    assert.doesNotMatch(wan.description, /Green net/i);
    const otherOwnerReason = data.receipts.find((row: { job_id: string }) => row.job_id === 'other-audio-refusal').description;
    assert.match(otherOwnerReason, /could not complete this render/i);
    assert.doesNotMatch(otherOwnerReason, /generated audio|reference media/i);
    assert.doesNotMatch(JSON.stringify(data), /providerErrorCode|providerFailure|settings_snapshot|private prompt/);
    assert.deepEqual((await pg.pool.query('SELECT * FROM app_receipts ORDER BY id')).rows, before);
    assert.equal(fixture.statements.length, 1);
    assert.ok(fixture.statements.every(sql => /^\s*SELECT\b/i.test(sql)));
  });
  await t.test('a configured database failure is never a successful empty ledger or currency fallback', async () => {
    for (const table of ['profiles', 'app_receipts']) {
      await pg.pool.query(`ALTER TABLE ${table} RENAME TO temporarily_unavailable`);
      try {
        const readers = table === 'profiles' ? [routes.getCurrency] : [routes.getCurrency, routes.getReceipts];
        for (const read of readers) {
          const response = await read(new Request('http://localhost/api/read'));
          assert.equal(response.status, 503, table);
          const data = await response.json();
          assert.equal(data.ok, false);
          assert.equal(typeof data.error, 'string');
          assert.equal(data.mock, undefined);
        }
        if (table === 'profiles') assert.equal(await routes.getUserPreferredCurrency(fixtureUser), null);
        else assert.deepEqual(await routes.getWalletBalancesByCurrency(fixtureUser), []);
      } finally { await pg.pool.query(`ALTER TABLE temporarily_unavailable RENAME TO ${table}`); }
    }
  });
  await t.test('intentional unconfigured local responses stay distinct', async () => {
    delete process.env.DATABASE_URL;
    assert.equal((await routes.getCurrency(new Request('http://localhost/api/read'))).status, 503);
    const response = await routes.getReceipts(new Request('http://localhost/api/read'));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, receipts: [], nextCursor: null, mock: true });
    process.env.DATABASE_URL = readonlyUrl.toString();
  });
});
