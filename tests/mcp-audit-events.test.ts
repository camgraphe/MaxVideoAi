import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import type { QueryExecutor } from '../frontend/src/lib/db';
import { recordMcpEvent } from '../frontend/src/server/agent-api/audit-events';

const migrationPath = join(process.cwd(), 'neon/migrations/29_mcp_audit_events.sql');

test('MCP audit storage uses an unclaimed Neon migration number', () => {
  const migrationNames = readdirSync(join(process.cwd(), 'neon/migrations'))
    .filter((name) => /^\d+_.+\.sql$/.test(name));
  const mcpMigrationName = migrationNames.find((name) => name.endsWith('_mcp_audit_events.sql'));
  assert.ok(mcpMigrationName);

  const migrationNumber = mcpMigrationName.slice(0, mcpMigrationName.indexOf('_'));
  const conflictingNames = migrationNames.filter(
    (name) => name !== mcpMigrationName && name.startsWith(`${migrationNumber}_`)
  );
  assert.deepEqual(conflictingNames, []);
});

test('MCP audit migration stores only coarse allowlisted event dimensions', () => {
  const migration = readFileSync(migrationPath, 'utf8');

  assert.match(migration, /CREATE TABLE IF NOT EXISTS mcp_audit_events/i);
  for (const column of [
    'event_type',
    'user_id',
    'oauth_client_id',
    'tool_name',
    'outcome',
    'surface',
    'engine_id',
    'error_code',
    'created_at',
  ]) {
    assert.match(migration, new RegExp(`\\b${column}\\b`, 'i'));
  }
  assert.doesNotMatch(migration, /\b(prompt|token|secret|reference_url|payment)\b/i);
});

test('recordMcpEvent inserts an allowlisted payload with positional parameters', async () => {
  let capturedSql = '';
  let capturedParams: ReadonlyArray<unknown> | undefined;
  const executor: QueryExecutor = {
    async query<TRecord>(sql, params) {
      capturedSql = sql;
      capturedParams = params;
      return [] as TRecord[];
    },
  };

  const recorded = await recordMcpEvent(
    {
      eventType: 'tool_discovery',
      userId: 'user-1',
      oauthClientId: 'client-1',
      tool: 'list_models',
      outcome: 'success',
      surface: 'video',
      engineId: null,
      errorCode: null,
    },
    { executor, ensureSchema: async () => undefined }
  );

  assert.equal(recorded, true);
  assert.match(capturedSql, /INSERT INTO mcp_audit_events/);
  assert.doesNotMatch(capturedSql, /RETURNING/);
  assert.deepEqual(capturedParams, [
    'tool_discovery',
    'user-1',
    'client-1',
    'list_models',
    'success',
    'video',
    null,
    null,
    null,
  ]);
});

test('audit rejects sensitive or unknown keys before querying', async () => {
  let queryCount = 0;
  const executor: QueryExecutor = {
    async query<TRecord>() {
      queryCount += 1;
      return [] as TRecord[];
    },
  };
  const base = {
    eventType: 'connection_initialized' as const,
    userId: 'user-1',
    oauthClientId: null,
    tool: null,
    outcome: 'success' as const,
    surface: null,
    engineId: null,
    errorCode: null,
  };

  for (const forbidden of [
    'prompt',
    'accessToken',
    'secret',
    'referenceUrl',
    'rawUrl',
    'email',
    'providerBody',
    'paymentMethod',
    'fraudSignal',
  ]) {
    const recorded = await recordMcpEvent(
      { ...base, [forbidden]: 'sensitive' } as typeof base,
      { executor, ensureSchema: async () => undefined }
    );
    assert.equal(recorded, false, forbidden);
  }
  assert.equal(queryCount, 0);
});

test('audit storage failures never change the caller result', async () => {
  const recorded = await recordMcpEvent(
    {
      eventType: 'connection_initialized',
      userId: 'user-1',
      oauthClientId: null,
      tool: null,
      outcome: 'success',
      surface: null,
      engineId: null,
      errorCode: null,
    },
    {
      ensureSchema: async () => {
        throw new Error('database unavailable');
      },
      executor: { async query<TRecord>() { return [] as TRecord[]; } },
    }
  );

  assert.equal(recorded, false);
});

test('runtime schema exports MCP schema bootstrap', () => {
  const schemaIndex = readFileSync(join(process.cwd(), 'frontend/src/lib/schema.ts'), 'utf8');
  assert.match(schemaIndex, /ensureMcpSchema/);
});

test('a diagnostic can join its exact audit event even when inserts interleave or logging fails', async () => {
  const input = {
    eventType: 'tool_call' as const, userId: 'user', oauthClientId: null, tool: 'compare_generation_prices',
    outcome: 'failure' as const, surface: 'video' as const, engineId: null, errorCode: 'PARAMETER_INVALID',
  };
  let queryCount = 0;
  const ids: string[] = [];
  const deps = {
    ensureSchema: async () => undefined,
    executor: { async query<T>(sql: string) {
      assert.match(sql, /RETURNING id::text/);
      queryCount++;
      const id = String(9007199254740993n + BigInt(queryCount));
      await Promise.resolve();
      return [{ id }] as T[];
    } },
  };
  const observed = await Promise.all([1, 2].map(() => recordMcpEvent(input, deps, id => {
    ids.push(id);
    throw new Error('logger unavailable');
  })));
  assert.deepEqual(observed, [true, true]);
  assert.deepEqual(ids.sort(), ['9007199254740994', '9007199254740995']);
  assert.equal(queryCount, 2);
});

test('only allowlisted diagnostics on failed tool calls enter the audit row', async () => {
  const calls: unknown[][] = [];
  const executor: QueryExecutor = { async query<T>(sql, params) {
    assert.match(sql,/diagnostic_code/);
    calls.push([...(params ?? [])]);
    return [] as T[];
  }};
  const event = {eventType:'tool_call',userId:'owner',oauthClientId:'chat',tool:'prepare_audio_generation',
    outcome:'failure',surface:null,engineId:null,errorCode:'PARAMETER_INVALID',diagnosticCode:'audio_mood'} as const;
  const deps = {executor,ensureSchema: async()=>undefined};
  assert.equal(await recordMcpEvent({...event,outcome:'success'},deps),false);
  assert.equal(await recordMcpEvent({...event,diagnosticCode:'PRIVATE' as 'audio_mood'},deps),false);
  assert.equal(await recordMcpEvent(event,deps),true);
  assert.equal(calls.length,1);
  assert.equal(calls[0][9],'audio_mood');
  const { MCP_DIAGNOSTIC_CODES } = await import('../frontend/src/server/agent-api/audit-diagnostics');
  const sql = readFileSync('neon/migrations/117_mcp_failure_diagnostic.sql','utf8');
  assert.deepEqual([...sql.matchAll(/'([a-z_]+)'/g)].map(match=>match[1]).slice(2),[...MCP_DIAGNOSTIC_CODES]);
});

test('missing audit column allows a legacy insert once, uncertain writes never replay', async () => {
  for (const code of ['42703','08006']) {
    const history: number[] = [];
    const ids: string[] = [];
    const executor: QueryExecutor = {async query<T>(_sql,params) {
      history.push(params?.length ?? 0);
      if (history.length === 1) throw Object.assign(new Error('database'),{code});
      return [{id:'19'}] as T[];
    }};
    const recorded = await recordMcpEvent({eventType:'tool_call',userId:'owner',oauthClientId:'chat',tool:'prepare_audio_generation',
      outcome:'failure',surface:null,engineId:null,errorCode:'PARAMETER_INVALID',diagnosticCode:'duration'},
      {executor,ensureSchema:async()=>undefined},id=>ids.push(id));
    assert.equal(recorded,code==='42703');
    assert.deepEqual(history,code==='42703'?[10,9]:[10]);
    assert.deepEqual(ids,code==='42703'?['19']:[]);
  }
});
