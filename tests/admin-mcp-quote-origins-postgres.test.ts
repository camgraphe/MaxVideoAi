import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { buildMcpGenerationItemsSql, buildMcpOutcomesSql } from '../frontend/server/admin-mcp-outcomes-queries';
import { loadAdminMcpOutcomes } from '../frontend/server/admin-mcp-outcomes';

test('MCP outcomes and recent generations use only owned OAuth quotes and disclose excluded origins', async t => {
  const database = await startDisposablePostgres('admin-mcp-quote-origins');
  t.after(() => database.cleanup());
  const { pool } = database;
  await pool.query(`
    CREATE TABLE mcp_audit_events (event_type text, user_id text, oauth_client_id text, outcome text, client_family text, created_at timestamptz);
    CREATE TABLE mcp_generation_quotes (user_id text, oauth_client_id text, job_id text, created_at timestamptz, auth_origin text);
    CREATE TABLE app_jobs (job_id text PRIMARY KEY, user_id text, surface text, engine_id text, engine_label text, status text, created_at timestamptz);
    CREATE TABLE profiles (id text PRIMARY KEY, created_at timestamptz, synced_from_supabase boolean);
    INSERT INTO profiles VALUES ('shared', '2026-06-01Z', true), ('oauth-only', '2026-06-01Z', true);
    INSERT INTO app_jobs
      SELECT id, CASE WHEN id = 'foreign-owner' THEN 'someone-else' ELSE 'shared' END,
             CASE WHEN id = 'studio' THEN 'image' ELSE 'video' END,
             'model', 'Model', 'completed', '2026-07-04Z'
      FROM unnest(ARRAY['real', 'studio', 'toolbox', 'unknown', 'malformed', 'foreign-owner']) id;
    INSERT INTO mcp_generation_quotes VALUES
      ('shared', 'codex', 'real', '2026-07-03Z', 'oauth'),
      ('shared', 'claude', 'real', '2026-07-05Z', 'studio-session'),
      ('shared', 'codex', 'studio', '2026-07-03Z', 'studio-session'),
      ('shared', 'codex', 'toolbox', '2026-07-03Z', 'toolbox-session'),
      ('shared', 'codex', 'unknown', '2026-07-03Z', NULL),
      ('shared', 'codex', 'malformed', '2026-07-03Z', 'legacy-unrecognized'),
      ('studio-only', 'codex', NULL, '2026-07-03Z', 'studio-session'),
      ('toolbox-only', 'codex', NULL, '2026-07-03Z', 'toolbox-session'),
      ('unknown-only', 'codex', NULL, '2026-07-03Z', NULL),
      ('oauth-only', 'codex', NULL, '2026-07-03Z', 'oauth'),
      ('shared', 'codex', 'foreign-owner', '2026-07-03Z', 'oauth'),
      ('future', 'codex', NULL, '2026-07-08Z', NULL);
  `);
  const range = { from: new Date('2026-07-01Z'), to: new Date('2026-07-08Z'), timeZone: 'UTC' as const, conversionWindowSeconds: 60 };
  const load = () => loadAdminMcpOutcomes(range, { configured: () => true, executor: {
    async query<T>(sql: string, values?: ReadonlyArray<unknown>): Promise<T[]> {
      return (await pool.query(sql, values ? [...values] : [])).rows as T[];
    },
  } });

  await t.test('aggregate and quote-based accounts exclude Studio, Toolbox and unknown origins', async () => {
    const result = await load();
    assert.deepEqual(result.totals, {
      accounts: 2, newSignups: 0, generators: 1, submitted: 1, videos: 1, failed: 0, pending: 0,
      imageGenerators: 0, imagesSubmitted: 0, images: 0, imageFailed: 0, imagePending: 0, audioGenerators: 0, audiosSubmitted: 0, audios: 0, audioFailed: 0, audioPending: 0,
    });
    assert.match(result.notices.join(' '), /Studio 3/);
    assert.match(result.notices.join(' '), /Outils 2/);
    assert.match(result.notices.join(' '), /Origine inconnue 3/);
    assert.match(result.notices.join(' '), /avant la fin de période/i);
  });

  await t.test('feed cannot select a newer Studio quote or a different job owner', async () => {
    const result = await load();
    assert.deepEqual(result.generations?.map(({ jobId }) => jobId), ['real']);
    assert.equal(result.clients.find(({ client }) => client === 'claude')?.videos, 0);
    assert.equal(result.clients.find(({ client }) => client === 'other')?.videos, 1);
    assert.equal((await pool.query('SELECT COUNT(*) FROM mcp_generation_quotes')).rows[0].count, '12');
  });

  await t.test('audio jobs use the same owner, client and cut-off rules, with mobile reported separately', async () => {
    await pool.query(`
      INSERT INTO app_jobs VALUES
        ('audio1','shared','audio','audio','Audio','completed','2026-07-07Z'),
        ('audio2','shared','audio','audio','Audio','failed','2026-07-06Z'),
        ('audio3','shared','audio','audio','Audio','running','2026-07-05Z'),
        ('mobile','shared','audio','audio','Audio','completed','2026-07-04Z');
      INSERT INTO mcp_generation_quotes
        SELECT user_id,'codex',job_id,created_at,CASE WHEN job_id='mobile' THEN 'mobile-session' ELSE 'oauth' END
        FROM app_jobs WHERE surface='audio'`);
    const result = await load();
    assert.equal(result.totals?.audios, 1);
    assert.equal(result.totals?.audioGenerators, 1);
    assert.equal(result.totals?.audiosSubmitted, 3);
    assert.equal(result.totals?.audioPending, 1);
    assert.equal(result.totals?.audioFailed, 1);
    assert.deepEqual(result.generations?.map(row => row.jobId), ['audio1','audio2','audio3','real']);
    assert.match(result.notices.join(' '), /App 1 · Origine inconnue 3/);
  });

  await t.test('attribution uses the best evidence at each instant without rescanning history per job', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        CREATE TEMP TABLE mcp_funnel_events (
          event_type text, user_id text, oauth_client_id text, acquisition_client text, occurred_at timestamptz
        );
        INSERT INTO mcp_funnel_events VALUES
          ('oauth_connection_completed','timed','app','chatgpt','2026-07-02Z'),
          ('oauth_connection_completed','timed','app','codex','2026-07-04Z');
        INSERT INTO mcp_audit_events VALUES
          ('connection_initialized','another','app','success','glama','2026-06-01Z'),
          ('connection_initialized','timed','elsewhere','success','glama','2026-06-01Z'),
          ('connection_initialized','timed','app','success','codex','2026-07-03Z'),
          ('connection_initialized','timed','app','success','claude','2026-07-03Z'),
          ('connection_initialized','timed','app','failure','chatgpt','2026-07-04Z'),
          ('connection_initialized','timed','app','success','codex','2026-07-05Z'),
          ('connection_initialized','timed','app','success','chatgpt','2026-07-07Z'),
          ('connection_initialized','timed','app','success','glama','2026-07-08Z');
        INSERT INTO mcp_audit_events
          SELECT 'connection_initialized','timed','app','success','codex',
                 timestamptz '2026-07-05Z' + n * interval '1 second'
            FROM generate_series(1, 2000) n;
        INSERT INTO app_jobs
          SELECT 'observed-' || n, 'timed', 'audio', 'model', 'Model', 'completed',
                 timestamptz '2026-07-01Z' + (n-1) * interval '1 day'
            FROM generate_series(1, 7) n;
        INSERT INTO mcp_generation_quotes
          SELECT user_id,'app',job_id,created_at,'oauth' FROM app_jobs WHERE user_id='timed';
      `);
      const relations = { audit: true, jobs: true, profiles: true, quotes: true, clientFamily: true, quoteAuthOrigin: true, funnel: true };
      const auth = { profiles: [], clients: [{ oauth_client_id: 'app', family: 'n8n' }] };
      const params = [range.from, range.to, JSON.stringify(auth)];
      const feedSql = buildMcpGenerationItemsSql(relations);
      const totalsSql = buildMcpOutcomesSql(relations);
      const feed = await client.query(feedSql, [...params, 100]);
      const rows = feed.rows.filter(row => row.job_id.startsWith('observed-'));
      assert.deepEqual(rows.map(row => row.client), ['chatgpt', 'codex', 'codex', 'claude', 'claude', 'chatgpt', 'n8n']);
      const totals = await client.query(totalsSql, params);
      for (const [family, expected] of [['chatgpt', 2], ['codex', 2], ['claude', 2], ['n8n', 1]] as const) {
        assert.equal(Number(totals.rows.find(row => row.client === family)?.audios), expected, family);
      }
      for (const [name, sql, args] of [['recent', feedSql, [...params, 100]], ['totals', totalsSql, params]] as const) {
        const plan = await client.query('EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF) ' + sql, [...args]);
        type Node = { 'Relation Name'?: string; 'Actual Loops': number; Plans?: Node[] };
        function checkScans(node: Node) {
          if (node['Relation Name'] === 'mcp_audit_events') {
            assert.ok(node['Actual Loops'] <= 1, name + ' reads the audit log per fact');
          }
          node.Plans?.forEach(checkScans);
        }
        checkScans(plan.rows[0]['QUERY PLAN'][0].Plan);
      }
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  await t.test('a schema without quote origin reports unavailable rather than historical MCP zeros', async () => {
    await pool.query('ALTER TABLE mcp_generation_quotes DROP COLUMN auth_origin');
    const result = await load();
    assert.equal(result.totals, null);
    assert.equal(result.generations, null);
    assert.match(result.notices.join(' '), /origine des devis indisponible/i);
  });
});
