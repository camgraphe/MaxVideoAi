import assert from 'node:assert/strict';
import test from 'node:test';
import { getEditorialStatusLabel } from '../frontend/app/(core)/admin/editorial/_lib/editorial-status';

test('article status distinguishes approval, deployment and verified publication', () => {
  assert.equal(getEditorialStatusLabel(null, null), 'Brouillon');
  assert.equal(getEditorialStatusLabel(null, '2026-09-22'), 'Approuvé · non publié');
  assert.equal(getEditorialStatusLabel('awaiting-ci', '2026-09-22'), 'Vérifications en cours');
  assert.equal(getEditorialStatusLabel('awaiting-deployment', '2026-09-22'), 'Déploiement en cours');
  assert.equal(getEditorialStatusLabel('published', '2026-09-22'), 'Publication vérifiée');
  assert.equal(getEditorialStatusLabel('cancelled', '2026-09-22'), 'Publication annulée');
  assert.equal(getEditorialStatusLabel('blocked', '2026-09-22'), 'Intervention requise');
});
