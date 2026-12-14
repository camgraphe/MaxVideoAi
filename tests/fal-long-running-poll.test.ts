import { allowGenerationPoll } from './helpers/generation-poll-claim';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runFalPoll } from '../frontend/server/fal-poll';

test('completed queue with a structured content rejection settles as failed, while read errors remain pending', async () => {
  const rejection = { detail: [{ type: 'content_policy_violation', loc: ['body', 'prompt'], msg: 'Flagged by a content checker.' }] };
  const cases = [
    ...[422, 401, 404, 429, 500].map(httpStatus => ({ httpStatus, state: 'COMPLETED', body: rejection, terminal: httpStatus === 422 })),
    { httpStatus: 422, state: 'COMPLETED', body: {}, terminal: false },
    { httpStatus: 422, state: 'COMPLETED', body: { detail: [] }, terminal: false },
    { httpStatus: 422, state: 'UNKNOWN', body: rejection, terminal: false },
  ];
  for (const { httpStatus, state, body, terminal } of cases) {
    const updates: Array<Record<string, unknown>> = [];
    let failureCode: unknown;
    const dependencies = {
      claimGenerationPoll: allowGenerationPoll,
      query: async <T>(sql: string): Promise<T[]> => {
        if (sql.includes('SELECT job_id, surface, engine_id')) return [{ job_id: 'content-rejection', engine_id: 'seedvr-video', surface: 'video', provider_job_id: 'fal-request', status: 'running', created_at: '2026-01-01', updated_at: '2026-01-01' }] as T[];
        if (sql.includes('COUNT(*)::int')) return [{ attempts: 0, last_attempt_at: null }] as T[];
        return [];
      },
      getFalClient: () => ({ queue: {
        status: async () => ({ status: state }),
        result: async () => { throw Object.assign(new Error('Unprocessable Entity'), { status: httpStatus, body }); },
      } }),
      updateJobFromFalWebhook: async (payload: unknown, _facts: unknown, _job: unknown, options: {failureCode?: string}) => {
        failureCode = options.failureCode;
        updates.push(payload as Record<string, unknown>);
      },
      reconcileStaleFalProvisionals: async () => ({ failed: 0 }),
      reconcileFinishingJobs: async () => ({ checked: 0, reconciled: 0, failures: 0 }),
      backfillCompletedMcpJobOutputs: async () => ({ promoted: 0, failed: 0 }),
    } as unknown as Parameters<typeof runFalPoll>[0];
    await runFalPoll(dependencies);
    if (terminal) {
      assert.equal(updates.length, 1);
      assert.equal(updates[0]?.status, 'failed');
      assert.equal(updates[0]?.auto_refund_eligible, true);
      assert.equal(updates[0]?.failure_origin, 'provider_terminal');
      assert.equal(failureCode, 'prompt_blocked');
      assert.match(JSON.stringify(updates[0]), /safety checks/);
    } else assert.equal(updates.length, 0, 'HTTP read errors alone cannot authorize a refund');
  }
});

test('real Fal poll keeps old jobs active through transient errors and only fails confirmed provider failures', async () => {
  for (const scenario of ['running', 'offline', 'result-unavailable', 'completed', 'failed']) {
    const updates: Array<Record<string, unknown>> = [];
    const events: string[] = [];
    let submissions = 0;
    const dependencies = {
      claimGenerationPoll: allowGenerationPoll,
      query: async <T>(sql: string, values?: readonly unknown[]): Promise<T[]> => {
        if (sql.includes('SELECT job_id, surface, engine_id')) return [{ job_id: 'one', engine_id: 'seedvr-video', surface: 'upscale', provider_job_id: 'fal-one', status: 'running', created_at: new Date(Date.now() - 4 * 3600_000).toISOString(), updated_at: new Date(Date.now() - 10 * 60_000).toISOString() }] as T[];
        if (sql.includes('COUNT(*)::int')) return [{ attempts: 0, last_attempt_at: null }] as T[];
        if (sql.includes('INSERT INTO fal_queue_log')) events.push(String(values?.[4]));
        assert.doesNotMatch(sql, /SET status = 'failed'/, 'transient problems must never use the DB failure fallback');
        return [];
      },
      getFalClient: () => ({ queue: {
        submit: async () => { submissions++; throw new Error('No resubmission allowed'); },
        status: async () => {
          if (scenario === 'offline') throw new Error('connection lost');
          return { status: scenario === 'running' ? 'IN_PROGRESS' : scenario === 'failed' ? 'FAILED' : 'COMPLETED' };
        },
        result: async () => {
          if (scenario === 'result-unavailable') throw new Error('temporary read failure');
          return { data: { video: { url: 'https://example.test/full.mp4' } } };
        },
      } }),
      updateJobFromFalWebhook: async (value: unknown) => { updates.push(value as Record<string, unknown>); },
      reconcileStaleFalProvisionals: async () => ({ failed: 0 }),
      reconcileFinishingJobs: async () => ({ checked: 0, reconciled: 0, failures: 0 }),
      backfillCompletedMcpJobOutputs: async () => ({ promoted: 0, failed: 0 }),
    } as unknown as Parameters<typeof runFalPoll>[0];
    await runFalPoll(dependencies);
    assert.equal(submissions, 0);
    if (scenario === 'failed') assert.equal(updates[0]?.auto_refund_eligible, true);
    else if (scenario === 'completed') assert.equal(updates[0]?.status, 'completed');
    else { assert.equal(updates.length, 0); assert.ok(events.includes('poll:deferred')); }
  }
});

test('accepted HappyWan jobs settle only on a matching terminal queue timeout', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const requestId = 'happywan-fal-request';
  const timeoutStatus = {
    request_id: requestId,
    status: 'COMPLETED',
    error_type: 'request_timeout',
    error: 'Provider detail with a private runner identifier',
  };
  const cases = [
    { name: 'HappyWan', engineId: 'happywan', status: timeoutStatus, terminal: true },
    { name: 'HappyWan Prime', engineId: 'happywan-prime', status: timeoutStatus, terminal: true },
    { name: 'different request', engineId: 'happywan', status: { ...timeoutStatus, request_id: 'other' }, terminal: false },
    { name: 'failed state for a different request', engineId: 'happywan', status: { status: 'FAILED', request_id: 'other' }, terminal: false },
    { name: 'missing request identity', engineId: 'happywan', status: { ...timeoutStatus, request_id: undefined }, terminal: false },
    { name: 'still processing', engineId: 'happywan', status: { ...timeoutStatus, status: 'IN_PROGRESS' }, terminal: false },
    { name: 'plain result 504', engineId: 'happywan', status: { request_id: requestId, status: 'COMPLETED' }, terminal: false },
    { name: 'plain status 504', engineId: 'happywan', status: null, terminal: false },
  ];

  for (const scenario of cases) {
    await t.test(scenario.name, async () => {
      const updates: Array<Record<string, unknown>> = [];
      let resultReads = 0;
      const gatewayError = Object.assign(new Error('Gateway Timeout'), { status: 504 });
      const job = {
        job_id: 'late-video', engine_id: scenario.engineId, surface: 'video', provider_job_id: requestId,
        status: 'running', created_at: new Date(Date.now() - 75 * 60_000).toISOString(),
        updated_at: new Date(Date.now() - 60_000).toISOString(),
      };
      await runFalPoll({
        claimGenerationPoll: allowGenerationPoll,
        query: async <T>(sql: string): Promise<T[]> => {
          assert.doesNotMatch(sql, /SET status = 'failed'/);
          if (sql.includes('SELECT job_id, surface, engine_id')) return [job] as T[];
          return [];
        },
        getFalClient: () => ({ queue: {
          status: async () => {
            if (!scenario.status) throw gatewayError;
            return scenario.status;
          },
          result: async () => { resultReads++; throw gatewayError; },
        } }),
        updateJobFromFalWebhook: async (value: unknown) => { updates.push(value as Record<string, unknown>); },
        reconcileStaleFalProvisionals: async () => ({ failed: 0 }),
        reconcileFinishingJobs: async () => ({ checked: 0, reconciled: 0, failures: 0 }),
        backfillCompletedMcpJobOutputs: async () => ({ promoted: 0, failed: 0 }),
        refreshCreatorOperations: async () => [],
        reconcileSubtitleOperations: async () => ({}),
      } as unknown as Parameters<typeof runFalPoll>[0]);

      if (scenario.terminal) {
        assert.equal(updates.length, 1);
        assert.equal(updates[0].request_id, requestId);
        assert.equal(updates[0].status, 'failed');
        assert.equal(updates[0].auto_refund_eligible, true);
        assert.equal(updates[0].failure_origin, 'provider_terminal');
        assert.match(JSON.stringify(updates[0]), /processing window/);
        assert.doesNotMatch(JSON.stringify(updates[0]), /private runner/);
        assert.equal(resultReads, 0, 'the authenticated queue verdict already establishes the outcome');
      } else {
        assert.equal(updates.length, 0, 'an unconfirmed read cannot close the job or credit the wallet');
      }
    });
  }
});

test('ordinary Fal polling hands off HappyWan and the dedicated worker holds a longer delivery lease', async () => {
  const requestId = 'ready-happywan-request';
  const claims: Array<{ jobId: string; leaseDurationMs?: number }> = [];
  const deliveries: Array<{ requestId: string; workerJobId: string | null }> = [];
  const candidateQueries: string[] = [];
  let ordinaryReconciliations = 0;
  const job = {
    job_id: 'ready-happywan', engine_id: 'happywan', surface: 'video', provider_job_id: requestId,
    status: 'processing', created_at: new Date(Date.now() - 70 * 60_000).toISOString(),
    updated_at: new Date(Date.now() - 60_000).toISOString(),
  };
  const deps = {
    claimGenerationPoll: async (jobId: string, _query: unknown, options?: { leaseDurationMs?: number }) => {
      claims.push({ jobId, leaseDurationMs: options?.leaseDurationMs });
      return { checked: async () => {}, release: async () => {} };
    },
    query: async <T>(sql: string): Promise<T[]> => {
      if (sql.includes('SELECT job_id, surface, engine_id')) {
        candidateQueries.push(sql);
        return [job] as T[];
      }
      return [];
    },
    getFalClient: () => ({ queue: {
      status: async () => ({ status: 'COMPLETED', request_id: requestId }),
      result: async () => ({ data: { video: { url: 'https://example.test/ready.mp4' } } }),
    } }),
    updateJobFromFalWebhook: async (
      body: { request_id: string }, _facts: unknown, _expected: unknown,
      options?: { privateDeliveryJob?: { jobId: string; engineId: string } }
    ) => { deliveries.push({ requestId: body.request_id, workerJobId: options?.privateDeliveryJob?.jobId ?? null }); },
    reconcileStaleFalProvisionals: async () => { ordinaryReconciliations++; return { failed: 0 }; },
    reconcileFinishingJobs: async () => ({ checked: 0, reconciled: 0, failures: 0 }),
    backfillCompletedMcpJobOutputs: async () => ({ promoted: 0, failed: 0 }),
    refreshCreatorOperations: async () => [],
    reconcileSubtitleOperations: async () => ({}),
  } as unknown as Parameters<typeof runFalPoll>[0];

  await runFalPoll(deps);
  assert.deepEqual(claims, [{ jobId: job.job_id, leaseDurationMs: undefined }]);
  assert.deepEqual(deliveries, [{ requestId, workerJobId: null }]);
  assert.equal(ordinaryReconciliations, 1);

  await runFalPoll(deps, { privateDeliveryOnly: true });

  assert.deepEqual(claims[1], { jobId: job.job_id, leaseDurationMs: 360_000 });
  assert.deepEqual(deliveries[1], { requestId, workerJobId: job.job_id });
  assert.equal(ordinaryReconciliations, 1, 'a long download must have its own invocation');
  assert.match(candidateQueries[0], /AND NOT[\s\S]*providerVideoCopy/);
  assert.match(candidateQueries[1], /nextRetryAt[\s\S]*lease_until[\s\S]*LIMIT 1\b/);
});
