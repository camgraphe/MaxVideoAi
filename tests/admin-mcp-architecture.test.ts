import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { ADMIN_NAV_GROUPS } from '../frontend/lib/admin/navigation.ts';

const root = process.cwd();
const pagePath = join(root, 'frontend/app/(core)/admin/mcp/page.tsx');
const viewPath = join(root, 'frontend/app/(core)/admin/mcp/_components/AdminMcpView.tsx');
const helpersPath = join(root, 'frontend/app/(core)/admin/mcp/_lib/admin-mcp-helpers.ts');
const serverPath = join(root, 'frontend/server/admin-mcp-metrics.ts');
const queriesPath = join(root, 'frontend/server/admin-mcp-metrics-queries.ts');
const providerOperationsPath = join(root, 'frontend/server/admin-mcp-provider-operations.ts');
const publicationPath = join(root, 'frontend/config/mcp-publication.json');
const liveRefreshPath = join(root, 'frontend/app/(core)/admin/mcp/_components/McpLiveRefresh.client.tsx');

test('admin MCP route remains a thin authenticated server orchestrator', () => {
  for (const path of [pagePath, viewPath, helpersPath, serverPath, queriesPath, providerOperationsPath]) {
    assert.equal(existsSync(path), true, `${path} should exist`);
  }
  const page = readFileSync(pagePath, 'utf8');
  assert.ok(page.split('\n').length < 200, 'page orchestrator must remain below 200 lines');
  assert.match(page, /requireAdmin\(/);
  assert.match(page, /loadAdminMcpMetrics\(/);
  assert.match(page, /AdminMcpView/);
  assert.match(page, /dynamic = 'force-dynamic'/);
  assert.match(page, /runtime = 'nodejs'/);
  assert.doesNotMatch(page, /AdminMetricGrid|AdminStatTable|<table|function Funnel/);
});

test('admin MCP view owns decision surfaces and explicit unavailable, empty, and alert states', () => {
  const view = readFileSync(viewPath, 'utf8');
  assert.match(view, /export function AdminMcpView/);
  assert.doesNotMatch(view, /['"]use client['"]/);
  const reports = readFileSync(join(root, 'frontend/app/(core)/admin/mcp/_components/McpReports.tsx'), 'utf8');
  for (const owner of ['ReportPanels', 'McpApplications', 'McpSummary', 'McpTools', 'McpErrors', 'McpControls']) {
    assert.match(view, new RegExp(owner));
  }
  for (const label of [
    'Parcours des comptes', 'Conversion par cohorte', 'Origine des connexions', 'Erreurs',
    'Coûts et montants facturés', 'Publication des fonctions', 'Alertes de fonctionnement',
  ]) assert.match(reports, new RegExp(label, 'i'));
  assert.match(reports,/indisponible/i);
  assert.match(reports,/Aucune erreur MCP/i);
  assert.match(view,/mesures indisponibles/);
  assert.match(view,/role|ReportTools/);
});

test('MCP generation feed follows the existing visible 30-second admin sync lifecycle', () => {
  const source = readFileSync(liveRefreshPath, 'utf8');
  assert.match(source, /router\.refresh\(\)/);
  assert.match(source, /setInterval\(refresh, ADMIN_LIVE_SYNC_INTERVAL_MS\)/);
  assert.match(source, /visibilityState !== 'visible'/);
  assert.match(source, /isPending/);
});

test('route helpers own UTC range parsing, display formatting, and view-model builders', () => {
  const helpers = readFileSync(helpersPath, 'utf8');
  for (const exportName of [
    'resolveAdminMcpRange',
    'buildAdminMcpHref',
    'formatMcpNumber',
    'formatMcpMoney',
    'formatMcpPercent',
    'buildMcpOverviewCards',
  ]) {
    assert.match(helpers, new RegExp(`export function ${exportName}\\(`));
  }
});

test('server metrics stay privacy-safe, read-only, and externally inert', () => {
  const server = readFileSync(serverPath, 'utf8');
  const queries = readFileSync(queriesPath, 'utf8');
  const providerOperations = readFileSync(providerOperationsPath, 'utf8');
  assert.match(server, /export async function loadAdminMcpMetrics/);
  assert.match(server, /export function evaluateMcpOperationsAlerts/);
  assert.match(server, /export async function routeMcpOperationsAlerts/);
  assert.match(server, /MCP_METRIC_PRODUCER_CAPABILITIES/);
  assert.match(server, /recommendationToQuote: MetricAvailability/);
  assert.match(server, /to_regclass/);
  assert.match(server, /from '@\/server\/admin-mcp-metrics-queries'/);
  assert.match(server, /loadAdminMcpProviderOperations/);
  assert.match(server, /loadAdminMcpProviderCosts/);
  assert.match(providerOperations, /export async function loadAdminMcpProviderOperations/);
  assert.match(providerOperations, /export async function loadAdminMcpProviderCosts/);
  assert.match(queries, /provider_attempts/);
  assert.match(queries, /app_receipts/);
  assert.match(queries, /mcp_audit_events/);
  assert.doesNotMatch(server, /postSlackMessage|getMailer|sendMail|SLACK_WEBHOOK_URL/);
  assert.doesNotMatch(server, /INSERT\s+INTO|UPDATE\s+\w+|DELETE\s+FROM/i);
  assert.doesNotMatch(
    server,
    /\b(prompt|access_token|reference_url|private_media|payment_method|request_snapshot|response_snapshot)\b/i
  );
  assert.doesNotMatch(
    queries,
    /\b(prompt|email|access_token|reference_url|private_media|payment_method|request_snapshot|response_snapshot)\b/i
  );
  assert.doesNotMatch(
    providerOperations,
    /\b(prompt|email|access_token|reference_url|private_media|payment_method|request_snapshot|response_snapshot)\b/i
  );
  assert.ok(server.split('\n').length <= 500, 'focused server owner should stay below 500 lines');
  assert.ok(queries.split('\n').length <= 500, 'focused query owner should stay below 500 lines');
  assert.ok(providerOperations.split('\n').length <= 200, 'provider operations owner should stay below 200 lines');
});

test('MCP activity is under Overview and publication matches the production release', () => {
  const analytics = ADMIN_NAV_GROUPS.find((group) => group.id === 'overview');
  const item = analytics?.items.find(item => item.id === 'mcp');
  assert.equal(item?.href, '/admin/mcp');
  assert.equal(item?.label, 'Assistants et MCP');
  assert.equal(item?.icon, 'mcp');
  assert.ok(analytics?.items.some(child => child.id === 'openai' && child.parent === item?.id));

  const publication = JSON.parse(readFileSync(publicationPath, 'utf8')) as Record<string, boolean>;
  assert.deepEqual(publication, {
    publicMarketing: true,
    publicIndexing: true,
    transport: true,
    oauth: true,
    discovery: true,
    paidGeneration: true,
    trial: false,
    referenceUploads: true,
    montagePreparation: false,
    audioGeneration: true,
    studioMontageCreation: false,
  });
});

test('MCP generation outcomes keep video metrics and add bounded image-safe job detail', () => {
  const outcomePath = join(root, 'frontend/server/admin-mcp-outcomes.ts');
  const outcomeQueryPath = join(root, 'frontend/server/admin-mcp-outcomes-queries.ts');
  const outcomes = readFileSync(outcomePath, 'utf8');
  const queries = readFileSync(outcomeQueryPath, 'utf8');
  const page = readFileSync(pagePath, 'utf8');
  assert.match(page, /loadAdminMcpOutcomes/);
  assert.match(page, /Promise.all/);
  assert.match(readFileSync(viewPath, 'utf8'), /McpGenerationOverview/);
  assert.doesNotMatch(outcomes + queries, /INSERT INTO|UPDATE \w+|DELETE FROM/i);
  assert.doesNotMatch(queries, /\b(prompt|email|request_json|video_url|access_token)\b/);
  assert.match(queries, /job.user_id = quote.user_id/);
  assert.match(queries, /surface IN \('video', 'image', 'audio'\)/);
  assert.match(queries, /MCP_GENERATION_ITEMS|admin-mcp:generation-items/);
  assert.match(outcomes, /imageGenerators/);
  assert.match(outcomes, /generations/);
  assert.match(queries, /status = 'completed'/);
  assert.ok(outcomes.split('\n').length < 200);
});
