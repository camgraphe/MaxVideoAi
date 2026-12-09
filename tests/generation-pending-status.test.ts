import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GenerationPendingStatus, type GenerationPendingStatusProps } from '../frontend/components/groups/GenerationPendingStatus';
import { I18nProvider } from '../frontend/lib/i18n/I18nProvider';
import type { Dictionary } from '../frontend/lib/i18n/types';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
function markup(props: GenerationPendingStatusProps) {
  return renderToStaticMarkup(React.createElement(I18nProvider, {
    locale: 'fr', dictionary: {} as Dictionary, fallback: {} as Dictionary,
    children: React.createElement(GenerationPendingStatus, props),
  })).replace(/<style[\s\S]*?<\/style>/g, '');
}

test('pending reader renders observed total, elapsed, overdue and degraded evidence without synthetic percentage', () => {
  const html = markup({ startedAt: Date.now() - 180_000, etaSeconds: 100, etaSource: 'observed', observation: { stage: 'processing', checkedAt: Date.now() - 10_000, degraded: true } });
  for (const copy of ['Traitement en cours', 'Écoulé', 'Délai habituel', 'Le temps de création peut varier.', 'Actualisation du statut en cours', 'Dernière actualisation il y a']) assert.ok(html.includes(copy), copy);
  assert.doesNotMatch(html, /\d+%|Warming|Stitching/);
  assert.match(html, /aria-live="off"/);
  assert.match(html, /<strong aria-live="polite">Traitement en cours/);
});

test('provider zero is visible; absent ETA and no observation never claim a processing phase', () => {
  assert.match(markup({ observation: { stage: 'queued', providerPercent: { value: 0, source: 'provider', provider: 'fal' } } }), /0%/);
  const unknown = markup({});
  assert.match(unknown, /En attente de statut/);
  assert.doesNotMatch(unknown, /Total estimé|Délai habituel|Écoulé|%/);
});

test('a long HappyWan wait tells viewers they can leave and return to Activity', (t) => {
  const now = 1_800_000_000_000;
  t.mock.method(Date, 'now', () => now);
  const startedAt = now - 35 * 60_000;
  const message = 'Ce rendu prend plus de temps que prévu.';
  for (const engineId of ['happywan', 'happywan-prime']) {
    const html = markup({ engineId, startedAt, etaSeconds: 240, observation: { stage: 'processing' } });
    assert.ok(html.includes(message), engineId);
    assert.ok(html.includes('Activité'));
    assert.ok(!html.includes('Le temps de création peut varier.'));
  }
  assert.ok(!markup({ engineId: 'happywan', startedAt: startedAt + 1 }).includes(message));
  assert.ok(!markup({ engineId: 'wan-3', startedAt }).includes(message));
  for (const stage of ['submitting', 'finalizing', 'completed', 'failed'] as const) {
    assert.ok(!markup({ engineId: 'happywan', startedAt, observation: { stage } }).includes(message), stage);
  }
});

test('HappyWan distinguishes retrieving the file from extending the render wait', () => {
  const waiting = { startedAt: Date.now() - 3_600_000, etaSeconds: 240,
    observation: { stage: 'finalizing', checkedAt: Date.now() - 90_000 } as const };
  const html = markup({ ...waiting, engineId: 'happywan' });
  assert.match(html, /Récupération de la vidéo/);
  assert.doesNotMatch(html, /Le temps de création peut varier|Actualisation du statut/);
  assert.doesNotMatch(markup({ ...waiting, engineId: 'wan-3' }), /Récupération de la vidéo/);
});
