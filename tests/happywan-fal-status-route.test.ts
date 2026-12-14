import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import type { GET } from '../frontend/app/api/jobs/[jobId]/route';

const jobId = 'happywan-video';
const userId = 'video-owner';
const requestId = 'fal-confirmed-identity';
const initial = {
  job_id: jobId, user_id: userId, created_at: '2026-12-01T22:00:00Z', engine_id: 'happywan',
  engine_label: 'HappyWan', duration_sec: 45, surface: 'video', status: 'running', provider: 'fal',
  provider_job_id: requestId, progress: 25, video_url: null, payment_status: 'paid_wallet', visibility: 'private',
};
const completedStatus = { status: 'COMPLETED', request_id: requestId };
const providerTimeout = { ...completedStatus, error_type: 'request_timeout', error: 'private fal diagnostic' };

test('owned HappyWan status reads settle confirmed timeouts through the wallet owner and return the persisted state', async () => {
  const calls: Array<unknown> = [];
  let row: typeof initial & { message?: string } = { ...initial };
  let providerStatus: Record<string, unknown> = completedStatus;
  let saved: unknown[] = [];
  let settlementUnavailable = false;
  let resultReads = 0;
  let released = 0;
  const fixture = {
    query: async (sql: string, values: unknown[] = []) => {
      if (sql.includes('FROM generation_poll_state')) return [];
      if (sql.includes('UPDATE app_jobs')) {
        saved = values;
        return [{ job_id: jobId, settings_snapshot: { providerFailure: JSON.parse(String(values[9])) } }];
      }
      assert.match(sql, /WHERE job_id = \$1\s+AND user_id = \$2/);
      assert.deepEqual(values, [jobId, userId]);
      return [row];
    },
    status: async () => providerStatus,
    result: async () => { resultReads++; throw Object.assign(new Error('Gateway Timeout'), { status: 504 }); },
    settle: async (payload: Record<string, unknown>, expectedJob: unknown) => {
      calls.push(payload);
      if (settlementUnavailable) throw new Error('Temporary database failure');
      assert.deepEqual(expectedJob, { jobId, engineId: 'happywan' });
      assert.equal(payload.request_id, requestId);
      assert.equal(payload.status, 'failed');
      assert.equal(payload.failure_origin, 'provider_terminal');
      assert.equal(payload.auto_refund_eligible, true);
      assert.doesNotMatch(JSON.stringify(payload), /private fal diagnostic/);
      row = { ...row, status: 'failed', payment_status: 'refunded_wallet', message: 'This render exceeded the expected processing window. Please retry in a few moments.' };
    },
    release: async () => { released++; },
  };
  const boundaries: Record<string, string> = {
    '@/lib/db': 'export const isDatabaseConfigured=()=>true; export const query=(...args)=>fixture.query(...args); export const withDbTransaction=()=>{throw new Error("Unexpected transaction in status route")};',
    '@/lib/supabase-ssr': 'export const getRouteAuthContext=async()=>({userId:"video-owner"});',
    '@/lib/visitor-access': 'export const VISITOR_WORKSPACE_ENABLED=false;',
    '@/lib/result-provider': 'export const shouldUseFalApis=()=>true;',
    '@/lib/fal-catalog': 'export const resolveFalModelId=async()=>"alibaba/happy-wan/text-to-video";',
    '@/lib/fal-client': 'export const getFalClient=()=>({});',
    '@/server/fal-job-queue': 'export const resolveFalJobQueue=async()=>({status: fixture.status, result: fixture.result});',
    '@/server/fal-webhook-handler': 'export const updateJobFromFalWebhook=(payload,_facts,expectedJob)=>fixture.settle(payload,expectedJob);',
    '@/server/generation-poll-state': 'export const claimGenerationPoll=async()=>({checked: async()=>{},release: fixture.release});',
    '@/server/refresh-direct-generation': 'export const refreshDirectGeneration=async()=>{};',
    '@/server/seedance-workflow-terminal-recovery': 'export const recoverTerminalSeedanceWorkflow=async()=>{};',
    '@/server/media-library': 'export const listJobOutputsByJobIds=async()=>new Map(); export const applyOutputsToJobPayload=value=>value; export const upsertLegacyJobOutputs=async()=>{};',
    '../_lib/jobs-detail-media': 'export const readOrRepairJobDetailOutputs=async()=>[]; export const withJobDetailReadAccess=async(_user,result)=>result;',
  };
  const bundle = await build({
    entryPoints: ['frontend/app/api/jobs/[jobId]/route.ts'], bundle: true, platform: 'node',
    format: 'cjs', write: false, packages: 'external', tsconfig: 'frontend/tsconfig.json', logLevel: 'silent',
    define: { 'import.meta.url': JSON.stringify(pathToFileURL(resolve('frontend/package.json')).href) },
    plugins: [{ name: 'fal-status-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => args.path in boundaries ? { path: args.path, namespace: 'fixture' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: boundaries[args.path], loader: 'js' }));
    } }],
  });
  const module = { exports: {} as { GET: typeof GET } };
  new Function('require', 'module', 'exports', 'fixture', bundle.outputFiles[0].text)(
    createRequire(resolve('frontend/package.json')), module, module.exports, fixture,
  );
  const read = async () => {
    const response = await module.exports.GET(new Request('https://app.test/api/jobs/' + jobId) as Parameters<typeof GET>[0], {
      params: Promise.resolve({ jobId }),
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  const pending = await read();
  assert.equal(pending.status, 'running');
  assert.equal(pending.paymentStatus, 'paid_wallet');
  assert.equal(pending.observation.stage, 'processing');
  assert.equal(pending.observation.degraded, true);
  assert.equal(calls.length, 0);

  providerStatus = providerTimeout;
  settlementUnavailable = true;
  const awaitingSettlement = await read();
  assert.equal(awaitingSettlement.status, 'running');
  assert.equal(awaitingSettlement.paymentStatus, 'paid_wallet');
  settlementUnavailable = false;

  const failed = await read();
  assert.equal(failed.status, 'failed');
  assert.equal(failed.paymentStatus, 'refunded_wallet');
  assert.match(failed.message, /processing window/);
  assert.equal(calls.length, 2);
  assert.equal(resultReads, 1, 'a matched terminal timeout does not require another result lookup');
  assert.equal(released, 3);

  row = { ...initial };
  providerStatus = {
    status: 'FAILED', request_id: requestId, error_type: 'content_policy_violation', error: 'SECRET https://private.test',
  };
  const rejected = await read();
  assert.equal(rejected.status, 'failed');
  assert.equal(rejected.paymentStatus, 'paid_wallet');
  assert.equal(rejected.settingsSnapshot.providerFailure.failureCode, 'content_policy_violation');
  assert.match(rejected.message, /did not specify/);
  assert.equal(saved[6], rejected.message);
  assert.doesNotMatch(JSON.stringify({ rejected, saved }), /SECRET|private\.test|refunded_wallet|returned to your wallet/);
  assert.equal(calls.length, 2, 'reading a diagnostic alone does not initiate a wallet action');
});
