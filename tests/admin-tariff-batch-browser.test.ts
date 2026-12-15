import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import tailwindConfig from '../frontend/tailwind.config';
import { withTariffBatchFixture } from './helpers/tariff-batch-postgres-fixture';
import { klingBatchClasses } from '../frontend/server/pricing-admin/tariff-batches/kling';
import { gpt26RasterProposal } from '../frontend/server/pricing-admin/tariff-batches/gpt26';
import { previewTariffBatch, confirmTariffBatch, readTariffBatch, reconcileTariffBatch, listTariffBatches } from '../frontend/server/pricing-admin/tariff-batches/service';

const frontend = join(process.cwd(), 'frontend'), requireFrontend = createRequire(join(frontend, 'package.json'));
const actor = '11111111-1111-4111-8111-111111111111';
test('native batch UI applies one real transaction and recovers a lost response on reload without resubmitting', { timeout: 120_000 }, async () => withTariffBatchFixture(async ({ db }) => {
  const source = `import React from 'react'; import {createRoot} from 'react-dom/client';
    import {TariffBatchPanel} from './app/(core)/admin/pricing/_components/TariffBatchPanel.client';
    createRoot(document.getElementById('root')).render(<main className="admin-workspace p-4"><TariffBatchPanel /></main>);`;
  const bundle = await build({ absWorkingDir: frontend, bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic',
    define: { 'process.env': '{"NODE_ENV":"production"}' }, write: false, stdin: { contents: source, loader: 'tsx', resolveDir: frontend }, tsconfig: join(frontend, 'tsconfig.json') });
  const styles = await Promise.all(['app/globals.css', 'src/styles/tokens.css', 'components/admin-system/shell/admin-workspace.css'].map(p => readFile(join(frontend, p), 'utf8')));
  const css = await requireFrontend('postcss')([requireFrontend('tailwindcss')({ ...tailwindConfig,
    content: [...tailwindConfig.content.map((p: string) => join(frontend, p)), { raw: source, extension: 'tsx' }],
  })]).process(styles.join('\n').replace(/@(import|config)[^;]+;/g, ''), { from: join(frontend, 'app/globals.css') });
  const posts: string[] = []; let dropConfirm = true; let currentActor = actor;
  const server = createServer(async (req, res) => {
    try {
      if (req.url?.startsWith('/api/')) {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
        if (req.method === 'POST') posts.push(req.url);
        const path = req.url.split('?')[0]; let payload;
        if (path.endsWith('/preview')) payload = { operation: await previewTariffBatch(body, currentActor) };
        else if (path.endsWith('/confirm')) {
          payload = { operation: await confirmTariffBatch(body.operationId, body.fingerprint, currentActor, () => {}) };
          // A gateway loses the successful body. Unlike a bare socket close, this prevents Chromium's automatic transport retry.
          if (dropConfirm) { dropConfirm = false; res.statusCode = 503; res.end(''); return; }
        } else if (path.endsWith('/status')) payload = { operation: await readTariffBatch(new URL(req.url, 'http://localhost').searchParams.get('operationId')!, currentActor) };
        else if (path.endsWith('/reconcile')) payload = { operation: await reconcileTariffBatch(body.operationId, currentActor) };
        else payload = { actorId: currentActor, enabled: true, classes: [...klingBatchClasses(), ...klingBatchClasses('kling-v4-flash')].map(({ key, selector }) => ({ key, selector })), operations: await listTariffBatches(currentActor) };
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, ...payload })); return;
      }
      res.setHeader('Content-Type', req.url === '/fixture.js' ? 'text/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html');
      res.end(req.url === '/fixture.js' ? bundle.outputFiles[0].text : req.url === '/fixture.css' ? css.css : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>');
    } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ ok: false, message: (error as Error).message })); }
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage(); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${address.port}`);
    await page.locator('summary').filter({ hasText: /^Changer plusieurs tarifs$/ }).click({ timeout: 5000 }).catch(async e => { throw new Error(`${e.message}; browser errors: ${errors.join('; ')}; body: ${await page.locator('body').innerText()}`); });
    const selectAll = page.getByRole('button', { name: 'Cocher les 339 variantes', exact: true });
    const selectVisible = page.getByRole('button', { name: 'Cocher les variantes visibles', exact: true });
    const batchResolution = page.getByLabel('Résolution', { exact: true });
    await selectAll.waitFor();
    assert.equal(await selectAll.isDisabled(), true);
    assert.equal(await selectVisible.isDisabled(), true);
    await batchResolution.selectOption('4k');
    await selectVisible.click();
    await page.getByLabel('Motif du changement').fill('Review native 4K only');
    await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
    await page.getByText('0 à créer · 0 à modifier · 113 sans changement · 0 conflit', { exact: true }).waitFor();
    assert.equal(await page.locator('[data-batch-review-row]').count(), 113);
    assert.equal((await db.pool.query('SELECT count(*) FROM app_pricing_change_events')).rows[0].count, '0');
    await page.getByRole('button', { name: 'Tout décocher', exact: true }).click();
    await batchResolution.selectOption('720p');
    await selectVisible.click();
    await batchResolution.selectOption('1080p');
    await selectVisible.click();
    await batchResolution.selectOption('4k');
    assert.equal(await selectVisible.isDisabled(), true);
    await page.getByLabel('Motif du changement').fill('Local browser qualification');
    await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
    await page.getByText('226 à créer · 0 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
    assert.equal(await page.locator('[data-batch-review-row]').count(), 226);
    // Any draft change revokes the previously reviewed approval.
    await page.getByLabel('Coefficient LIST').fill('1.60');
    assert.equal(await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).count(), 0);
    await page.getByLabel('Coefficient LIST').fill('1.50');
    await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).click();
    await page.getByText(/Response unavailable/).waitFor({timeout: 5000}).catch(async e => { throw new Error(`${e.message}; posts=${JSON.stringify(posts)}; body=${(await page.locator('body').innerText()).slice(0,1500)}`); });
    assert.equal(posts.filter(p => p.endsWith('/confirm')).length, 1);
    assert.equal(await page.getByRole('button', {name: 'Nouveau lot', exact: true}).count(), 0);
    await page.reload();
    await page.getByText('Appliqué', { exact: true }).first().waitFor();
    assert.equal(posts.filter(p => p.endsWith('/confirm')).length, 1);
    assert.equal((await db.pool.query('SELECT count(*) FROM app_pricing_change_events')).rows[0].count, '226');
    await page.getByRole('button', { name: 'Nouveau lot', exact: true }).click();
    await page.getByLabel('Saisie des prix').selectOption('explicit');
    await page.getByLabel('Document JSON du lot').fill(JSON.stringify({ schemaVersion: 1, modelId: 'kling-v4', intent: 'replace_selected', reason: 'Explicit local replacement',
      pricing: { kind: 'explicit' }, selections: [{ selector: klingBatchClasses()[0].selector, price: { kind: 'fixed', customerCents: 999 } }] }));
    await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
    await page.getByText('0 à créer · 1 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).click();
    await page.getByText('Appliqué', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Prévisualiser le retour', exact: true }).first().click();
    await page.getByText('0 à créer · 1 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
    assert.equal(posts.filter(p => p.endsWith('/confirm')).length, 2, 'rollback is preview-only until explicit confirmation');
    await page.getByText('Plan complet avant et après', {exact: true}).click();
    assert.match(await page.locator('[data-batch-plan]').innerText(), /"previousCell"/);
    assert.match(await page.locator('[data-batch-plan]').innerText(), /"version"/);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no document overflow at ${width}`);
      if (process.env.TARIFF_BATCH_EVIDENCE_DIR) { await mkdir(process.env.TARIFF_BATCH_EVIDENCE_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.TARIFF_BATCH_EVIDENCE_DIR, `batch-${width}.png`), fullPage: true }); }
    }
    await page.getByRole('button', { name: 'Nouveau lot', exact: true }).click();
    await page.getByLabel('Saisie des prix').selectOption('recipe');
    await page.getByLabel('Modèle du lot', { exact: true }).selectOption('kling-v4-flash', { timeout: 5000 });
    assert.equal(await page.getByLabel('Coefficient LIST').inputValue(), '1.30');
    await page.getByRole('button', { name: 'Cocher les 72 variantes', exact: true }).click();
    await page.getByLabel('Motif du changement').fill('Approved Flash launch prices');
    await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
    await page.getByText('72 à créer · 0 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
    await page.getByText(/Kling 4.0 Flash · 72 sur 72 variantes/).waitFor();
    const v4Before = (await db.pool.query("SELECT * FROM app_customer_tariff_cells WHERE selector_json->>'engineId' = 'kling-v4' ORDER BY id")).rows;
    await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).click();
    await page.getByText('Appliqué', { exact: true }).first().waitFor();
    assert.equal((await db.pool.query("SELECT count(*) FROM app_customer_tariff_cells WHERE selector_json->>'engineId' = 'kling-v4-flash'")).rows[0].count, '72');
    assert.deepEqual((await db.pool.query("SELECT * FROM app_customer_tariff_cells WHERE selector_json->>'engineId' = 'kling-v4' ORDER BY id")).rows, v4Before);
    for (const variant of ['flare', 'sunburst']) {
      await page.getByRole('button', { name: 'Nouveau lot', exact: true }).click();
      await page.getByLabel('Saisie des prix').selectOption('explicit');
      const approved = JSON.parse(await readFile(join(process.cwd(), `docs/launch/2026-11-05-model-refresh/gpt26-tariffs/gpt-image-2-6-${variant}-01.json`), 'utf8'));
      // The complete first operation exercises the maximum request, review and transaction size.
      await page.getByLabel('Document JSON du lot').fill(JSON.stringify(approved));
      await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
      await page.getByText('226 à créer · 0 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
      await page.getByText(new RegExp(`GPT Image 2.6 ${variant === 'flare' ? 'Flare' : 'Sunburst'} · 226 sur 1044 variantes`)).waitFor();
      await page.getByRole('note').filter({ hasText: 'L’estimation fournisseur couvre seulement les images produites.' }).waitFor();
      const firstRow = page.locator('[data-batch-review-row]').first();
      assert.match(await firstRow.innerText(), /1 image\(s\) · high/);
      assert.match(await firstRow.innerText(), /1 référence\(s\)/);
      assert.match(await firstRow.innerText(), /Après · \$0\.13/);
      assert.match(await firstRow.innerText(), /Estimation LIST des sorties/);
      assert.doesNotMatch(await firstRow.innerText(), /Without video input/);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      }
      await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).click();
      await page.getByText('Appliqué', { exact: true }).first().waitFor();
      assert.equal((await db.pool.query("SELECT count(*) FROM app_customer_tariff_cells WHERE selector_json->>'engineId' = $1", [`gpt-image-2-6-${variant}`])).rows[0].count, '226');
      await page.getByRole('button', { name: 'Nouveau lot', exact: true }).click();
      await page.getByLabel('Saisie des prix').selectOption('explicit');
      await page.getByLabel('Document JSON du lot').fill(JSON.stringify(gpt26RasterProposal(`gpt-image-2-6-${variant}` as 'gpt-image-2-6-flare' | 'gpt-image-2-6-sunburst')));
      await page.getByRole('button', { name: 'Prévisualiser le lot', exact: true }).click();
      await page.getByText('24 à créer · 0 à modifier · 0 sans changement · 0 conflit', { exact: true }).waitFor();
      const rasterRow = page.locator('[data-batch-review-row]').first();
      assert.match(await rasterRow.innerText(), /conservative output image tokens/);
      assert.match(await rasterRow.innerText(), /reference image outputs/);
      assert.match(await rasterRow.innerText(), /Estimation LIST prudente des sorties/);
      assert.doesNotMatch(await rasterRow.innerText(), /billable seconds/);
      await page.getByRole('button', { name: 'Confirmer le lot', exact: true }).click();
      await page.getByText('Appliqué', { exact: true }).first().waitFor();
      assert.equal((await db.pool.query("SELECT count(*) FROM app_customer_tariff_cells WHERE selector_json->>'engineId' = $1", [`gpt-image-2-6-${variant}`])).rows[0].count, '250');
    }
    const firstActorSaved = await page.evaluate(actor => localStorage.getItem(`admin.tariff-batch.operation.v1.${actor}`), actor);
    assert.ok(firstActorSaved);
    currentActor = '22222222-2222-4222-8222-222222222222';
    await page.reload();
    await page.locator('summary').filter({hasText: /^Changer plusieurs tarifs$/}).click();
    await page.getByRole('button', {name: 'Cocher les 339 variantes', exact: true}).waitFor();
    assert.equal(await page.getByText(/La confirmation est en attente/).count(), 0);
    assert.equal(await page.evaluate(actor => localStorage.getItem(`admin.tariff-batch.operation.v1.${actor}`), actor), firstActorSaved);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise<void>(done => server.close(() => done())); }
}));
