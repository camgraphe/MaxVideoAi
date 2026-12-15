import assert from 'node:assert/strict';
import test from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { AdminMcpView } from '../frontend/app/(core)/admin/mcp/_components/AdminMcpView.tsx';
import { McpGenerationOverview } from '../frontend/app/(core)/admin/mcp/_components/McpGenerationOverview.tsx';
import type { AdminMcpMetrics } from '../frontend/server/admin-mcp-metrics.ts';

const unavailable = (reason: string) => ({ status: 'unavailable' as const, reason });

test('a failed recent-generation read never claims that no jobs exist', () => {
  const totals = { accounts: 1, newSignups: 0, generators: 0, submitted: 0, videos: 0, failed: 0, pending: 0, imageGenerators: 1, imagesSubmitted: 1, images: 1, imageFailed: 0, imagePending: 0, audioGenerators: 0, audiosSubmitted: 0, audios: 0, audioFailed: 0, audioPending: 0 };
  const render = (generations: null | []) => renderToStaticMarkup(createElement(McpGenerationOverview, {
    outcomes: { totals, clients: [], generations, notices: [] },
  }));
  const failed = render(null);
  assert.match(failed, /Liste récente indisponible/);
  assert.doesNotMatch(failed, /Aucune génération MCP enregistrée/);
  assert.match(render([]), /Aucune génération MCP enregistrée/);
});

(globalThis as typeof globalThis & { React: typeof React }).React = React;

function activityMetrics(): AdminMcpMetrics {
  return {
    range: {
      from: '2026-07-01T00:00:00.000Z',
      to: '2026-07-02T00:00:00.000Z',
      timeZone: 'UTC',
    },
    availability: {
      funnel: unavailable('Funnel pending.'),
      audit: { status: 'available' },
      recommendationToQuote: unavailable('Recommendation pending.'),
      receipts: unavailable('Receipts pending.'),
      providerCosts: unavailable('Costs pending.'),
      polling: { status: 'available' },
      uploads: unavailable('Uploads pending.'),
      restorations: unavailable('Restorations pending.'),
      revocation: unavailable('Revocation pending.'),
      authentication: unavailable('Authentication pending.'),
    },
    activity: {
      connectedUsers: 9,
      newConnectedUsers: 4,
      returningConnectedUsers: 5,
      connectionEvents: 14,
      activeToolUsers: 7,
      toolCalls: 20,
      successfulToolCalls: 17,
      failedToolCalls: 3,
      toolSuccessRate: 0.85,
    },
    toolUsage: [
      { tool: 'list_models', calls: 12, users: 6, failures: 1, successRate: 11 / 12 },
      { tool: 'recommend_models', calls: 8, users: 4, failures: 2, successRate: 0.75 },
    ],
    funnel: null,
    trialToWalletRate: null,
    clientSplit: null,
    quoteToConfirmRate: null,
    recommendationToQuoteRate: null,
    firstPaidUsers: null,
    repeatPaidUsers: null,
    revenueCents: null,
    providerCostCents: null,
    trialCostCents: null,
    refundsCents: null,
    refundRate: null,
    releaseRate: null,
    errors: [{ code: 'UNKNOWN', count: 41 }],
    pollingCalls: 6,
    pollingCallsPerMinute: 0.004,
    revocationRate: null,
    trialVolume: null,
    authErrors: null,
    uploadFailures: null,
    refundRestorationFailures: null,
    featureFlags: {},
    alerts: [],
  };
}

test('MCP admin renders live activity before a collapsed measurement coverage disclosure', () => {
  const html = renderToStaticMarkup(createElement(AdminMcpView, {
    metrics: activityMetrics(),
    outcomes: { totals: null, clients: [], generations: [], notices: ['Outcome statistics unavailable.'] },
    selectedRange: '24h',
  }));

  for (const label of ['Comptes connectés', 'Les installations ne sont pas observables directement',
    'Connexions authentifiées', 'Déjà connectés avant cette période','Appels réussis','Suivis de statut',
    'Outils les plus utilisés','41 échecs sans code structuré','8 indicateurs non suivis']) assert.ok(html.includes(label),label);
  assert.match(html,/list_models[\s\S]*?>12<.*?>6<.*?>1<.*?91,7/);
  assert.doesNotMatch(html, />UNKNOWN</);
  assert.match(html, /<details/);
  assert.doesNotMatch(html, /mesure[s]? indisponible[s]?<\/summary>|Lecture indisponible/);
  assert.ok(html.indexOf('Appels d’outils') < html.indexOf('8 indicateurs non suivis'));
  assert.equal((html.match(/role="tab"/g) ?? []).length,5);
  assert.equal((html.match(/aria-selected="true"/g) ?? []).length,1);
});

test('the coverage disclosure separates a missing reading from signals that are not collected', () => {
  const metrics = activityMetrics();
  metrics.availability.audit = unavailable('internal query error');
  metrics.availability.polling = unavailable('internal query error');
  metrics.activity = null;
  metrics.toolUsage = [];
  metrics.pollingCalls = null;
  metrics.errors = null;
  const html = renderToStaticMarkup(createElement(AdminMcpView, {
    metrics,
    outcomes: { totals: null, clients: [], generations: null, notices: [] },
    selectedRange: '30d',
  }));
  assert.match(html, /2 mesures indisponibles/);
  assert.match(html, /Lecture indisponible · journal des appels · suivis de statut/);
  assert.match(html, /8 indicateurs non suivis/);
  assert.doesNotMatch(html, /internal query error|10 mesures indisponibles/);
});

test('the acquisition split remains distinct from self-reported application attribution', () => {
  const metrics = activityMetrics();
  metrics.clientSplit = [
    { client: 'chatgpt', connections: 5 },
    { client: 'claude', connections: 3 },
    { client: 'codex', connections: 2 },
    { client: 'other', connections: 1 },
  ];
  const html = renderToStaticMarkup(createElement(AdminMcpView, {
    metrics,
    outcomes: { totals: null, clients: [], generations: [], notices: [] },
    selectedRange: '7d',
  }));

  assert.match(html, /Origine des connexions/);
  assert.match(html, /pages d’entrée activées/i);
  assert.match(html, /directs et non identifiés/i);
  for (const label of ['ChatGPT', 'Claude', 'Codex', 'Non identifié']) {
    assert.ok(html.includes(`>${label}<`), label);
  }
});


test('video, image and tool-call metrics lead the page and explain attribution limits', () => {
  const counts = { accounts: 12, newSignups: 3, generators: 4, submitted: 9, videos: 6, failed: 2, pending: 1, imageGenerators: 0, imagesSubmitted: 0, images: 0, imageFailed: 0, imagePending: 0, audioGenerators: 0, audiosSubmitted: 0, audios: 0, audioFailed: 0, audioPending: 0 };
  const html = renderToStaticMarkup(createElement(AdminMcpView, {
    metrics: activityMetrics(), selectedRange: '7d',
    outcomes: { totals: counts, generations: [
      { jobId: 'image-job', surface: 'image', engineId: 'gpt-image-2', engineLabel: 'GPT Image 2', status: 'completed', createdAt: '2026-07-01T12:00:00.000Z', client: 'chatgpt' },
      { jobId: 'video-job', surface: 'video', engineId: 'veo-3', engineLabel: 'Veo 3', status: 'running', createdAt: '2026-07-01T11:00:00.000Z', client: 'codex' },
    ], clients: [
      { ...counts, client: 'chatgpt' }, { ...counts, client: 'claude' },
      { ...counts, client: 'codex' }, { ...counts, client: 'openclaw' },
      { ...counts, client: 'n8n' }, { ...counts, client: 'glama' }, { ...counts, client: 'cursor' },
      { ...counts, client: 'githubCopilot' }, { ...counts, client: 'geminiCli' },
      { ...counts, client: 'microsoftCopilot' }, { ...counts, client: 'other' },
    ], notices: [] },
  }));
  for (const label of [
    '12 comptes au total','3 nouveaux inscrits','Créateurs','Vidéos prêtes','Images prêtes','Audios prêts',
    'ChatGPT', 'Claude', 'Codex', 'OpenClaw', 'n8n', 'Cursor',
    'Glama', 'GitHub Copilot', 'Gemini CLI', 'Microsoft Copilot', 'Non identifié',
  ]) assert.ok(html.includes(label), label);
  assert.match(html, /Vidéo<\/td><td>4<\/td><td>9<\/td><td>6<\/td><td>2<\/td><td>1/);
  assert.match(html, /source d’inscription reste inconnue/);
  assert.match(html, /application déclarée/);
  assert.match(html, /Glama.*ne prouve pas une arrivée par son annuaire/i);
  assert.match(html, /Générations MCP récentes/);
  assert.match(html, /2 dernières générations/);
  assert.doesNotMatch(html, /2 sur 2/);
  assert.match(html, /data-layout="compact"[^>]*>[\s\S]*?Demandes<\/td><td>9<\/td><td>0<\/td><td>0/);
  assert.match(html, /<tr><td[^>]*><a [^>]*aria-label="Ouvrir le dossier du [^"]*UTC/);
  assert.match(html, /role="region" aria-label="Bilan des générations MCP" tabindex="0"/i);
  let previousPosition = -1;
  const breakdownPosition = html.indexOf('Répartition par application');
  for (const label of ['Utilisateurs actifs', 'Appels d’outils', 'Vidéos prêtes', 'Images prêtes', 'Audios prêts']) {
    const position = html.indexOf(label);
    assert.ok(position > previousPosition && position < breakdownPosition, `${label} must lead the page before application details`);
    previousPosition = position;
  }
  assert.match(html, /Dont 6 suivis de statut/);
  assert.match(html, /Un appel de suivi ne crée aucun média/);
  for (const value of ['Image', 'GPT Image 2', 'gpt-image-2', 'completed', 'Vidéo', 'Veo 3', 'veo-3', 'running', '/admin/jobs?jobId=image-job', '/admin/jobs?jobId=video-job']) {
    assert.ok(html.includes(value), value);
  }
});
