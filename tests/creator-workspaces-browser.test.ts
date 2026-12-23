import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createCreatorWorkspaceFixture } from './helpers/creator-workspace-browser-fixture';
test('localized creator workspaces expose usable empty states on mobile and desktop without any API calls',async()=>{
  const fixture=await createCreatorWorkspaceFixture(),browser=await chromium.launch({headless:true}),evidence=process.env.CREATOR_WORKSPACE_EVIDENCE_DIR;
  if(evidence)await mkdir(evidence,{recursive:true});
  try{for(const locale of ['en','fr','es'])for(const tool of ['subtitles','lip-sync','product-photo-editor','product-video-editor','motion-transfer','video-focus-fix'])for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'}),errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    try{
      await page.goto(`${fixture.url}/${locale}/${tool}`);await page.locator('h1').waitFor({timeout:5000}).catch(error=>{throw new Error(`${locale}/${tool}: ${errors.join('; ')} ${error.message}`);});
      assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('video,audio').count(),0);assert.equal(await page.locator('img').count(),1);assert.match(await page.locator('img').getAttribute('src') ?? '',new RegExp(`/creator-art/${tool}-`));
      await page.locator('img').evaluate(image => image.decode());
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${locale}/${tool}/${width} overflow`);
      assert.ok(await page.locator('input[type=file]').count()>0);assert.ok(await page.locator('button:disabled').count()>0);
      const controls=await page.locator('input[type=file]:visible').evaluateAll(nodes=>nodes.map(node=>({label:node.getAttribute('aria-label'),height:node.getBoundingClientRect().height})));
      for(const control of controls){assert.ok(control.label);assert.ok(control.height>=44);}
      if(locale==='en'&&tool==='lip-sync'){await page.getByRole('button',{name:'Video',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Video',exact:true}).getAttribute('aria-pressed'),'true');}
      if(locale==='en'&&tool==='product-photo-editor'){await page.getByRole('button',{name:'Lighting',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Lighting',exact:true}).getAttribute('aria-pressed'),'true');
        const finish = page.getByLabel('Rendering', { exact: true });
        assert.equal(await finish.inputValue(), 'gpt-image-2-5-flare');
        await finish.selectOption({ label: 'Fine detail' });
        assert.equal(await finish.inputValue(), 'gpt-image-2-5-sunburst');
        await page.getByRole('button', { name: /Use example.*Last light/ }).click();
        assert.match(await page.locator('textarea').inputValue(), /narrow band of warm light/);
        await page.locator('summary').filter({hasText:'Advanced options'}).click();
        assert.ok(await page.locator('details[open] select').count() > 0);
      }
      if (tool === 'video-focus-fix') {
        assert.equal(await page.locator('ol').count(), 0);
        const strength = page.locator('select');
        assert.equal(await strength.count(), 1);
        assert.equal(await strength.inputValue(), 'normal');
        await strength.selectOption('strong');
        assert.equal(await strength.inputValue(), 'strong');
        assert.equal(await page.locator('textarea').count(), 0);
        await page.getByRole('button', { name: locale === 'es' ? 'Foto' : 'Photo', exact: true }).click();
        assert.equal(await page.locator('select').count(), 0);
        assert.equal(await page.locator('input[type=file]').getAttribute('accept'), 'image/*');
        await page.getByRole('button', { name: locale === 'fr' ? 'Vidéo' : 'Video', exact: true }).click();
        assert.equal(await page.locator('input[type=file]').getAttribute('accept'), 'video/*');
        assert.equal(await strength.inputValue(), 'normal');
      }
      if(evidence&&locale==='fr')await page.screenshot({path:join(evidence,`${tool}-${width}.png`),fullPage:true});
      assert.deepEqual(errors,[]);
    }finally{await page.close();}
  }}finally{await browser.close();await fixture.close();}
});

test('Focus Fix opens the shared timeline and plays the chosen original against the result at mobile width', async () => {
  const fixture = await createCreatorWorkspaceFixture({ focusWorkflow: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors: string[] = [], requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const operationId = '12345678-1234-4234-8234-123456789abc';
  const sourceUrl = `${fixture.url}/focus-source.mp4?signature=source`;
  const resultUrl = `${fixture.url}/focus-output.mp4?signature=result`;
  const asset = { type: 'asset', kind: 'video', assetId: `ma_${'1'.repeat(32)}` };
  const segment = { startSec: 1.5, endSec: 5.5 };
  let input: Record<string, unknown>;
  try {
    await page.route(/\/focus-(source|output)\.mp4\?signature=/, async (route) => {
      const body = await readFile(`tests/fixtures/studio-media/pattern-${route.request().url() === sourceUrl ? 'a' : 'b'}.mp4`);
      const match = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
      const start = match ? Number(match[1]) : 0, end = match?.[2] ? Math.min(Number(match[2]), body.length - 1) : body.length - 1;
      await route.fulfill({ status: match ? 206 : 200, contentType: 'video/mp4', body: body.subarray(start, end + 1), headers: {
        'Accept-Ranges': 'bytes', ...(match ? { 'Content-Range': `bytes ${start}-${end}/${body.length}` } : {}),
      } });
    });
    await page.route('**/api/tools/creator/**', async (route) => {
      const path = new URL(route.request().url()).pathname.split('/').at(-1)!;
      requests.push(path);
      if (path === 'prepare') {
        input = route.request().postDataJSON();
        return route.fulfill({ json: { ok: true, operationId, quote: { price: { amountCents: 40, currency: 'USD' }, expiresAt: '2099-01-01T00:00:00Z' } } });
      }
      if (path === 'confirm') return route.fulfill({ json: { ok: true, operationId, status: 'running' } });
      return route.fulfill({ json: { ok: true, operationId, status: 'completed', input,
        sourceMedia: [{ role: 'source', ref: asset, readUrl: sourceUrl, name: 'Plan test', durationSec: 6, segment }],
        result: { toolId: 'video-focus-fix', jobId: 'job-focus-fixture', version: 1, sourceAssets: [asset], outputs: [
          { asset: { ...asset, assetId: `ma_${'2'.repeat(32)}` }, kind: 'video', originalUrl: resultUrl, readUrl: resultUrl },
        ] },
      } });
    });
    await page.goto(`${fixture.url}/fr/video-focus-fix`);
    await page.locator('input[type=file]').setInputFiles('tests/fixtures/studio-media/pattern-a.mp4');
    await page.getByRole('button', { name: 'Choisir un passage', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.equal(await dialog.evaluate(el => el.getBoundingClientRect().width <= innerWidth), true);
    await dialog.getByRole('spinbutton', { name: 'Début (secondes)', exact: true }).fill('1.5');
    await dialog.getByRole('spinbutton', { name: 'Fin (secondes)', exact: true }).fill('5.5');
    await dialog.getByRole('button', { name: 'Lire le passage' }).click();
    await page.waitForFunction(() => {
      const video = document.querySelector<HTMLVideoElement>('[role=dialog] video');
      return video && !video.paused && video.readyState >= 2 && video.currentTime >= 1.5 && video.currentTime < 5.5;
    });
    await dialog.getByRole('button', { name: 'Pause', exact: true }).click();
    const evidence = process.env.CREATOR_WORKSPACE_EVIDENCE_DIR;
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: join(evidence, 'focus-fix-passage-390.png') });
    }
    await dialog.getByRole('button', { name: 'Utiliser ce passage' }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(requests, []);
    await page.getByRole('button', { name: 'Voir le prix', exact: true }).click();
    await page.getByRole('button', { name: /Confirmer le prix/ }).click();
    const play = page.getByRole('button', { name: /Lire les deux/ });
    await play.waitFor();
    assert.deepEqual(input!.inputs, [{ role: 'source', source: asset, segment }]);
    assert.deepEqual(requests, ['prepare', 'confirm', operationId]);
    await play.click();
    await page.waitForFunction(() => {
      const [original, corrected] = document.querySelectorAll('video');
      return original && corrected && original.currentTime >= 1.5 && corrected.currentTime > .2
        && Math.abs(original.currentTime - corrected.currentTime - 1.5) <= .2;
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await fixture.close(); }
});
