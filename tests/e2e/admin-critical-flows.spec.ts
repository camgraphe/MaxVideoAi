import { expect, test, type Page } from '@playwright/test';
import {
  assertNoClientErrors,
  firstRowJobId,
  firstRowReceiptId,
  firstRowUserId,
  openAdminRoute,
  trackClientErrors,
} from './admin-helpers';

test.describe('admin critical flows', () => {
  test.describe.configure({ mode: 'serial' });

  test('quick user handoff opens a filtered directory', async ({ page }) => {
    const errors = trackClientErrors(page);
    const lookupValue = 'member@example.com';

    await openAdminRoute(page, '/admin');
    await page.getByRole('button',{name:'Rechercher dans l’admin'}).click();
    const search=page.getByRole('combobox',{name:'Recherche rapide'});
    await search.fill(lookupValue);
    await search.press('Enter');

    await expect(page).toHaveURL(/\/admin\/users\?search=/);
    await expect.poll(() => new URL(page.url()).searchParams.get('search')).toBe(lookupValue);
    await expect(page.getByPlaceholder('E-mail ou identifiant')).toHaveValue(lookupValue);

    // Even a long address should leave the last column reachable without moving the whole page.
    const email = 'long-directory-address-for-mobile-layout@example.invalid';
    await page.route(url => url.pathname === '/api/admin/users' && url.searchParams.get('search') === email, route =>
      route.fulfill({ json: {
        ok: true,
        users: [{
          id: '00000000-0000-4000-8000-000000000001', email, isAdmin: true,
          createdAt: '2026-01-03T08:30:00Z', lastSignInAt: null, confirmedAt: null,
          profileState: 'synced', appMetadata: null, userMetadata: null, factors: 0,
        }],
        pagination: { page: 1, perPage: 100, returned: 1, nextPage: null, totalMatches: 1 },
      } }),
    );
    await page.getByPlaceholder('E-mail ou identifiant').fill(email);
    const account = page.getByRole('link', { name: email, exact: true });
    await expect(account).toBeVisible();
    const grid = page.getByRole('region', { name: 'Comptes', exact: true });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const positions = await grid.evaluate(node => {
        node.scrollLeft = node.scrollWidth;
        const row = node.querySelector('tbody tr')!;
        const tableBounds = node.getBoundingClientRect();
        const accountBounds = row.firstElementChild!.getBoundingClientRect();
        const idBounds = row.lastElementChild!.getBoundingClientRect();
        const root = document.documentElement;
        return {
          pageOverflow: root.scrollWidth - root.clientWidth,
          pinned: Math.abs(accountBounds.left - tableBounds.left) <= 1,
          idVisible: idBounds.left >= accountBounds.right - 1 && idBounds.right <= tableBounds.right + 1,
        };
      });
      expect(positions).toEqual({ pageOverflow: 0, pinned: true, idVisible: true });
      await account.click({ trial: true });
    }

    assertNoClientErrors(errors);
  });

  test('users search can drill down to member detail', async ({ page }) => {
    const errors = trackClientErrors(page);

    await openAdminRoute(page, '/admin/users');
    const directoryState = await waitForUserDirectoryState(page);
    if (directoryState !== 'rows') {
      test.skip(true, 'requires Supabase service role data');
    }

    const userId = await firstRowUserId(page);
    expect(userId).not.toBe('');

    await page.getByPlaceholder('E-mail ou identifiant').fill(userId);
    await expect.poll(() => new URL(page.url()).searchParams.get('search')).toBe(userId);

    const row = page.locator('tbody tr').filter({ hasText: userId }).first();
    await expect(row).toBeVisible();
    await row.getByRole('link').click();

    await expect(page).toHaveURL(new RegExp(`/admin/users/${userId}$`));
    await expect(page.locator('body')).toContainText('Compte client');
    const requests:string[]=[];
    await page.route('**/api/admin/users/*/wallet',route=>{requests.push(route.request().method());return route.abort();});
    await page.getByRole('tab',{name:'Assistance'}).click();
    const amount=page.getByLabel('Montant en USD');
    if (await amount.count()) {
      await amount.fill('8,999');
      await page.getByRole('button',{name:'Vérifier le crédit'}).click();
      await expect(page.getByText('Saisissez un montant positif',{exact:false})).toBeVisible();
      await amount.fill('8,99');
      await page.getByRole('button',{name:'Vérifier le crédit'}).click();
      await expect(page.getByText('8,99 $',{exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Annuler'}).click();
      await expect(amount).toHaveValue('8,99');
      expect(requests).toEqual([]);
    }

    assertNoClientErrors(errors);
  });

  test('jobs filters are shareable and reset cleanly', async ({ page }) => {
    const errors = trackClientErrors(page);

    await openAdminRoute(page, '/admin/jobs');
    const jobId = await firstRowJobId(page);
    expect(jobId).not.toBe('');

    await page.getByLabel('Identifiant de génération').fill(jobId);
    await page.getByRole('button', { name: 'Filtrer', exact:true }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('jobId')).toBe(jobId);
    await expect(page.getByRole('button',{name:'Détail de '+jobId,exact:true})).toBeVisible();

    await page.getByRole('link', { name: 'Réinitialiser' }).click();
    await expect(page).toHaveURL(/\/admin\/jobs$/);
    await expect.poll(() => new URL(page.url()).searchParams.get('jobId')).toBe(null);

    assertNoClientErrors(errors);
  });

  test('job review respects hidden rows, shows audio on demand and cancelling cannot refund', async ({page})=>{
    const errors=trackClientErrors(page);
    const writes:string[]=[];
    const requests:string[]=[];
    const job={jobId:'synthetic-audio',userId:'synthetic-owner',engineLabel:'Studio audio',status:'completed',surface:'audio',
      createdAt:'2026-03-08T11:00:00Z',updatedAt:'2026-03-08T11:00:10Z',falOk:true,paymentOk:true,hasOutput:true,
      paymentStatus:'paid_wallet',outcome:'completed',totalChargeCents:100,totalRefundCents:0,netChargeCents:100,
      finalPriceCents:100,chargeCount:1,refundCount:0,currency:'USD',durationSec:5,receipts:[],timeline:[]};
    await page.route('**/api/admin/transactions/refund',route=>{writes.push('refund');return route.abort();});
    await page.route('**/api/admin/jobs/audit?*',route=>route.fulfill({json:{ok:true,jobs:[job,
      {...job,jobId:'hidden-audio',hiddenByUser:true}],nextCursor:null}}));
    await page.route('**/examples/test-tone.wav',route=>{
      const wav=Buffer.alloc(8044);
      wav.write('RIFF',0);wav.writeUInt32LE(8036,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
      wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);
      wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(8000,40);
      wav.fill(128,44);
      return route.fulfill({contentType:'audio/wav',body:wav});
    });
    await page.route('**/api/admin/videos/pending?*',route=>{
      requests.push(new URL(route.request().url()).searchParams.get('jobId')??'');
      return route.fulfill({json:{ok:true,videos:[{id:job.jobId,engineLabel:job.engineLabel,surface:'audio',
        media:[{kind:'audio',url:'/examples/test-tone.wav'}]}]}});
    });
    await openAdminRoute(page,'/admin/jobs');
    await page.getByRole('button',{name:'Actualiser les générations'}).click();
    await page.getByRole('button',{name:'Détail de synthetic-audio'}).click();
    expect(requests).toEqual([]);
    await page.getByRole('button',{name:'Rembourser le portefeuille'}).click();
    await page.getByRole('button',{name:'Annuler'}).click();
    expect(writes).toEqual([]);
    await page.getByRole('button',{name:'Prévisualiser le résultat'}).click();
    await expect.poll(()=>requests).toEqual(['synthetic-audio']);
    await expect(page.getByRole('dialog').locator('audio')).toBeAttached();
    await page.keyboard.press('Escape');
    await page.getByLabel('Afficher les masquées',{exact:false}).check();
    await page.getByRole('button',{name:'Détail de hidden-audio'}).click();
    await expect(page.getByText('Masquée par le client. Aperçu indisponible.')).toBeVisible();
    await expect(page.getByRole('button',{name:'Prévisualiser le résultat'})).toHaveCount(0);
    expect(requests).toEqual(['synthetic-audio']);
    expect(writes).toEqual([]);
    assertNoClientErrors(errors);
  });

  test('transactions history search is shareable and resolves receipt links', async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackClientErrors(page);

    await openAdminRoute(page, '/admin/transactions');
    const period = page.getByLabel('Période des transactions');
    await expect(period).toHaveValue('all');
    const receiptId = await firstRowReceiptId(page);
    expect(receiptId).not.toBe('');

    await page.getByLabel('Rechercher une transaction').fill(receiptId);
    await page.getByRole('button', {name:'Rechercher',exact:true}).click();
    await expect.poll(()=>new URL(page.url()).searchParams.get('q')).toBe(receiptId);
    await expect(page.locator('tbody tr').first()).toContainText(`#${receiptId}`);
    await page.goto(`/admin/transactions?receipt=${receiptId}`);
    await expect(page.getByRole('heading', { name: `Reçu #${receiptId}`, exact: true })).toBeVisible();

    assertNoClientErrors(errors);
  });

  test('pricing cockpit compares costs and previews a policy change', async ({ page }) => {
    test.setTimeout(90_000);
    const confirmRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/admin/pricing/confirm')) confirmRequests.push(request.url());
    });
    const [inventoryResponse] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/pricing/inventory'
        && response.request().method() === 'GET', { timeout: 45_000 }),
      openAdminRoute(page, '/admin/pricing'),
    ]);
    expect(inventoryResponse.status()).toBe(200);
    expect((await inventoryResponse.json()).ok).toBe(true);
    await expect(page.getByRole('heading', { level: 1, name: 'Tarifs', exact: true })).toBeVisible();
    await expect(page.getByRole('table',{name:'Prix client et coût fournisseur'})).toBeVisible();
    const desktop = page.viewportSize()!;
    const filters = page.getByRole('region', { name: 'Comparaison des prix' });
    await expect(filters.getByRole('combobox', { name: 'Fournisseur d’exécution' })).toBeVisible();
    for (const width of [320, 390, 700, 900]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await filters.evaluate(section => {
        const root = document.documentElement;
        const fields = [...section.querySelectorAll('select')];
        return {
          overflow: root.scrollWidth - root.clientWidth,
          clipped: fields.filter(field => field.scrollWidth > field.clientWidth + 1)
            .map(field => field.getAttribute('aria-label')),
        };
      });
      expect(layout, `Filter layout at ${width}px`).toEqual({ overflow: 0, clipped: [] });
      await filters.getByRole('button', { name: 'Réinitialiser les filtres et le tri' }).click({ trial: true });
    }
    await page.setViewportSize(desktop);
    await page.getByRole('tab', { name: 'Prix et marges', exact: true }).focus();
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: 'Historique' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: 'Prix et marges', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Image', exact: true }).click();
    await expect(page.locator('main tbody tr button').filter({ hasText: 'Seedream 5.0 Lite' })).toBeVisible();
    await page.getByRole('tab', { name: 'Règles' }).click();
    const inventory = page.getByTestId('pricing-policy-inventory');
    await expect(inventory.locator('tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await expect(inventory.locator('tbody tr').first().locator('td').last()).toContainText(/\$\d+\.\d{2}/);
    await expect(inventory).not.toContainText('$NaN');
    await page.getByLabel('Rechercher une règle').fill('no-such-engine-filter-test');
    await expect(inventory.getByText(/Aucune règle pour cette recherche/)).toBeVisible();
    await expect(page.getByLabel('Rechercher une règle')).toBeEditable();
    await page.getByLabel('Rechercher une règle').fill('seedance-2-5');
    await inventory.locator('tbody tr').first().getByRole('button').click();
    await expect(page.getByText('Paramètres de la règle', { exact: true })).toBeVisible();
    const margin = page.getByLabel('Marge (%)');
    await margin.fill(String(Number(await margin.inputValue()) + 5));
    const previewResponse = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/admin/pricing/preview' && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Prévisualiser la règle' }).click();
    const response = await previewResponse;
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.ok).toBe(true);
    expect(data.preview.rows.some((row: { deltaCents: number }) => row.deltaCents > 0)).toBe(true);
    const preview = page.getByRole('dialog');
    await expect(preview.getByText('Vérification du changement', { exact: true })).toBeVisible();
    await expect(preview.getByRole('columnheader', { name: 'Actuel', exact: true })).toBeVisible();
    await expect(preview.getByRole('columnheader', { name: 'Proposé', exact: true })).toBeVisible();
    await preview.getByRole('button', { name: 'Annuler' }).click();
    expect(confirmRequests).toEqual([]);
  });

  test('expired pricing inventory does not leave cached customer prices visible', async ({ page }) => {
    await openAdminRoute(page, '/admin/pricing');
    await expect(page.locator('main tbody tr button').filter({ hasText: 'Seedance 2.0 Mini' })).toBeVisible();
    await page.route('**/api/admin/pricing/inventory', (route) => route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'unauthorized', message: 'Session expired.' }),
    }));
    const refresh = page.getByRole('button', { name: 'Actualiser' });
    await expect(refresh).toBeEnabled();
    await refresh.click();
    await expect(page.getByText(/Tarifs indisponibles/)).toBeVisible();
    await expect(page.locator('main tbody tr button').filter({ hasText: 'Seedance 2.0 Mini' })).toHaveCount(0);
  });

  test('site placements support drag order and cancel without publishing changes', async ({ page }) => {
    const mutations: string[] = [];
    // Keep the opening separate from the two reorderable cards, and intercept
    // every playlist mutation so this interaction cannot publish any change.
    const items = ['Opening lead', 'Opening portrait', 'Opening side A', 'Opening side B',
      'First drag fixture', 'Second drag fixture'].map((prompt, index) => ({
      id: `drag-fixture-${index}`, engineId: 'wan-3', engineLabel: 'Wan 3', prompt,
      videoUrl: '/media/mcp/project-demo/watch-wan-3-prime-scroll.mp4', createdAt: '2026-09-29T00:00:00Z',
      outputWidth: index === 1 ? 720 : 1280, outputHeight: index === 1 ? 1280 : 720,
    }));
    const ids = items.map(item => item.id);
    const snapshot = { available: true, supported: true, openingAvailable: true, slug: 'family-fixture',
      isPublic: true, revision: 'r1', config: { mode: 'manual', openingIds: ids.slice(0, 4),
        orderedIds: ids, excludedIds: [] } };
    await page.route(/\/api\/admin\/playlists(?:\/[^?#]*)?(?:\?[^#]*)?$/, async (route) => {
      if (route.request().method() !== 'GET') {
        mutations.push(route.request().method());
        await route.abort();
        return;
      }
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/curation')) {
        await route.fulfill({ json: { ok: true, snapshot, initialIds: ids, selectedItems: items, selectedTotal: ids.length } });
      } else if (path.endsWith('/curation/candidates')) {
        await route.fulfill({ json: { ok: true, items, total: items.length, nextCursor: null } });
      } else {
        await route.continue();
      }
    });
    await openAdminRoute(page, '/admin/playlists');
    await expect(page.locator('[data-destination-picker]')).toBeVisible();
    const opening = page.locator('[data-opening-board] [data-opening-slot]');
    await expect(opening).toHaveCount(4);
    const openingBefore = await opening.allTextContents();
    const rows = page.locator('[data-selected-grid] [data-curation-item]');
    await expect(rows).toHaveCount(2);
    await expect(rows.getByText('First drag fixture', { exact: true })).toBeVisible();
    const order = () => rows.evaluateAll(cards => cards.map(card => card.getAttribute('data-curation-item')));
    const before = await order();
    await rows.first().dragTo(rows.nth(1), {
      sourcePosition: { x: 8, y: 35 },
      targetPosition: { x: 150, y: 65 },
    });
    await expect(page.locator('[data-draft-status]')).toHaveText('Modifications en cours');
    await expect.poll(order).toEqual([...before].reverse());
    await expect(opening).toHaveText(openingBefore);
    await page.getByRole('button', { name: 'Tout annuler', exact: true }).click();
    await expect.poll(order).toEqual(before);
    await expect(page.locator('[data-draft-status]')).toHaveText('Enregistré');
    await expect(opening).toHaveText(openingBefore);
    expect(mutations).toEqual([]);
  });

  test('gallery workbench keeps media visible, navigable and safe across widths', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const mutations: string[] = [];
    const mediaRequests: string[] = [];
    const candidateRequests: string[] = [];
    page.on('request', request => {
      if (request.url().endsWith('.mp4')) mediaRequests.push(request.url());
      if (request.url().includes('/curation/candidates')) candidateRequests.push(request.url());
    });
    const poster = (label: string, color: string) => `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="52%" text-anchor="middle" fill="white" font-size="80">${label}</text></svg>`
    )}`;
    const items = ['Lead', 'Portrait', 'Side A', 'Side B', 'Tail one', 'Tail two', 'Tail three', 'Tail four', 'Tail five', 'Tail six'].map((label, index) => ({
      id: ['lead', 'portrait', 'side-a', 'side-b', 'tail-1', 'tail-2', 'tail-3', 'tail-4', 'tail-5', 'tail-6'][index],
      engineId: 'wan-3', engineLabel: 'Wan 3', prompt: label,
      videoUrl: '/media/mcp/project-demo/watch-wan-3-prime-scroll.mp4',
      thumbUrl: poster(label, index === 1 ? '#7356b8' : '#3157a7'), createdAt: '2026-09-29T00:00:00Z',
      outputWidth: index === 1 ? 720 : 1280, outputHeight: index === 1 ? 1280 : 720,
    }));
    const ids = items.map(item => item.id);
    const snapshot = { available: true, supported: true, openingAvailable: true, slug: 'family-fixture',
      isPublic: true, revision: 'r1', config: { mode: 'manual', openingIds: ids.slice(0, 4), orderedIds: ids,
        excludedIds: [] } };
    await page.route(/\/api\/admin\/playlists\/[^/]+\/curation\/candidates/, async route => {
      const query = new URL(route.request().url()).searchParams;
      const exact = query.getAll('ids');
      const filtered = exact.length ? items.filter(item => exact.includes(item.id)) :
        query.get('format') === '9:16' ? items.filter(item => item.id === 'portrait') : items;
      await route.fulfill({ json: { ok: true, items: filtered, total: filtered.length, nextCursor: null } });
    });
    await page.route(/\/api\/admin\/playlists\/[^/]+\/curation$/, async route => {
      const method = route.request().method();
      if (method === 'GET') {
        await route.fulfill({ json: { ok: true, snapshot, initialIds: ids, selectedItems: items, selectedTotal: 10 } });
      } else if (method === 'POST') {
        mutations.push(method);
        await route.fulfill({ json: { ok: true, preview: { items, token: 'preview-fixture', revision: 'r1', effective: {
          total: 10, currentTotal: 10, firstPageIds: ids, addedCount: 0, removedCount: 0,
          suppressedSourceSlugs: [], openingFormats: ['16:9', '9:16', '16:9', '16:9'], warnings: [],
        } } } });
      } else {
        mutations.push(method);
        expect(JSON.parse(route.request().postData() ?? '{}').token).toBe('preview-fixture');
        await route.fulfill({ json: { ok: true, snapshot: { ...snapshot, revision: 'r2' } } });
      }
    });
    await page.route(/\/api\/admin\/video-seo\/[^/]+\/status$/, async route => {
      await route.fulfill({ json: { ok: true, status: 'not_selected', inVideoSitemap: false } });
    });
    await openAdminRoute(page, '/admin/playlists');
    const picker = page.locator('[data-destination-picker]');
    if (!(await picker.count())) test.skip(true, 'requires at least one connected destination');
    const board = page.locator('[data-opening-board]');
    await expect(board.locator('[data-opening-slot]')).toHaveCount(4);
    await expect(page.locator('[data-selected-grid] [data-curation-item]')).toHaveCount(6);
    await expect(page.locator('[data-explorer-overlay]')).toHaveCount(0);
    await page.setViewportSize({ width: 1152, height: 950 });
    await picker.locator('button[aria-haspopup]').click();
    const destinationMenu = page.getByRole('dialog', { name: 'Choisir une page' });
    await expect(destinationMenu).toBeVisible();
    const firstDestinationHit = await destinationMenu.locator('button[data-destination-id]').first().evaluate(button => {
      const box = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    });
    expect(firstDestinationHit, 'destination choices are not covered by save controls').toBe(true);
    const familiesToggle = destinationMenu.locator('[data-destination-section-toggle="families"]');
    await expect(familiesToggle).toBeVisible();
    if (await familiesToggle.getAttribute('aria-expanded') !== 'true') await familiesToggle.click();
    await expect(familiesToggle).toHaveAttribute('aria-expanded', 'true');
    const firstFamily = destinationMenu.locator('[data-destination-group="families"] button[data-destination-id]').first();
    await expect(firstFamily).toBeVisible();
    const familyLabel = await firstFamily.locator('span').nth(1).innerText();
    await firstFamily.click();
    await expect(destinationMenu).toHaveCount(0);
    await expect(picker.locator('button[aria-haspopup]')).toContainText(familyLabel);
    expect(mediaRequests).toHaveLength(0);
    expect(candidateRequests).toHaveLength(0);
    for (const width of [688, 960, 1440, 375]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1000 : 900 });
      const geometry = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        pickerTop: document.querySelector('[data-destination-picker]')!.getBoundingClientRect().top,
        boardTop: document.querySelector('[data-opening-board]')!.getBoundingClientRect().top,
        boardBottom: document.querySelector('[data-opening-board]')!.getBoundingClientRect().bottom,
      }));
      expect(geometry.overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      expect(geometry.pickerTop).toBeLessThan(geometry.boardTop);
      if (width === 688 || width === 960) expect(geometry.boardTop).toBeLessThan(400);
      if (width >= 960) expect(geometry.boardBottom - geometry.boardTop, `compact opening at ${width}px`).toBeLessThanOrEqual(width >= 1280 ? 460 : 310);
      const selectedColumns = await page.locator('[data-selected-grid] [data-curation-item]').evaluateAll(cards =>
        new Set(cards.map(card => Math.round(card.getBoundingClientRect().left))).size);
      expect(selectedColumns, `selected card columns at ${width}px`).toBe(width >= 1000 ? 4 : width >= 900 ? 3 : 2);
      if (width === 375) {
        const pickerWidths = await picker.evaluate(element => ({
          card: element.getBoundingClientRect().width,
          trigger: element.querySelector('button[aria-haspopup]')!.getBoundingClientRect().width,
        }));
        expect(pickerWidths.trigger / pickerWidths.card, 'mobile destination stays readable').toBeGreaterThan(0.85);
      }
      const slotsHaveVisibleControls = await board.locator('[data-opening-slot]').evaluateAll(cards => cards.every(card => {
        const cardBox = card.getBoundingClientRect();
        const footerBox = card.lastElementChild!.getBoundingClientRect();
        return footerBox.top < cardBox.bottom - 1 && footerBox.bottom <= cardBox.bottom + 1;
      }));
      expect(slotsHaveVisibleControls, `opening controls remain visible at ${width}px`).toBe(true);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const desktopCapture = testInfo.outputPath('gallery-workbench-desktop.png');
    await page.screenshot({ path: desktopCapture });
    await testInfo.attach('Desktop gallery workbench', { path: desktopCapture, contentType: 'image/png' });
    await board.getByRole('button', { name: 'Vue mobile' }).click();
    const previewColumnCount = await board.locator('[data-opening-slot]').evaluateAll(cards =>
      new Set(cards.map(card => Math.round(card.getBoundingClientRect().left))).size);
    expect(previewColumnCount, 'mobile preview uses two columns even in a wide browser').toBe(2);
    await board.getByRole('button', { name: 'Vue ordinateur' }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileCapture = testInfo.outputPath('gallery-workbench-mobile.png');
    await page.screenshot({ path: mobileCapture });
    await testInfo.attach('Mobile gallery workbench', { path: mobileCapture, contentType: 'image/png' });
    const add = page.getByRole('button', { name: 'Ajouter des vidéos', exact: true });
    await add.click();
    const explorer = page.getByRole('dialog', { name: 'Ajouter des vidéos' });
    await expect(explorer).toBeVisible();
    await expect.poll(() => candidateRequests.length).toBeGreaterThan(0);
    expect(Math.round((await explorer.boundingBox())!.width)).toBeGreaterThanOrEqual(374);
    await page.keyboard.press('Escape');
    await expect(explorer).toHaveCount(0);
    await expect(add).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await add.click();
    await expect(explorer).toBeVisible();
    const candidateColumns = await explorer.locator('[data-media-id]').evaluateAll(cards =>
      new Set(cards.map(card => Math.round(card.getBoundingClientRect().left))).size);
    expect(candidateColumns, 'search results retain readable two-column cards').toBe(2);
    await page.keyboard.press('Escape');
    await expect(explorer).toHaveCount(0);
    const inspect = page.getByRole('button', { name: /^Voir la vidéo ·/ }).first();
    await inspect.click();
    const inspector = page.getByRole('dialog', { name: 'Détails de la vidéo' });
    await expect(inspector).toBeVisible();
    await expect(inspector.locator('video')).toHaveCount(0);
    await expect(inspector).toContainText('Non sélectionnée pour le SEO');
    await inspector.getByRole('button', { name: 'Lire la vidéo' }).click();
    await expect(inspector.locator('video[preload="none"]')).toBeVisible();
    await expect(inspector.locator('video')).toBeFocused();
    await expect.poll(() => mediaRequests.length).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(inspector).toHaveCount(0);
    await expect(inspect).toBeFocused();
    const selected = page.locator('[data-curation-item="tail-1"]');
    await selected.locator('summary').click();
    await selected.getByRole('button', { name: 'Descendre la vidéo 1' }).click();
    await page.getByRole('button', { name: 'Vérifier les changements' }).click();
    const preview = page.getByRole('dialog', { name: 'Aperçu de la page' });
    await expect(preview).toContainText('Première page · jusqu’à 24 vidéos');
    await preview.getByRole('button', { name: 'Enregistrer la sélection' }).click();
    await expect(page.locator('[data-draft-status]')).toHaveText('Enregistré');
    expect(mutations).toEqual(['POST', 'PUT']);
  });

  test('retired membership tiers remain readable without editing or applying changes', async ({ page }) => {
    const errors = trackClientErrors(page);
    const mutations: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/admin/membership') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        mutations.push(request.method());
      }
    });

    await openAdminRoute(page, '/admin/membership');
    await expect(page.getByRole('heading', { level: 1, name: 'Anciennes adhésions' })).toBeVisible();
    await expect(page.getByText('Les remises liées aux adhésions ont pris fin.', { exact: false })).toBeVisible();
    const membershipState = await waitForMembershipState(page);
    expect(membershipState).not.toBe('timeout');
    const inventory = page.getByTestId('membership-tier-inventory');
    if (membershipState === 'rows') {
      await expect(inventory.locator('dl')).toHaveCount(3);
      await expect(inventory).toContainText('Ancienne remise');
    }
    await expect(inventory.locator('input, select, textarea')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /prévisualiser|confirmer|restaurer|preview all tier changes|confirm and apply|rollback/i })
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled();
    expect(mutations).toEqual([]);
    assertNoClientErrors(errors);
  });

  test('billing products filter, preview, and cancel without applying', async ({ page }) => {
    // Include the cold preview-route compilation and the real database response.
    test.setTimeout(60_000);
    const errors = trackClientErrors(page);
    const confirmRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/admin/billing-products/confirm') {
        confirmRequests.push(request.url());
      }
    });

    await openAdminRoute(page, '/admin/billing-products');
    const productState = await waitForBillingProductState(page);
    if (productState === 'timeout') throw new Error('Timed out waiting for billing products to render.');
    if (productState === 'unavailable') test.skip(true, 'requires configured billing product database access');
    if (productState === 'empty') test.skip(true, 'requires live billing product rows');

    const inventoryTable = page.getByTestId('billing-products-inventory');
    const firstRow = inventoryTable.locator('tbody tr').first();
    const productKey = (await firstRow.locator('span.font-mono').textContent())?.trim() ?? '';
    if (productKey) {
      await page.getByLabel('Rechercher un produit facturé').fill(productKey);
      await expect(inventoryTable.locator('tbody tr').first()).toContainText(productKey);
      await page.getByLabel('Rechercher un produit facturé').fill('');
    }

    await firstRow.click();
    const priceInput = page.getByLabel('Prix du produit en centimes');
    const currentPrice = Number(await priceInput.inputValue());
    await priceInput.fill('');
    await page.getByRole('button', { name: 'Prévisualiser le produit' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Indiquez un montant entier' }).first()).toBeVisible();
    await expect(page.getByRole('dialog',{ name: /^Modification de prix ·/ })).toHaveCount(0);
    expect(confirmRequests).toEqual([]);
    await priceInput.fill(String(currentPrice + 1));
    const previewResponse = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/admin/billing-products/preview' && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Prévisualiser le produit' }).click();
    const response = await previewResponse;
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.ok).toBe(true);
    expect(data.preview.domain).toBe('billing_product');
    expect(data.preview.targetId).toBe(productKey);
    expect(data.preview.currentState.unitPriceCents).toBe(currentPrice);
    expect(data.preview.proposedState.unitPriceCents).toBe(currentPrice + 1);
    expect(data.preview.rows[0].deltaCents).toBe(1);

    const dialog = page.getByRole('dialog', { name: /^Modification de prix ·/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Vérification du changement', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('columnheader', { name: 'Actuel', exact: true })).toBeVisible();
    await expect(dialog.getByRole('columnheader', { name: 'Proposé', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Confirmer et appliquer maintenant' })).toBeVisible();
    await expect(dialog.getByLabel('Changements du produit')).toContainText(productKey);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();
    expect(confirmRequests).toEqual([]);

    assertNoClientErrors(errors);
  });
});

async function waitForUserDirectoryState(page: Page) {
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    if (
      await page
        .getByText('Annuaire Supabase non configuré.')
        .isVisible()
        .catch(() => false)
    ) {
      return 'warning' as const;
    }

    if (
      await page
        .getByText('Aucun utilisateur trouvé')
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return 'empty' as const;
    }

    if ((await page.locator('tbody tr').count()) > 0) {
      return 'rows' as const;
    }

    await page.waitForTimeout(250);
  }

  return 'empty' as const;
}

async function waitForMembershipState(page: Page) {
  // Match the suite's readiness allowance; cold inventory reads exceeded 10 s in CI.
  const deadline = Date.now() + 15_000;
  const inventory = page.getByTestId('membership-tier-inventory');

  while (Date.now() < deadline) {
    if (
      await page
        .getByText(/membership database is unavailable|Archives indisponibles/i)
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return 'unavailable' as const;
    }
    if ((await inventory.locator('dl').count()) === 3) return 'rows' as const;
    if (
      await page
        .getByText('Anciennes adhésions indisponibles.')
        .isVisible()
        .catch(() => false)
    ) {
      return 'empty' as const;
    }
    await page.waitForTimeout(250);
  }

  return 'timeout' as const;
}

async function waitForBillingProductState(page: Page) {
  const deadline = Date.now() + 15_000;
  const inventoryTable = page.getByTestId('billing-products-inventory');
  while (Date.now() < deadline) {
    if (
      await page
        .getByText(/billing product database is unavailable|Catalogue indisponible/i)
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return 'unavailable' as const;
    }
    if ((await inventoryTable.locator('tbody tr').count()) > 0) return 'rows' as const;
    if (
      await page
        .getByText('Catalogue des produits indisponible.')
        .isVisible()
        .catch(() => false)
    ) {
      return 'empty' as const;
    }
    await page.waitForTimeout(250);
  }
  return 'timeout' as const;
}
