import { expect, test } from '@playwright/test';
import { openAdminRoute } from './admin-helpers';

test('inspect a simulated route and switch to the recorded activity feed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let reads = 0;
  await page.route('**/api/admin/routing/traffic', async route => {
    reads++;
    await route.fulfill({ json: {
      observedAt: '2026-11-27T20:01:00Z', windowMinutes: 60, sampledJobs: 1, truncated: false,
      engineUsage: [{ engineId: 'wan-3-prime', jobs: 1, jobsWithFallback: 1 }],
      routes: [{ engineId: 'wan-3-prime', provider: 'fal', attempts: 1, jobsOnly: 0,
        fallbacks: 1, failed: 0, uncertain: 0, latestAt: '2026-11-27T20:00:55Z' }],
      events: [{ engineId: 'wan-3-prime', provider: 'fal', status: 'accepted', stage: 'fallback',
        previousProvider: 'alibaba_model_studio', at: '2026-11-27T20:00:55Z' }],
    } });
  });
  await openAdminRoute(page, '/admin/routing');
  await page.getByRole('link',{name:'Carte et simulation'}).click();
  const map = page.getByRole('region', { name: 'Réseau vidéo' });
  await expect(map.getByRole('button', { name: 'Lancer la simulation' })).toBeVisible();
  await map.getByRole('combobox', { name: 'Filtrer le trafic par modèle' }).selectOption('wan-3-prime');
  await expect(map.getByRole('region', { name: 'Estimations par fournisseur' })).toContainText('0,77145 $');
  await map.getByRole('button', { name: 'Examiner le fournisseur APIMart Gold' }).click();
  await expect(map.getByText(/Pilote admin facultatif · accès requis/)).toBeVisible();
  await map.getByRole('button', { name: 'Examiner le fournisseur WaveSpeedAI' }).click();
  await expect(map.getByRole('link', { name: 'Tarif public' })).toBeVisible();
  await map.getByRole('button', { name: 'Détail du scénario' }).click();
  const lab = page.getByRole('region', { name: 'Explorateur des scénarios vidéo' });
  await expect(lab.getByRole('combobox', { name: 'Modèle', exact: true })).toHaveValue('wan-3-prime');
  await lab.getByText('Comparer les paramètres API').click();
  await expect(lab.locator('pre').filter({ hasText: '"generate_audio": true' })).toBeVisible();
  await expect(lab.locator('pre').filter({ hasText: '"audio": true' })).toHaveCount(2);
  await lab.getByLabel('Comparer uniquement les fournisseurs installés').check();
  await expect(lab.locator('pre').filter({ hasText: '"generate_audio"' })).toHaveCount(0);
  await expect(lab.locator('pre').filter({ hasText: '"audio": true' })).toHaveCount(2);
  await lab.getByText('Paramètres du scénario').click();
  await expect(lab.getByLabel('WaveSpeedAI réponse')).toBeDisabled();
  await lab.getByRole('combobox', { name: 'Modèle', exact: true }).selectOption('minimax-h3');
  const h3 = lab.getByRole('combobox', { name: /MiniMax H3 scénario/i });
  await h3.selectOption('h3-references');
  await expect(lab).toContainText('Premier choix · VideoRouter');
  await expect(lab).toContainText('Après un refus confirmé · Fal');
  await expect(lab.locator('pre').filter({ hasText: '"prompt_extend": true' })).toHaveCount(1);
  await expect(lab.locator('pre').filter({ hasText: '"prompt_expansion_mode": "balanced"' })).toHaveCount(1);
  await h3.selectOption('h3-768-two-references');
  await expect(lab).toContainText('Premier choix · Fal');
  await lab.getByRole('combobox', { name: 'Modèle', exact: true }).selectOption('wan-3');
  await lab.getByRole('combobox', { name: /Wan.*scénario/i }).selectOption('standard-seven-references');
  await expect(lab).toContainText('27 s · 480p · 9:16 · 7 références');
  await expect(lab.locator('pre').filter({ hasText: '"input_references"' })).toContainText('reference-7.jpg');
  await page.getByRole('button',{name:'Retour à la carte'}).click();
  expect(reads).toBe(0);
  await map.getByRole('button', { name: 'Activité' }).click();
  await expect(map.getByRole('button', { name: 'Examiner le fournisseur Fal', exact: true })).toBeVisible();
  await expect(map.getByRole('button', { name: 'Examiner le fournisseur WaveSpeedAI' })).toHaveCount(0);
  await expect(map.getByRole('region', { name: 'Volume par fournisseur' })).toContainText('1 ligne');
  await expect(page.getByRole('region', { name: 'Modèles de cet échantillon' })).toContainText('1 avec relais');
  expect(reads).toBe(1);
});

test('an unavailable recorded feed recovers and expired admin access clears the sample', async ({ page }) => {
  let reads = 0;
  await page.route('**/api/admin/routing/traffic', async route => {
    reads++;
    if (reads === 1) return route.fulfill({ status: 503, json: { error: 'routing_traffic_unavailable' } });
    if (reads > 2) return route.fulfill({ status: 403, json: { error: 'forbidden' } });
    return route.fulfill({ json: {
      observedAt: '2026-11-27T20:01:00Z', windowMinutes: 60, sampledJobs: 1, truncated: false,
      engineUsage: [{ engineId: 'wan-3-prime', jobs: 1, jobsWithFallback: 0 }],
      routes: [{ engineId: 'wan-3-prime', provider: 'fal', attempts: 1, jobsOnly: 0, fallbacks: 0,
        failed: 0, uncertain: 0, latestAt: '2026-11-27T20:00:55Z' }],
      events: [{ engineId: 'wan-3-prime', provider: 'fal', status: 'accepted', stage: 'primary',
        previousProvider: null, at: '2026-11-27T20:00:55Z' }],
    } });
  });
  await openAdminRoute(page, '/admin/routing');
  await page.getByRole('link',{name:'Carte et simulation'}).click();
  const map = page.getByRole('region', { name: 'Réseau vidéo' });
  await page.clock.install();
  await map.getByRole('button', { name: 'Activité' }).click();
  await expect(page.getByText(/Activité indisponible/)).toBeVisible();
  await page.clock.fastForward(30_100);
  const fal = map.getByRole('button', { name: 'Examiner le fournisseur Fal', exact: true });
  await expect(fal).toBeVisible();
  await page.clock.fastForward(30_100);
  await expect(page.getByText('Accès administrateur requis pour consulter les tentatives.')).toBeVisible();
  await expect(fal).toHaveCount(0);
  expect(reads).toBe(3);
});
