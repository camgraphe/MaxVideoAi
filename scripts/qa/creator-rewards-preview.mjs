/** Browser smoke for the two local services started by scripts/creator-rewards-preview.ts. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const port = Number(process.argv[2] ?? 44620);
assert.ok(Number.isInteger(port) && port > 1023 && port < 65534, 'Expected a local preview port');
const site = 'http://127.0.0.1:' + port;
const chooser = 'http://127.0.0.1:' + (port + 1);
const browser = await chromium.launch();

try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(site + '/fr/createurs', { waitUntil: 'domcontentloaded' });
    const menu = page.getByRole('navigation', { name: 'Rubrique créateurs' });
    await expect(menu.getByRole('link', { name: 'Le programme' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Des crédits pour.*tes publications/s);
    const examples = page.locator('figure').getByRole('link', { name: /nouvel onglet/ });
    await expect(examples).toHaveCount(3);
    await page
      .locator('figure img')
      .evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    await page.getByRole('link', { name: 'Voir les récompenses' }).click();
    await expect(page).toHaveURL(/#recompenses$/);
    await page.locator('summary').filter({ hasText: 'Conditions du pilote' }).click();
    await expect(page.getByText('Les réseaux éligibles sont', { exact: false })).toBeVisible();
    const ready = page.waitForResponse(
      (response) => response.url() === site + '/api/creator-rewards/gallery',
    );
    await menu.getByRole('link', { name: 'Galerie' }).click();
    await expect(menu.getByRole('link', { name: 'Galerie' })).toHaveAttribute('aria-current', 'page');
    assert.equal((await ready).status(), 200);
    await page.waitForFunction(() => document.querySelector('article img')?.naturalWidth > 0);
    for (const name of ['TikTok', 'X', 'YouTube']) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.locator('article').first().locator('a').first()).toHaveAttribute(
        'aria-label',
        new RegExp(name),
      );
    }
    await page.getByRole('combobox', { name: 'Trier les posts' }).selectOption('date');
    await page.getByRole('button', { name: 'Tous les réseaux' }).click();
    await page.locator('article').first().locator('button').click();
    await page.getByRole('button', { name: 'Tous les comptes' }).click();
    await menu.getByRole('link', { name: 'Le programme' }).click();
    await expect(page.getByRole('heading', { name: /Des crédits pour/ })).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('link', { name: 'Demander une place' }).click();
    await expect(page.locator('main').getByRole('link', { name: 'Se connecter' })).toHaveAttribute(
      'href',
      /next=%2Ffr%2Fcreateurs%3Fvue%3Dcredits/,
    );
    await menu.getByRole('link', { name: 'Relier un post' }).click();
    await expect(page.locator('main').getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      /next=%2Ffr%2Fcreateurs%3Fvue%3Drelier/,
    );
    await page.close();
  }

  for (const role of ['creator', 'admin']) {
    const page = await browser.newPage();
    await page.goto(chooser);
    await page
      .getByRole('button', {
        name: role === 'creator' ? 'Entrer comme créateur' : 'Entrer comme membre de l’équipe',
      })
      .click();
    if (role === 'creator') {
      await expect(page).toHaveURL(site + '/fr/createurs?vue=credits');
      await expect(page.getByRole('heading', { name: 'Mes crédits créateurs' })).toBeVisible();
      await page
        .getByRole('navigation', { name: 'Rubrique créateurs' })
        .getByRole('link', { name: 'Relier un post' })
        .click();
      await expect(page.locator('main form input[required]')).toHaveCount(1);
      await expect(page.locator('main form input[type=url]')).toBeVisible();
      await page.getByText('Ajouter des détails facultatifs', { exact: true }).click();
    } else {
      await expect(page).toHaveURL(site + '/admin/creator-rewards');
      await expect(page.getByText('Comptes créateurs', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Filtrer les publications de cette page')).toBeVisible();
      const catalog = JSON.parse(
        await readFile(
          new URL('../../frontend/config/creator-reward-policies.json', import.meta.url),
          'utf8',
        ),
      );
      const original = catalog.versions[catalog.activeVersion];
      const simulator = page.getByRole('region', { name: 'Simuler un barème' });
      const total = simulator.locator('p[aria-live] strong');
      const before = await total.textContent();
      const writes = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().includes('/api/')) writes.push(request.url());
      });
      await simulator
        .getByRole('spinbutton', { name: 'Par création originale ($)' })
        .fill(String(original.originalCents / 100 + 1));
      await expect(total).not.toHaveText(before);
      await simulator.locator('summary').filter({ hasText: 'Paramètres du pilote' }).click();
      const exportButton = simulator.getByRole('button', { name: 'Exporter le barème proposé' });
      const budget = simulator.getByRole('spinbutton', { name: 'Enveloppe totale ($)' });
      const cap = simulator.getByRole('spinbutton', { name: 'Plafond par créateur ($)' });
      const welcome = simulator.getByRole('spinbutton', { name: 'À l’admission ($)' });
      const slots = simulator.getByRole('spinbutton', { name: 'Places dans le pilote' });
      const days = simulator.getByRole('spinbutton', { name: 'Validité des crédits de bienvenue (jours)' });
      await welcome.fill('0');
      await cap.fill('0');
      await expect(exportButton).toBeDisabled();
      await cap.fill(String(original.lifetimeCents / 100));
      await welcome.fill(String(original.welcomeCents / 100));
      await slots.fill('9007199254740992');
      await expect(exportButton).toBeDisabled();
      await slots.fill(String(original.admissions + 1));
      await days.fill('1.5');
      await expect(exportButton).toBeDisabled();
      await days.fill(String(original.welcomeDays + 2));
      await simulator
        .getByRole('spinbutton', { name: /Validité des crédits de publication/ })
        .fill(String(original.rewardDays + 3));
      await simulator
        .getByRole('spinbutton', { name: /Fenêtre de relevé/ })
        .fill(String(original.observationDays + 4));
      await budget.fill('0');
      await expect(exportButton).toBeDisabled();
      if (original.welcomeCents > 0) {
        const shortfall = (original.admissions + 1) * original.welcomeCents - 1;
        await budget.fill(String(shortfall / 100));
        await expect(exportButton).toBeDisabled();
      }
      const revisedBudgetCents = original.budgetCents + original.welcomeCents + 123;
      await budget.fill(String(revisedBudgetCents / 100));
      const monthly = simulator.getByRole('spinbutton', { name: 'Publications récompensées par créateur et par mois' });
      await monthly.fill('-1');
      await expect(exportButton).toBeDisabled();
      await monthly.fill(String(original.monthlyPostLimit + 1));
      const firstThreshold = simulator.getByRole('spinbutton', { name: 'Vues du palier 1', exact: true });
      await firstThreshold.fill('0');
      await expect(exportButton).toBeDisabled();
      await firstThreshold.fill(String(original.viewTiers[0].minViews));
      const award = simulator.getByRole('spinbutton', { name: 'Bonus du palier 1 ($)', exact: true });
      await award.fill('0.001');
      await expect(exportButton).toBeDisabled();
      await award.fill(String(original.viewTiers[0].bonusCents / 100));
      await expect(exportButton).toBeEnabled();
      const exported = page.waitForEvent('download');
      await simulator.getByRole('button', { name: 'Exporter le barème proposé' }).click();
      const download = await exported;
      assert.equal(download.suggestedFilename(), 'creator-reward-policies.json');
      const draft = JSON.parse(await readFile(await download.path(), 'utf8'));
      assert.deepEqual(draft.versions[catalog.activeVersion], original);
      assert.notEqual(draft.activeVersion, catalog.activeVersion);
      assert.equal(draft.versions[draft.activeVersion].originalCents, original.originalCents + 100);
      assert.equal(draft.versions[draft.activeVersion].monthlyPostLimit, original.monthlyPostLimit + 1);
      assert.equal(draft.versions[draft.activeVersion].admissions, original.admissions + 1);
      assert.equal(draft.versions[draft.activeVersion].welcomeDays, original.welcomeDays + 2);
      assert.equal(draft.versions[draft.activeVersion].rewardDays, original.rewardDays + 3);
      assert.equal(draft.versions[draft.activeVersion].observationDays, original.observationDays + 4);
      assert.equal(draft.versions[draft.activeVersion].budgetCents, revisedBudgetCents);
      assert.equal(draft.versions[draft.activeVersion].lifetimeCents, original.lifetimeCents);

      assert.deepEqual(writes, []);
      await simulator.getByRole('button', { name: 'Rétablir le barème du pilote' }).click();
      await expect(total).toHaveText(before);
    }
    await page.close();
  }
  console.log(
    'Creator rewards gallery, mobile layout, role access, simulator validation and budget export passed.',
  );
} finally {
  await browser.close();
}
