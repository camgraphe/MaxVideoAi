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
    const ready = page.waitForResponse(
      (response) => response.url() === site + '/api/creator-rewards/gallery',
    );
    await page.goto(site + '/fr/createurs', { waitUntil: 'domcontentloaded' });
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
    const menu = page.getByRole('navigation', { name: 'Rubrique créateurs' });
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
      await expect(page.getByRole('combobox', { name: /Création/ })).toBeVisible();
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
      const exported = page.waitForEvent('download');
      await simulator.getByRole('button', { name: 'Exporter le barème proposé' }).click();
      const download = await exported;
      assert.equal(download.suggestedFilename(), 'creator-reward-policies.json');
      const draft = JSON.parse(await readFile(await download.path(), 'utf8'));
      assert.deepEqual(draft.versions[catalog.activeVersion], original);
      assert.notEqual(draft.activeVersion, catalog.activeVersion);
      assert.equal(draft.versions[draft.activeVersion].originalCents, original.originalCents + 100);
      assert.deepEqual(writes, []);
      await simulator.getByRole('button', { name: 'Rétablir les montants du pilote' }).click();
      await expect(total).toHaveText(before);
    }
    await page.close();
  }
  console.log(
    'Creator rewards gallery, network filters, mobile layout, auth returns and both preview roles passed.',
  );
} finally {
  await browser.close();
}
