/** Browser smoke for the two local services started by scripts/creator-rewards-preview.ts. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, expect as browserExpect } from '@playwright/test';

const port = Number(process.argv[2] ?? 44620);
assert.ok(Number.isInteger(port) && port > 1023 && port < 65534, 'Expected a local preview port');
const built = process.argv.includes('--built');
const host = built ? 'localhost' : '127.0.0.1';
const site = `http://${host}:${port}`;
const chooser = `http://${host}:${port + 1}`;
const browser = await chromium.launch();
const expect = browserExpect.configure({ timeout: 30_000 });

// The real development server compiles each route on its first browser visit.
async function newPreviewPage(options) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(90_000);
  return page;
}

const modelRows = (section) => section.locator('dl > div').allTextContents();
const catalog = JSON.parse(await readFile(new URL('../../frontend/config/creator-reward-policies.json', import.meta.url), 'utf8'));
const original = catalog.versions[catalog.activeVersion];
const eligibleNetworks = Math.min(original.monthlyPostLimit, original.eligiblePlatforms.length);
let publicModelRows;

try {
  // The server-rendered page may be visible before the browser has downloaded React.
  const staticPage = await newPreviewPage({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  await staticPage.goto(site + '/fr/createurs');
  await expect(staticPage.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  await staticPage.locator('#recompenses > summary').click();
  await expect(staticPage.getByRole('button', { name: 'Ajouter un réseau' })).toBeDisabled();
  await staticPage.getByRole('link', { name: 'Voir Camping au bord du vide dans la galerie' }).click();
  await expect(staticPage.locator('#projection h2')).toHaveText('Camping au bord du vide');
  await expect(staticPage.getByRole('button', { name: /Lire le film/ })).toBeDisabled();
  if (!built) {
    await staticPage.goto(site + '/fr/createurs?vue=preparer');
    await expect(staticPage.getByRole('button', { name: 'Simuler la programmation' })).toBeDisabled();
  }
  await staticPage.close();

  for (const width of [320, 390, 873, 1440]) {
    const layout = await newPreviewPage({ viewport: { width, height: 900 } });
    await layout.goto(site + '/fr/createurs', { waitUntil: 'domcontentloaded' });
    const links = await layout.getByRole('navigation', { name: 'Rubrique créateurs' }).locator('a[href^="/"]')
      .evaluateAll((anchors) => anchors.map((anchor) => {
        const { left, right } = anchor.getBoundingClientRect();
        return { left, right };
      }));
    assert.ok(links.every(({ left, right }, index) => left >= (links[index - 1]?.right ?? 0) && right <= width),
      `The creator navigation must fit without overlapping at ${width}px`);
    await layout.close();
  }

  for (const width of [390, 1440]) {
    const page = await newPreviewPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(site + '/fr/createurs', { waitUntil: 'domcontentloaded' });
    const menu = page.getByRole('navigation', { name: 'Rubrique créateurs' });
    await expect(menu.getByRole('link', { name: 'Le programme' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Relie ta publication');
    await expect(page.getByRole('textbox', { name: 'Lien de ta publication' })).toBeInViewport();
    const featuredFilm = page.getByRole('link', { name: 'Voir Camping au bord du vide dans la galerie' });
    await featuredFilm.click();
    await expect(page).toHaveURL(/[?]vue=galerie&film=officiel-pr-067#projection$/);
    await expect(page.locator('#projection').getByRole('heading', { name: 'Camping au bord du vide' })).toBeVisible();
    await menu.getByRole('link', { name: 'Le programme' }).click();
    await page.locator('main img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    const calculator = page.getByRole('region', { name: 'Simule tes crédits' });
    await expect(calculator).toBeHidden();
    await page.locator('#recompenses > summary').click();
    const output = calculator.getByLabel('Estimation en crédits créateurs');
    await expect(output).toContainText('$');
    const tiers = calculator.getByRole('radio');
    if (eligibleNetworks && await tiers.count() > 1) {
      await expect(tiers.first()).toBeEnabled();
      await tiers.last().check();
      await expect(tiers.last()).toBeChecked();
      await tiers.first().check();
      await expect(tiers.first()).toBeChecked();
    }
    const increase = calculator.getByRole('button', { name: 'Ajouter un réseau' });
    if (eligibleNetworks > 1) {
      await increase.click();
      await expect(calculator.getByRole('group', { name: 'Réseaux de publication' })).toContainText('2');
    }
    const channels = page.getByRole('region', { name: 'Préparer ma publication' }).getByRole('radio');
    if (await channels.count()) {
      await channels.first().check();
      await expect(page.getByRole('heading', { name: /Avant de publier sur / })).toBeVisible();
    }
    await page.goto(site + '/fr/createurs#mode-createur');
    await expect(page).toHaveURL(/#mode-createur$/);
    const creatorMode = page.getByRole('region', { name: 'Générer avec tes crédits créateurs' });
    await expect(creatorMode).toBeInViewport();
    publicModelRows = await modelRows(creatorMode);
    const launch = creatorMode.getByRole('link', { name: 'Générer en mode créateur' });
    if (publicModelRows.length) {
      await expect(launch).toHaveAttribute('href', '/app?creator=1');
    } else {
      await expect(launch).toHaveCount(0);
      await expect(creatorMode.getByText(/momentanément suspendue/)).toBeVisible();
    }
    await page.goto(site + '/fr/createurs#recompenses');
    await expect(page.locator('#recompenses > summary')).toBeInViewport();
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
    await page.locator('article').first().getByRole('button', { name: /Filtrer les publications du compte/ }).click();
    await page.getByRole('button', { name: 'Tous les comptes' }).click();
    await menu.getByRole('link', { name: 'Le programme' }).click();
    await expect(page.getByRole('heading', { name: 'Relie ta publication' })).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const draftUrl = 'https://www.instagram.com/reel/LocalDraftOnly/';
    await page.getByRole('textbox', { name: 'Lien de ta publication' }).fill(draftUrl + '?igsh=tracking');
    await expect(page.getByText('Instagram détecté', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page).toHaveURL(site + '/fr/createurs?vue=relier');
    await expect(page.getByRole('textbox', { name: 'Lien de ta publication' })).toHaveValue(draftUrl);
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await expect(page).toHaveURL(/\/login\?.*next=%2Ffr%2Fcreateurs%3Fvue%3Drelier/);
    const signedIn = await page.request.post(chooser + '/creator', { headers: { Origin: chooser }, maxRedirects: 0 });
    assert.equal(signedIn.status(), 303);
    await page.goto(site + '/fr/createurs?vue=relier');
    await expect(page.getByRole('textbox', { name: 'Lien du post' })).toHaveValue(draftUrl);
    await expect(page.getByRole('button', { name: 'Envoyer le lien' })).toBeVisible();
    await page.context().clearCookies();
    await page.goto(site + '/fr/createurs');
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

  if (built) {
    const productionPage = await newPreviewPage();
    const response = await productionPage.goto(site + '/fr/createurs?vue=preparer');
    assert.equal(response.status(), 404);
    await expect(productionPage.getByRole('heading', { name: /Préparer un Short/ })).toHaveCount(0);
    await productionPage.close();
  } else {
    const publisher = await newPreviewPage({ viewport: { width: 390, height: 860 }, timezoneId: 'Europe/Madrid' });
    const outbound = [];
    publisher.on('request', (request) => {
      if (request.method() === 'POST' || /googleapis|youtube\.com/.test(request.url())) outbound.push(request.url());
    });
    await publisher.goto(site + '/fr/createurs?vue=preparer');
    await publisher.getByRole('heading', { name: 'Préparer un Short YouTube' }).waitFor();
    const localDate = await publisher.evaluate(() => {
      const future = new Date(Date.now() + 72 * 60 * 60 * 1000);
      const local = new Date(future.getTime() - future.getTimezoneOffset() * 60 * 1000);
      return local.toISOString().slice(0, 16);
    });
    await publisher.getByLabel('Date et heure locales').fill(localDate);
    await publisher.getByRole('button', { name: 'Simuler la programmation' }).click();
    await expect(publisher.getByRole('heading', { name: 'Programmation simulée' })).toBeVisible();
    const utc = await publisher.evaluate((date) => new Date(date).toISOString(), localDate);
    await expect(publisher.locator('time')).toHaveAttribute('datetime', utc);
    await publisher.getByRole('button', { name: 'Modifier le brouillon' }).click();
    await expect(publisher.getByLabel('Date et heure locales')).toHaveValue(localDate);
    await publisher.getByRole('radio', { name: 'Maintenant' }).check();
    await publisher.getByRole('button', { name: 'Simuler la mise en ligne' }).click();
    await expect(publisher.getByRole('heading', { name: 'Mise en ligne simulée' })).toBeVisible();
    assert.deepEqual(outbound, [], 'The publishing preview must not send requests to YouTube or reward endpoints');
    await publisher.close();

  }

  const models = JSON.parse(await readFile(new URL('../../frontend/config/creator-credit-models.json', import.meta.url), 'utf8'));
  if (models.length > 0) {
    const page = await newPreviewPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const submissions = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/generate') submissions.push(req.url());
    });
    const [quoted] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === '/api/preflight' && response.status() === 200),
      page.goto(site + '/app?creator=1&engine=seedance-2-5&resolution=1080p', { waitUntil: 'domcontentloaded' }),
    ]);
    await expect(page.getByText('Creator mode', { exact: true })).toBeVisible();
    assert.equal((await quoted.json()).ok, true);
    const cookies = page.getByRole('button', { name: 'Reject all' });
    if (await cookies.isVisible()) await cookies.click();
    const model = page.getByRole('button', { name: /^Change model/ });
    await model.click();
    const dialog = page.getByRole('dialog').filter({ has: page.getByRole('tab', { name: 'All models' }) });
    await dialog.getByRole('tab', { name: 'All models' }).click();
    const choices = dialog.getByRole('button', { name: /^Choose / });
    assert.deepEqual(
      (await choices.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).sort(),
      models.map(({ label }) => 'Choose ' + label).sort(),
    );
    await dialog.getByRole('button', { name: 'Choose ' + models[0].label, exact: true }).click();
    await expect(model).toContainText(models[0].label);
    const resolution = page.getByRole('button', { name: /^Resolution:/ });
    await resolution.click();
    for (const value of models[0].resolutions) await expect(page.getByText(value, { exact: true }).last()).toBeVisible();
    await expect(page.getByText('1080p', { exact: true })).toHaveCount(0);
    const last = models[0].resolutions.at(-1);
    await page.getByText(last, { exact: true }).last().click();
    await expect(resolution).toContainText(last);
    await page.getByRole('button', { name: 'Open MaxVideoAI menu' }).click();
    await page.getByRole('button', { name: 'Change workspace language' }).click();
    await page.getByRole('menuitemradio', { name: /Français/ }).click();
    await page.getByRole('button', { name: /Fermer ×/ }).click();
    await expect(page.getByText('Mode créateur', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/[?&]creator=1/);
    await page.getByRole('link', { name: 'Quitter le mode créateur' }).click();
    await expect(page).toHaveURL(site + '/app');
    assert.deepEqual(submissions, []);
    await page.close();
  }

  for (const role of ['creator', 'admin']) {
    const page = await newPreviewPage();
    await page.goto(chooser);
    await page
      .getByRole('button', {
        name: role === 'creator' ? 'Entrer comme créateur' : 'Entrer comme membre de l’équipe',
      })
      .click();
    if (role === 'creator') {
      await expect(page).toHaveURL(site + '/fr/createurs?vue=credits');
      const walletHeading = page.getByRole('heading', { name: 'Mes crédits créateurs' });
      await expect(walletHeading).toBeVisible();
      const wallet = page.locator('section').filter({ has: walletHeading }).last();
      assert.deepEqual(await modelRows(wallet), publicModelRows);
      const dashboard = await (await page.request.get(site + '/api/creator-rewards')).json();
      const available = dashboard.lots.some((lot) => lot.remainingCents > 0);
      const launch = wallet.getByRole('link', { name: 'Utiliser mes crédits' });
      if (available && publicModelRows.length) await expect(launch).toHaveAttribute('href', '/app?creator=1');
      else await expect(launch).toHaveCount(0);
      await page
        .getByRole('navigation', { name: 'Rubrique créateurs' })
        .getByRole('link', { name: 'Relier un post' })
        .click();
      await expect(page.locator('main form input[required]')).toHaveCount(1);
      await expect(page.locator('main form input[type=url]')).toBeVisible();
      await page.getByText('Ajouter des détails facultatifs', { exact: true }).click();
      const termsLink = page.getByRole('link', { name: 'Conditions du pilote' });
      if (!(await termsLink.isVisible())) await page.getByText('Participation au pilote', { exact: true }).click();
      await termsLink.click();
      const conditions = page.locator('#conditions-du-pilote');
      await expect(conditions).toHaveAttribute('open', '');
      await expect(conditions.getByRole('heading', { name: 'Vues prises en compte' })).toBeVisible();
    } else {
      await expect(page).toHaveURL(site + '/admin/creator-rewards');
      await expect(page.getByText('Comptes créateurs', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Filtrer les publications de cette page')).toBeVisible();
      const simulator = page.getByRole('region', { name: 'Simuler un barème' });
      await simulator.locator('summary').filter({ hasText: 'Budget et charge de la cohorte' }).click();
      const cohort = simulator.locator('details').filter({ hasText: 'Budget et charge de la cohorte' });
      await expect(cohort.getByText('Coût fournisseur estimé')).toBeVisible();
      await cohort.getByRole('spinbutton', { name: 'Part des crédits qui seraient utilisés (%)' }).fill('50');
      await cohort.getByRole('spinbutton', { name: 'Coût fournisseur pour 100 $ de crédits utilisés ($)' }).fill('40');
      await cohort.getByRole('spinbutton', { name: 'Minutes de contrôle manuel par publication' }).fill('6');
      await expect(cohort.getByText(/ h$/, { exact: false })).toBeVisible();
      await expect(cohort.getByText('À renseigner', { exact: true })).toHaveCount(0);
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
      const settings = simulator.locator('details').filter({ hasText: 'Paramètres du pilote' });
      await settings.locator('summary').click();
      assert.deepEqual(await modelRows(settings), publicModelRows);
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
    'Creator rewards gallery, mobile layout, creator-only catalog and quotes, role access, simulator validation and budget export passed.',
  );
} finally {
  await browser.close();
}
