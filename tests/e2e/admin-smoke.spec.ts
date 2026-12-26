import { expect, test } from '@playwright/test';
import { assertNoClientErrors, openAdminRoute, trackClientErrors } from './admin-helpers';

type SmokeRoute = {
  path: string;
  heading: string;
  section: string;
};

const smokeRoutes: SmokeRoute[] = [
  {
    path: '/admin',
    heading: 'Vue d’ensemble',
    section: 'Mouvements récents',
  },
  {
    path: '/admin/insights',
    heading: 'Historique',
    section: 'Activité et portefeuille · USD',
  },
  {
    path: '/admin/jobs',
    heading: 'Générations',
    section: 'Compte, résultat et dates',
  },
  {
    path: '/admin/transactions',
    heading: 'Transactions',
    section: 'Mouvements',
  },
  {
    path: '/admin/mcp/openai',
    heading: 'Plugin ChatGPT',
    section: 'Comptes liés',
  },
  {
    path: '/admin/video-seo',
    heading: 'SEO vidéo',
    section: 'Éligibles au sitemap vidéo',
  },
  {
    path: '/admin/settings',
    heading: 'Tous les outils',
    section: 'Utilise l’étoile pour garder un outil dans le menu.',
  },
  {
    path: '/admin/seo',
    heading: 'Search Console',
    section: 'Google Search Console',
  },
  {
    path: '/admin/membership',
    heading: 'Anciennes adhésions',
    section: 'Les remises liées aux adhésions ont pris fin.',
  },
  {
    path: '/admin/billing-products',
    heading: 'Produits facturés',
    section: 'Tarifs fixes et variables des outils.',
  },
];

test.describe('admin smoke', () => {
  test.describe.configure({ mode: 'serial' });

  for (const route of smokeRoutes) {
    test(`${route.path} renders without client errors`, async ({ page }) => {
      const errors = trackClientErrors(page);
      await openAdminRoute(page, route.path);
      await expect(page).toHaveTitle(route.heading + ' · Admin MaxVideoAI');
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);

      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
      await expect(page.locator('body')).toContainText(route.section);

      assertNoClientErrors(errors);
    });
  }

  test('a late moderation result cannot cancel a quick switch to the plugin', async ({ page }) => {
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin/moderation?surface=audio');
    await expect(page).toHaveTitle('Audio · Modération · Admin MaxVideoAI');
    let release!: () => void;
    const ready = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/admin/videos/pending?*', async route => {
      await ready;
      await route.fulfill({ json: { ok: true, videos: [], surface: 'image', bucket: 'not-published' } });
    });
    // Deliver the previous search while the router is still loading the chosen tab.
    await page.route('**/admin/mcp/openai?*', async route => {
      release();
      await expect(page.getByRole('status').filter({ hasText: 'Chargement…' })).toHaveCount(0, {timeout: 5000});
      await route.continue();
    });
    await Promise.all([
      page.waitForRequest('**/api/admin/videos/pending?*'),
      page.getByRole('button', { name: 'Images', exact: true }).click(),
    ]);
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox', {name:'Recherche rapide'});
    await search.fill('plugin');
    await search.press('Enter');
    await expect(page).toHaveURL(/\/admin\/mcp\/openai$/);
    await expect(page).toHaveTitle('Plugin ChatGPT · Admin MaxVideoAI');
    assertNoClientErrors(errors);
  });

  test('video seo remains stable in dark theme', async ({ page }) => {
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin/video-seo');

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
    });

    await expect(page.getByRole('heading', { level: 1, name: 'SEO vidéo' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Éligibles au sitemap vidéo');

    assertNoClientErrors(errors);
  });

  test('old SEO and theme bookmarks reach their replacement pages', async ({ page }) => {
    await openAdminRoute(page, '/admin/settings');
    await page.goto('/admin/seo/gsc?range=28d');
    await expect(page).toHaveURL(/\/admin\/seo$/);
    await expect(page.getByRole('link', { name: /Google Search Console/ })).toHaveAttribute(
      'href',
      'https://search.google.com/search-console'
    );

    await page.goto('/admin/theme');
    await expect(page).toHaveURL(/\/admin\/settings$/);
    await expect(page.getByRole('main').getByRole('link', { name: /Gérer les tarifs/ })).toHaveAttribute('href', '/admin/pricing');

    for (const path of [
      '/api/admin/seo/gsc/refresh',
      '/api/admin/seo/url-inspection/inspect',
      '/api/admin/seo/actions/export',
    ]) {
      const response = await page.context().request.post(path, { data: {} });
      expect(response.status()).toBe(410);
    }
    const themeResponse = await page.context().request.put('/api/admin/theme-tokens', { data: {} });
    expect(themeResponse.status()).toBe(410);
  });

  test('failed service notice disable keeps the edited notice visible', async ({ page }) => {
    test.skip(!process.env.DATABASE_URL, 'Service notice editing requires the database fixture');
    await openAdminRoute(page, '/admin/system');
    const editor = page.getByLabel('Texte du message');
    const copy = 'Annonce de test affichée uniquement dans ce navigateur';
    await editor.fill(copy);
    let writes = 0;
    await page.route('**/api/admin/service-notice', async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      writes++;
      const body = route.request().postDataJSON();
      if (body.enabled) return route.fulfill({ json: { ok: true, notice: { ...body, revision: 'local' } } });
      await route.fulfill({ status: 500, json: { error: 'Échec simulé' } });
    });
    await page.getByRole('button', { name: /^Publier/ }).click();
    await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(page.getByText('Bannière en ligne', { exact: true })).toBeVisible();
    await editor.fill(copy + ' modifiée');
    await page.getByRole('button', { name: 'Retirer la bannière' }).click();
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    expect(writes).toBe(1);
    await page.getByRole('button', { name: 'Retirer la bannière' }).click();
    await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(page.getByText('Échec simulé')).toBeVisible();
    await expect(page.getByText('Bannière en ligne', { exact: true })).toBeVisible();
    await expect(editor).toHaveValue(copy + ' modifiée');
    expect(writes).toBe(2);
  });

  test('admin home remains usable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin');

    await expect(page.getByRole('heading', { level: 1, name: 'Vue d’ensemble' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Nouveaux comptes');
    await expect(page.locator('body')).toContainText('Échecs à traiter');
    await expect(page.locator('body')).toContainText('Recharges');
    await expect(page.locator('body')).toContainText('Mouvements récents');
    await expect(page.getByRole('button', { name: 'Rechercher dans l’admin' })).toBeVisible();

    assertNoClientErrors(errors);
  });

  test('Today keeps its single hourly interval after a reload before 01:00 in Madrid', async ({ page }) => {
    const errors = trackClientErrors(page);
    // 00:32 in Madrid. Keep the report independent of the runner's time and timezone.
    await openAdminRoute(page, '/admin?range=today&asOf=2026-02-01T23:32:00.000Z');
    const chart = page.getByRole('slider');
    await expect(chart).toHaveAttribute('aria-valuemax', '1');
    await expect(chart).toHaveAttribute('aria-valuetext', /00:00.*00:32/);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(chart).toHaveAttribute('aria-valuenow', '1');
    await expect(chart.getByText('00:00', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tableau', exact: true }).click();
    const rows = page.getByRole('region', { name: 'Données de la courbe' }).locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(/00:00.*00:32/);
    assertNoClientErrors(errors);
  });

  test('overview charts fit the reading area and respond to keyboard and view changes', async ({page}) => {
    await openAdminRoute(page, '/admin?range=30d&focus=charges');
    const activeNote = page.getByRole('note', { name: 'Calcul des comptes actifs' });
    await expect(activeNote).toHaveCount(0);
    await page.getByRole('button', { name: /Comptes actifs uniques/ }).click();
    const summary = page.getByLabel('Activité des comptes');
    const hasActivity = await page.getByRole('slider').count();
    if (hasActivity) {
      await expect(summary).toContainText('Comptes actifs par jour en moyenne');
      await expect(summary).toContainText('Jours actifs par compte en moyenne');
      await expect(summary).toContainText('contre');
      await page.setViewportSize({ width: 320, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
    const daily = hasActivity ? await summary.textContent() : null;
    await expect(activeNote).toContainText('génération réussie');
    await expect(activeNote).toContainText('une fois par jour');
    await expect(activeNote).toContainText('une seule fois dans le total');
    await page.getByLabel('Regrouper les valeurs').selectOption('week');
    await expect(activeNote).toContainText('une fois par semaine');
    if (daily) await expect(summary).toHaveText(daily);
    const comparison = page.getByRole('button', { name: 'Comparer avec la période précédente' });
    await comparison.click();
    if (hasActivity) await expect(summary).not.toContainText('contre');
    await page.getByRole('button', { name: 'Barres', exact: true }).click();
    await expect(page).toHaveURL(url => url.searchParams.get('focus') === 'active'
      && url.searchParams.get('grain') === 'weekly' && url.searchParams.get('compare') === '0'
      && url.searchParams.get('view') === 'bars' && url.searchParams.get('range') === '30d');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(activeNote).toContainText('une fois par semaine');
    await expect(comparison).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: 'Barres', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await comparison.click();
    await expect(comparison).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Regrouper les valeurs').selectOption('day');
    await expect(activeNote).toContainText('une fois par jour');
    await expect(page).toHaveURL(url => !url.searchParams.has('grain') && !url.searchParams.has('compare'));
    await page.getByRole('button', { name: /Débits bruts/ }).click();
    await expect(activeNote).toHaveCount(0);
    for (const width of [1440,1028,768,390,320]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth > innerWidth,
        miniatures: [...document.querySelectorAll('.ov-spark')].filter(spark => spark.getBoundingClientRect().width > 75).length,
      }));
      expect(overflow).toEqual({ document: false, miniatures: 0 });
    }
    await page.getByRole('button',{name:'Barres'}).click();
    await expect(page.getByRole('button',{name:'Barres'})).toHaveAttribute('aria-pressed','true');
    const chart = page.getByRole('slider');
    if (await chart.count()) {
      await chart.press('Home');
      await expect(chart).toHaveAttribute('aria-valuenow','1');
      await chart.press('ArrowRight');
      await expect(chart).toHaveAttribute('aria-valuenow','2');
      await page.getByRole('button',{name:'Tableau', exact:true}).click();
      await expect(page.getByRole('region',{name:'Données de la courbe'}).locator('tbody tr')).toHaveCount(30);
      await page.getByLabel('Regrouper les valeurs').selectOption('week');
      await expect(page.getByRole('region',{name:'Données de la courbe'}).locator('tbody tr')).toHaveCount(5);
    }
  });

  test('settings stays navigable at 200 percent zoom', async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 900 });
    await openAdminRoute(page, '/admin/settings');
    await page.evaluate(() => {
      document.documentElement.style.zoom = '200%';
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Tous les outils' })).toBeVisible();
    const width = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }));
    expect(width.content).toBeLessThanOrEqual(width.viewport);
    await page.getByRole('main').getByRole('link', { name: /Afficher un message de service/ }).click();
    await expect(page).toHaveURL(/\/admin\/system$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Message de service', exact: true })).toBeVisible();
  });

  test('overview keeps the internal activity filter across periods and Insights', async ({ page }) => {
    await openAdminRoute(page, '/admin?range=24h');
    await expect(page.getByRole('link', { name: 'Hors admin' })).toBeVisible();

    await page.getByRole('link', { name: 'Hors admin' }).click();
    await expect(page).toHaveURL(/\/admin\?range=24h&excludeAdmin=0$/);
    await page.getByLabel('Période du rapport').getByText('Aujourd’hui').click();
    await expect(page).toHaveURL(/\/admin\?range=today&excludeAdmin=0$/);

    const signups = page.getByRole('button', { name: /^Inscriptions/ });
    await signups.click();
    await expect(page).toHaveURL(url => url.pathname === '/admin' && url.searchParams.get('range') === 'today'
      && url.searchParams.get('excludeAdmin') === '0' && url.searchParams.get('focus') === 'signups');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(signups).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('link', { name: 'Admin inclus' })).toBeVisible();
    const accountsHref = await page.getByRole('link', { name: 'Comptes de la période' }).getAttribute('href');
    const accountsUrl = new URL(accountsHref ?? '', page.url());
    const cutoff = accountsUrl.searchParams.get('to');
    expect(cutoff).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(accountsUrl.searchParams.get('excludeAdmin')).toBe('0');

    await page.getByLabel('Détail des indicateurs').getByRole('link', { name: 'Historique et paiements' }).click();
    await expect(page).toHaveURL((url) =>
      url.pathname === '/admin/insights' &&
      url.searchParams.get('range') === 'today' &&
      url.searchParams.get('focus') === 'signups' &&
      url.searchParams.get('asOf') === cutoff &&
      url.searchParams.get('excludeAdmin') === '0'
    );
    await expect(page.getByRole('link', { name: 'Tous les comptes' })).toBeVisible();
  });

  test('overview defaults to Today and respects explicit periods', async ({ page }) => {
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin');
    const period = page.getByLabel('Période du rapport');
    await expect(period.getByText('Aujourd’hui')).toHaveAttribute('aria-current', 'page');
    await period.getByText('30 j').click();
    await expect(page).toHaveURL(/\/admin\?range=30d$/);
    await expect(period.getByText('30 j')).toHaveAttribute('aria-current', 'page');
    await period.getByText('Aujourd’hui').click();
    await expect(period.getByText('Aujourd’hui')).toHaveAttribute('aria-current', 'page');
    await period.getByText('24 h').click();
    await expect(page).toHaveURL(/\/admin\?range=24h$/);
    await expect(period.getByText('24 h')).toHaveAttribute('aria-current','page');
    await expect(page.locator('body')).toContainText('Europe/Madrid');
    assertNoClientErrors(errors);
  });
});
