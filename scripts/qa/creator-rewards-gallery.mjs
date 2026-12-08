/** Run against scripts/creator-rewards-preview.ts: node scripts/qa/creator-rewards-gallery.mjs [port] */
import assert from 'node:assert/strict';
import { chromium, expect as browserExpect } from '@playwright/test';

const port = Number(process.argv[2] ?? 44620);
assert.ok(Number.isInteger(port) && port > 1023 && port < 65535, 'Expected a local preview port');
const galleryUrl = 'http://127.0.0.1:' + port + '/fr/createurs?vue=galerie';
const expect = browserExpect.configure({ timeout: 30_000 });
const browser = await chromium.launch();

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(60_000);
  const errors = [];
  const filmRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('.mp4')) filmRequests.push(request.url());
  });

  const title = page.locator('#projection h2');
  const launch = page.getByRole('button', { name: /Lire le film/ });
  const dialog = page.getByRole('dialog');
  const catalogue = page.getByRole('region', { name: 'Les publications' });
  const cards = catalogue.getByRole('article');
  const search = catalogue.getByRole('searchbox');
  const nextChunk = (url) => url.pathname.startsWith('/_next/') && url.pathname.endsWith('.js');
  let loadChunks;
  const hydrationGate = new Promise((resolve) => {
    loadChunks = resolve;
  });
  await page.route(nextChunk, async (route) => {
    await hydrationGate;
    await route.continue();
  });
  await page.goto(galleryUrl, { waitUntil: 'commit' });
  try {
    await expect(title).toHaveText('Dix secondes pour échapper au monstre');
    await expect(launch).toBeDisabled();
    await expect(search).toBeDisabled();
    await expect(cards).toHaveCount(12);
    const gallery = page.getByRole('region', { name: 'Galerie des créateurs' });
    await expect(gallery.locator('button:enabled, select:enabled, input:enabled')).toHaveCount(0);
    await expect(gallery.getByRole('link', { name: 'Toutes les publications' })).toHaveAttribute(
      'href',
      '#catalogue-createurs',
    );
    await expect(cards.first().getByRole('link')).toHaveAttribute('href', /^https:/);
    await gallery.locator('details > summary').click();
    await expect(gallery.locator('details')).toHaveJSProperty('open', true);
  } finally {
    loadChunks();
  }
  await expect(launch).toBeEnabled();
  await page.unroute(nextChunk);
  await expect(page.getByRole('region', { name: 'Sélection de films' }).getByRole('button')).toHaveCount(5);
  await page.getByRole('button', { name: 'Film suivant à l’affiche' }).click();
  await expect(title).toHaveText('Mamie explique le parkour en sept pas');
  assert.deepEqual(filmRequests, [], 'Moving to the next poster must not start a film download');

  const filmCue = page.getByRole('button', { name: 'Lire « Camping au bord du vide » depuis la sélection' });
  await filmCue.focus();
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Camping au bord du vide');
  await expect(dialog).toHaveAccessibleName('Camping au bord du vide');
  await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0.2);
  const dimensions = await dialog.locator('video').evaluate((video) => [video.videoWidth, video.videoHeight]);
  assert.ok(dimensions[0] > 0 && dimensions[1] > dimensions[0], 'The browser decoded the portrait film');
  assert.ok(filmRequests.length);
  await expect(dialog.getByRole('link')).toHaveAttribute(
    'href',
    'https://www.instagram.com/reel/DezeGAgPMeT/',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(filmCue).toBeFocused();

  await expect(cards).toHaveCount(12);
  await catalogue.getByRole('button', { name: 'Afficher plus de publications' }).click();
  await expect(cards).toHaveCount(24);
  await catalogue.getByRole('button', { name: 'X', exact: true }).click();
  await expect(cards.first().getByRole('link').first()).toHaveAttribute('href', /^https:\/\/x\.com\//);
  await catalogue.getByRole('button', { name: 'Tous les réseaux' }).click();
  await search.fill('echapper');
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByRole('heading')).toHaveText('Dix secondes pour échapper au monstre');
  await search.fill('introuvable482');
  await expect(catalogue.getByRole('heading', { name: 'Aucune publication trouvée' })).toBeVisible();
  await catalogue.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(cards).toHaveCount(12);
  await cards
    .first()
    .getByRole('button', { name: /Filtrer les publications du compte/ })
    .click();
  await expect(catalogue.getByRole('combobox', { name: 'Filtrer par compte' })).toHaveValue('@maxvideo_ai');
  await catalogue.getByRole('button', { name: 'Tous les comptes' }).click();
  await catalogue.getByRole('combobox', { name: 'Trier les posts' }).selectOption('date');
  const dates = await cards
    .locator('time')
    .evaluateAll((nodes) => nodes.map((node) => Date.parse(node.dateTime)));
  assert.deepEqual(
    dates,
    [...dates].sort((a, b) => b - a),
  );

  await page.goto(galleryUrl + '&film=officiel-pr-067#projection');
  await expect(title).toHaveText('Camping au bord du vide');
  await page.goto(galleryUrl + '&film=unknown');
  await expect(title).toHaveText('Dix secondes pour échapper au monstre');
  const blockedFilm = '**/assets/creators/films/pr-088.mp4';
  await page.route(blockedFilm, (route) => route.abort());
  await launch.click();
  await expect(dialog.getByText('Le film n’a pas pu être chargé.')).toBeVisible();
  await expect(dialog.getByRole('link')).toHaveAttribute('href', /instagram\.com/);
  await page.unroute(blockedFilm);
  await dialog.getByRole('button', { name: 'Réessayer' }).click();
  await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0.2);
  await dialog.getByRole('button', { name: 'Fermer le lecteur' }).click();

  const galleryApi = '**/api/creator-rewards/gallery';
  const communityUrl = 'https://www.instagram.com/reel/different-work/';
  await page.route(galleryApi, (route) =>
    route.fulfill({
      json: {
        posts: [
          {
            author: '@artiste',
            platform: 'instagram',
            canonicalUrl: communityUrl,
            verifiedViews: null,
            observedAt: '2026-11-30T12:00:00Z',
            rewarded: true,
          },
        ],
      },
    }),
  );
  await page.reload();
  await search.fill('artiste');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Vues indisponibles');
  const communityLink = cards.first().getByRole('link').first();
  await expect(communityLink).toHaveAttribute('href', communityUrl);
  await expect(communityLink).toHaveAttribute('rel', /sponsored/);
  await expect(cards.first().getByRole('button', { name: /Lire/ })).toHaveCount(0);
  await page.unroute(galleryApi);
  await page.route(galleryApi, (route) => route.abort());
  await page.reload();
  await expect(catalogue.getByText(/récemment approuvées sont momentanément indisponibles/)).toBeVisible();
  await expect(launch).toBeVisible();
  await expect(cards).toHaveCount(12);

  for (const width of [320, 375, 390, 640, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Overflow at ' + width,
    );
    await expect(launch).toBeVisible();
  }
  assert.deepEqual(errors, []);
  console.log(
    'Creator gallery playback, keyboard, filters, recovery, deep links and responsive layouts passed.',
  );
} finally {
  await browser.close();
}
