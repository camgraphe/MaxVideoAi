import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getDb } from '../frontend/src/lib/db';
import { normalizeScribeTranscript } from '../frontend/src/lib/subtitles/document';
import { createAgentCreatorToolsService } from '../frontend/src/server/agent-api/creator-tools';
import { registerCreatorTools } from '../frontend/src/server/mcp/tools/creator-tools';
import { subtitleRepository } from '../frontend/src/server/subtitles/repository';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

test('completed transcription remains readable and exportable by its owned job ID with purchases closed', async t => {
  const pg = await startDisposablePostgres('subtitle-recovery');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  });
  await createPaidGenerationTestSchema(pg.pool);
  for (const migration of ['70_subtitle_documents', '73_subtitle_operations']) {
    await pg.pool.query(readFileSync(`neon/migrations/${migration}.sql`, 'utf8'));
  }
  const actor = { userId: 'owner', clientId: 'client', authMethod: 'oauth' as const, emailVerified: true };
  const operationId = 'c49abf10-9798-4f77-af39-6c8ce1e5348f';
  const jobId = `subtitle_${operationId}`;
  const doc = normalizeScribeTranscript({
    text: 'Bonjour', language_code: 'fra', words: [{ type: 'word', text: 'Bonjour', start: 0, end: 1 }],
  }, {
    id: `subtitle-${operationId}`,
    source: { ref: { type: 'asset', kind: 'video', assetId: 'source' }, fingerprint: 'a'.repeat(64), durationMs: 2000 },
  });
  await subtitleRepository.create(actor.userId, doc, jobId);
  await subtitleRepository.update(actor.userId, doc.id, 1, 'edit-1', { segments: [{ ...doc.segments[0], text: 'Salut' }] });
  await pg.pool.query(`INSERT INTO subtitle_operations
    (id,user_id,auth_origin,oauth_client_id,operation_kind,state,request_snapshot,pricing_snapshot,expires_at,job_id,result)
    VALUES ($1,'owner','oauth','client','transcribe','completed','{}','{"totalCents":3,"currency":"USD"}',NOW(),$2,$3)`,
    [operationId, jobId, { documentId: doc.id, revision: 1 }]);
  const origin = 'https://test.maxvideoai.com';
  const service = createAgentCreatorToolsService({ enabled: false, accountUrl: origin + '/account', requestOrigin: origin });
  for (const distributionProfile of ['direct', 'openai-directory'] as const) {
    const server = new McpServer({ name: 'recovery', version: '1' });
    registerCreatorTools(server, actor, service, { executionEnabled: false, distributionProfile });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await server.connect(serverSide);
    await client.connect(clientSide);
    try {
      await client.listTools();
      const call = async (name: string, args: Record<string, unknown>) => {
        const response = await client.callTool({ name, arguments: args });
        assert.ok(!response.isError, JSON.stringify(response.structuredContent));
        assert.deepEqual(JSON.parse((response.content as { text: string }[])[0].text), response.structuredContent);
        return response.structuredContent;
      };
      const recovered = await call('get_creator_tool_operation', { toolId: 'subtitles', operationId });
      assert.equal(recovered?.jobId, jobId);
      assert.deepEqual(await call('get_subtitle_document', { documentId: jobId, revision: 1 }), { document: doc });
      assert.deepEqual(recovered?.result, {
        documentId: doc.id, revision: 1, openUrl: `${origin}/app/tools/subtitles?document=${doc.id}&revision=1`,
      });
      for (const format of ['srt', 'vtt']) {
        const byJob = await call('export_subtitle_text', { documentId: jobId, revision: 1, format });
        assert.deepEqual(byJob, await call('export_subtitle_text', { documentId: doc.id, revision: 1, format }));
        assert.equal(byJob?.documentId, doc.id);
        assert.match(String(byJob?.text), /Bonjour/);
      }
    } finally { await client.close(); await server.close(); }
  }
  const latest = await service.readDocument({ documentId: jobId }, actor);
  assert.deepEqual(latest, { document: await subtitleRepository.read(actor.userId, doc.id, 2) });
  await assert.rejects(service.readDocument({ documentId: jobId, revision: 3 }, actor), { code: 'REFERENCE_NOT_FOUND' });
  await assert.rejects(service.exportText({ documentId: jobId, revision: 1, format: 'srt' }, { ...actor, userId: 'other' }), { code: 'REFERENCE_NOT_FOUND' });
  await assert.rejects(service.status({ toolId: 'subtitles', operationId }, { ...actor, clientId: 'other' }), /NOT_FOUND/);
  assert.equal(await subtitleRepository.read(actor.userId, jobId), null, 'internal references remain exact');
  await assert.rejects(subtitleRepository.update(actor.userId, jobId, 2, 'edit-2', { style: doc.style }), /NOT_FOUND/);
  // An exact document always wins, even if only the other document has the requested revision.
  const exact = { ...doc, id: jobId };
  await subtitleRepository.create(actor.userId, exact, 'different-job');
  assert.deepEqual(await service.readDocument({ documentId: jobId }, actor), { document: exact });
  await assert.rejects(service.readDocument({ documentId: jobId, revision: 2 }, actor), { code: 'REFERENCE_NOT_FOUND' });
  assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM app_receipts')).rows[0].n, 0);
});
