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
    heading: 'Insights',
    section: 'Activity over time',
  },
  {
    path: '/admin/jobs',
    heading: 'Generations',
    section: 'Review generation outcomes and resolve incidents.',
  },
  {
    path: '/admin/transactions',
    heading: 'Transactions',
    section: 'Mouvements',
  },
  {
    path: '/admin/mcp/openai',
    heading: 'Plugin OpenAI',
    section: 'Comptes avec solde à zéro signalé',
  },
  {
    path: '/admin/video-seo',
    heading: 'Video SEO watch pages',
    section: 'Eligible for the video sitemap',
  },
  {
    path: '/admin/settings',
    heading: 'Tous les outils',
    section: 'Utilise l’étoile pour garder un outil dans le menu.',
  },
  {
    path: '/admin/seo',
    heading: 'Search performance',
    section: 'Google Search Console',
  },
  {
    path: '/admin/membership',
    heading: 'Membership history',
    section: 'Membership discounts are retired.',
  },
  {
    path: '/admin/billing-products',
    heading: 'Billing products',
    section: 'Live fixed-product inventory',
  },
];

test.describe('admin smoke', () => {
  test.describe.configure({ mode: 'serial' });

  for (const route of smokeRoutes) {
    test(`${route.path} renders without client errors`, async ({ page }) => {
      const errors = trackClientErrors(page);
      await openAdminRoute(page, route.path);

      await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
      await expect(page.locator('body')).toContainText(route.section);

      assertNoClientErrors(errors);
    });
  }

  test('video seo remains stable in dark theme', async ({ page }) => {
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin/video-seo');

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
    });

    await expect(page.getByRole('heading', { level: 1, name: 'Video SEO watch pages' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Eligible for the video sitemap');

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
    const enabled = page.getByRole('checkbox', { name: 'Show the notice in the workspace' });
    await enabled.check();
    await page.route('**/api/admin/service-notice', async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Save failed' }) });
    });
    await page.getByRole('button', { name: 'Disable', exact: true }).click();
    await expect(enabled).toBeChecked();
    await expect(page.getByText('Save failed')).toBeVisible();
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

  test('overview charts fit the reading area and respond to keyboard and view changes', async ({page}) => {
    await openAdminRoute(page, '/admin?range=30d&focus=charges');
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
    await expect(page.getByRole('heading', { level: 1, name: 'Service notice' })).toBeVisible();
  });

  test('overview keeps the internal activity filter across periods and Insights', async ({ page }) => {
    await openAdminRoute(page, '/admin?range=24h');
    await expect(page.getByRole('link', { name: 'Hors admin' })).toBeVisible();

    await page.getByRole('link', { name: 'Hors admin' }).click();
    await expect(page).toHaveURL(/\/admin\?range=24h&excludeAdmin=0$/);
    await page.getByLabel('Période du rapport').getByText('Aujourd’hui').click();
    await expect(page).toHaveURL(/\/admin\?range=today&excludeAdmin=0$/);

    const accountsHref = await page.getByRole('link', { name: 'Comptes de la période' }).getAttribute('href');
    const accountsUrl = new URL(accountsHref ?? '', page.url());
    const cutoff = accountsUrl.searchParams.get('to');
    expect(cutoff).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(accountsUrl.searchParams.get('excludeAdmin')).toBe('0');

    await page.getByLabel('Détail des indicateurs').getByRole('link', { name: 'Historique et paiements' }).click();
    await expect(page).toHaveURL((url) =>
      url.pathname === '/admin/insights' &&
      url.searchParams.get('range') === 'today' &&
      url.searchParams.get('asOf') === cutoff &&
      url.searchParams.get('excludeAdmin') === '0'
    );
    await expect(page.getByRole('link', { name: 'Include internal activity' })).toBeVisible();
  });

  test('overview switches between Today and a rolling 24 hours', async ({ page }) => {
    const errors = trackClientErrors(page);
    await openAdminRoute(page, '/admin');
    const period = page.getByLabel('Période du rapport');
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
