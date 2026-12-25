import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { bundleClientFlow } from './helpers/client-flow-dom';
import { LIVE_PRICING_POLICY_REVISION, PRICING_POLICY_HEADER } from '../frontend/src/lib/membership-policy';

const artwork = '/assets/tools/atelier-v1/derby.webp';
const plate = '/assets/tools/atelier-v1/rink.webp';
const signedSource = '/source.mp4?signature=source';
const signedThumbnail = '/source-thumb.webp?signature=thumb';
const renewedThumbnail = '/source-thumb.webp?signature=renewed';
const readAccessRef = { type: 'legacy', assetId: 'source', kind: 'video' };

test('background removal shows a still when empty, while importing and after rendering', async () => {
  const bundle = await bundleClientFlow(`
    import {createRoot} from 'react-dom/client';
    import {BackgroundRemovalSession} from './src/components/tools/BackgroundRemovalWorkspace';
    createRoot(document.getElementById('root')).render(<BackgroundRemovalSession auth={{loading:false,user:{id:'owner'}}}/>);
  `, {
    '@/components/HeaderBar': 'export const HeaderBar=()=>null;',
    '@/components/AppSidebar': 'export const AppSidebar=()=>null;',
    '@/components/library/ToolMediaHandoff.client': 'export const ToolMediaHandoff=()=>null;',
    '@/components/library/MediaDestinationActions.client': 'export const MediaDestinationActions=()=>null;',
    '@/hooks/useRequireAuth': 'export const useRequireAuth=()=>({loading:false,user:null});',
    '@/lib/i18n/I18nProvider': 'export const useI18n=()=>({locale:"fr",t:key=>key==="workspace.backgroundRemoval"?{saved:"Enregistré dans Médias."}:null});',
    'next/image': 'export default ({fill,fetchPriority,...props})=><img {...props} />;',
    'next/link': 'export default ({href,children})=><a href={href}>{children}</a>;',
    '@/lib/authFetch': 'export const authFetch=fetch;',
    '@/lib/owned-auth-fetch': 'export const ownedAuthFetch=(input,_owner,init)=>fetch(input,init);',
    '@/lib/api': `
      const history=new URLSearchParams(location.search).get('history');
      const stableJobs=history==='1' ? [{
        jobId:'legacy-result', status:'completed', videoUrl:'/legacy-result.mp4',
        engineLabel:'Background removal', createdAt:'2026-01-01T00:00:00Z',
      }] : history ? [{
        jobId:'webm-result', status:'completed', videoUrl:'/result.webm', thumbUrl:'/result-thumb.webp',
        engineLabel:'Background removal', createdAt:'2026-01-02T00:00:00Z',
        settingsSnapshot:{ controls:{ outputCodec:'webm_vp9', backgroundColor:history, preserveAudio:true } },
      }] : [];
      const mutate=async()=>{};
      export const useInfiniteJobs=()=>({stableJobs,mutate});
      export const getJobStatus=async()=>null;
      export const saveAssetToLibrary=async()=>null;
      export const runBackgroundRemovalTool=async input=>{
        if(input.videoUrl!==location.origin+'/source.mp4') throw Error('Expected the canonical source URL');
        if(input.acceptedQuote?.totalCents!==100 || input.acceptedQuote.inputKey!==input.outputContainerAndCodec) throw Error('Unconfirmed video price');
        window.videoSubmits=(window.videoSubmits ?? 0)+1;
        return {ok:true,jobId:'result',output:{url:'/result.mp4',thumbUrl:'/result-thumb.webp'}};
      };
    `,
  });
  const [image, environment, source, result] = await Promise.all([
    readFile(`frontend/public${artwork}`),
    readFile(`frontend/public${plate}`),
    readFile('tests/fixtures/studio-media/pattern-a.mp4'),
    readFile('tests/fixtures/studio-media/pattern-b.mp4'),
  ]);
  let finishUpload = () => {};
  const uploadPending = new Promise<void>(resolve => { finishUpload = resolve; });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    const mediaRequests: string[] = [];
    let provideAlpha = false;
    const errors: string[] = [];
    const quotes: Array<Record<string, unknown>> = [];
    const photoId = 'ma_' + 'a'.repeat(32);
    const photoSubmits: Array<Record<string,unknown>> = [];
    const policy: Array<string> = [];
    let rejectNextQuote = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => Object.defineProperty(window, 'process', { value: { env: {} } }));
    await page.route('https://background-removal.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/app/tools/background-removal') {
        return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script src="/fixture.js"></script>' });
      }
      if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: bundle });
      if (url.pathname === '/api/uploads/image') return route.fulfill({json: {
        ok:true,asset:{id:photoId,assetId:photoId,kind:'image',url:url.origin+'/photo.webp',mime:'image/webp',
          readAccessOwnerId:'owner',readAccessRef:{type:'asset',assetId:photoId,kind:'image'},
          accessUrl:url.origin+'/photo.webp?signature=preview',readAccessExpiresAt:new Date(Date.now()+300_000).toISOString()},
      }});
      if (url.pathname === '/photo.webp' && url.search) return route.fulfill({contentType:'image/webp',body:image});
      if (url.pathname === '/api/tools/quote') {
        const request = route.request().postDataJSON();
        quotes.push(request);
        if (rejectNextQuote) {
          rejectNextQuote = false;
          return route.fulfill({status:422,json:{ok:false,error:'invalid_input'}});
        }
        const photo = request.mediaType === 'image';
        return route.fulfill({json:{ok:true,quote:{
          totalCents:photo ? 5 : 100,currency:'USD',quoteId:'demo-quote-'+quotes.length,
          inputKey:photo ? request.backgroundColor : request.outputContainerAndCodec,
          ...(photo ? {} : {billableSeconds:10,hasAudio:true}),
        }}});
      }
      if (url.pathname === '/api/tools/background-removal') {
        photoSubmits.push(route.request().postDataJSON());
        policy.push(route.request().headers()[PRICING_POLICY_HEADER]);
        return route.fulfill({json:{ok:true,jobId:'cutout',mediaType:'image',output:{
          url:url.origin+artwork,assetId:'ma_'+'b'.repeat(32),outputId:'cutout:image:0',width:1280,height:720,mimeType:'image/png',
        }}});
      }
      if (url.pathname === '/api/uploads/video') {
        await uploadPending;
        return route.fulfill({
          json: {
            ok: true,
            asset: {
              id: 'source', url: url.origin + '/source.mp4', accessUrl: url.origin + signedSource,
              thumbUrl: '/private-source-thumb.webp', thumbnailAccessUrl: signedThumbnail,
              readAccessOwnerId: 'owner', readAccessRef, readAccessRevision: 'original',
              readAccessExpiresAt: new Date(Date.now() + 300_000).toISOString(),
            },
          },
        });
      }
      if (url.pathname === '/api/media-library/read-access') {
        return route.fulfill({ json: {
          ok: true,
          access: {
            accessUrl: url.origin + '/source.mp4?signature=renewed', thumbnailAccessUrl: renewedThumbnail,
            readAccessOwnerId: 'owner', readAccessRef, readAccessRevision: 'original',
            readAccessExpiresAt: new Date(Date.now() + 600_000).toISOString(),
          },
        } });
      }
      if (url.pathname.startsWith('/assets/tools/cutout/alpha-')) {
        mediaRequests.push('alpha-probe');
        if (provideAlpha) {
          const sample = await readFile('frontend/public/assets/tools/cutout/alpha-e4cc3b12dd6e.webm');
          return route.fulfill({ contentType: 'video/webm', body: sample });
        }
        // A decoded opaque frame models a browser that can play VP9 but ignores alpha.
        return route.fulfill({ contentType: 'video/mp4', body: source });
      }
      if (url.pathname === '/result.webm') {
        mediaRequests.push(url.pathname);
        return route.fulfill({ contentType: 'video/mp4', body: result });
      }
      if (url.pathname === plate) return route.fulfill({ contentType: 'image/webp', body: environment });
      if (url.pathname === artwork || url.pathname === '/result-thumb.webp' || url.pathname === '/source-thumb.webp') {
        mediaRequests.push(url.pathname + url.search);
        return route.fulfill({ contentType: 'image/webp', body: image });
      }
      if (['/result.mp4', '/legacy-result.mp4'].includes(url.pathname) || (url.pathname === '/source.mp4' && url.search)) {
        mediaRequests.push(url.pathname + url.search);
        return route.fulfill({ contentType: 'video/mp4', body: url.pathname === '/source.mp4' ? source : result });
      }
      return route.fulfill({ status: 404 });
    });

    await page.goto('https://background-removal.test/app/tools/background-removal');
    const importInput = page.getByLabel('Importer');
    await expect(page.getByRole('button', {name:'Choisir dans Médias', exact:true})).toBeEnabled();
    const original = page.getByRole('button', { name: 'Original', exact: true });
    const resultTab = page.getByRole('button', { name: 'Résultat', exact: true });
    const video = page.locator('video');
    const render = page.locator('fieldset button').filter({ hasText: /Détourer|prix/i }).first();
    const total = page.locator('[data-cutout-price]');

    const empty = page.locator(`img[src="${artwork}"]`);
    await expect(empty).toBeVisible().catch(async error => {
      assert.deepEqual(errors, [], 'workspace errors');
      throw new Error(await page.locator('body').innerText(), { cause: error });
    });
    await empty.evaluate((element: HTMLImageElement) => element.decode());
    await expect(video).toHaveCount(0);
    const comparison = page.getByRole('slider', { name: 'Comparer les fonds' });
    await comparison.press('End');
    await expect(comparison).toHaveValue('100');
    await comparison.press('Home');
    await expect(comparison).toHaveValue('0');
    await page.getByRole('button', { name: 'Vert', exact: true }).click();
    await expect(page.getByText('Fond uni', {exact:true})).toBeVisible();
    const format = page.locator('fieldset select');
    await expect(format).toHaveValue('mp4_h264');
    await expect(format.locator('option[value="webm_vp9"]')).toHaveText('WebM VP9 · Transparent');
    for (const option of await format.locator('option:not([value=webm_vp9])').allTextContents()) assert.match(option,/Fond uni/);
    await format.selectOption('webm_vp9');
    await expect(page.getByRole('button', {name:'Transparent',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#cutout-export-note')).toContainText('canal alpha');
    await format.selectOption('webm_vp9_solid');
    await expect(page.locator('#cutout-export-note')).not.toContainText('canal alpha');
    await expect(page.getByRole('button', {name:'Vert',exact:true})).toHaveAttribute('aria-pressed','true');
    assert.equal(await format.locator('option[value="avi_h264"]').count(), 0);
    await format.selectOption('gif');
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await expect(page.getByRole('checkbox')).toBeDisabled();
    await page.getByRole('button', { name: 'Transparent', exact: true }).click();
    await expect(format).toHaveValue('webm_vp9');
    await expect(page.getByRole('checkbox')).toBeChecked();
    await expect(page.getByText(/WebM VP9 conserve/)).toBeVisible();
    await page.getByRole('checkbox').check();

    await importInput.setInputFiles({ name: 'source.mp4', mimeType: 'video/mp4', buffer: source });
    await expect(importInput).toBeDisabled();
    await expect(comparison).toHaveCount(0);
    await expect(render).toBeDisabled();
    await expect(original).toHaveAttribute('aria-pressed', 'true');
    await expect(video).toHaveAttribute('src', /^blob:/);
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.paused && video.currentTime === 0;
    });

    finishUpload();
    await expect(render).toBeEnabled();
    await expect(total).toContainText('10 s facturées');
    await expect(total).toContainText('1,00');
    await expect(render).toContainText('1,00');
    assert.equal(quotes.at(-1)?.videoUrl,'https://background-removal.test/source.mp4');
    assert.doesNotMatch(JSON.stringify(quotes),/signature/);
    assert.equal(await page.evaluate(() => Reflect.get(window,'videoSubmits')),undefined);
    await format.selectOption('mp4_h264');
    await expect(render).toBeDisabled();
    await expect(render).toBeEnabled();
    assert.equal(quotes.at(-1)?.outputContainerAndCodec,'mp4_h264');
    await expect(video).toHaveAttribute('src', 'https://background-removal.test' + signedSource);
    await expect(video).toHaveAttribute('poster', signedThumbnail);
    await expect.poll(() => mediaRequests.includes(signedThumbnail)).toBe(true);

    await render.evaluate((element: HTMLButtonElement) => { element.click(); element.click(); });
    await expect(resultTab).toHaveAttribute('aria-pressed', 'true');
    assert.equal(await page.evaluate(() => Reflect.get(window,'videoSubmits')),1);
    await expect(render).toHaveCount(0);
    await expect(page.getByText('Enregistré dans Médias.')).toBeVisible();
    await expect(total).toHaveCount(0);
    await expect(video).toHaveAttribute('poster', '/result-thumb.webp');
    await expect(video).toHaveAttribute('preload', 'none');
    await expect.poll(() => mediaRequests.includes('/result-thumb.webp')).toBe(true);
    assert.ok(!mediaRequests.includes('/result.mp4'), 'the result poster does not require the video bytes');

    await video.evaluate((element: HTMLVideoElement) => element.play());
    await page.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 0.1);
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    assert.ok(await video.evaluate((element: HTMLVideoElement) => element.paused && element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA));
    await page.evaluate(() => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + 310_000;
    });
    await original.click();
    await expect(video).toHaveAttribute('poster', renewedThumbnail);
    await expect.poll(() => mediaRequests.includes(renewedThumbnail)).toBe(true);
    await resultTab.click();
    await expect(video).toHaveAttribute('poster', '/result-thumb.webp');

    await page.locator('[data-cutout-kind] button').nth(1).click();
    await expect(page.locator('[data-cutout-kind]')).toHaveAttribute('data-cutout-kind','image');
    const photo = {name:'photo.webp',mimeType:'image/webp',buffer:image};
    await importInput.setInputFiles(photo);
    await expect(render).toBeEnabled();
    await expect(total).toContainText('1 photo');
    await expect(total).toContainText('0,05');
    await expect(render).toContainText('0,05');
    assert.deepEqual(quotes.at(-1),{toolId:'background-removal',mediaType:'image',
      inputs:[{type:'asset',assetId:photoId,kind:'image'}],backgroundColor:'Transparent',outputFormat:'png'});
    await expect(page.locator('img[src*="photo.webp?signature"]')).toBeVisible();
    await importInput.setInputFiles({name:'invalid.gif',mimeType:'image/gif',buffer:image});
    await expect(render).toBeDisabled();
    await expect(total).not.toContainText('0,05');
    await importInput.setInputFiles(photo);
    await expect(render).toBeEnabled();
    rejectNextQuote=true;
    await page.getByRole('button',{name:'Vert',exact:true}).click();
    await expect(page.getByText('Prix indisponible. Vérifiez la photo.')).toBeVisible();
    await expect(render).toBeDisabled();
    await expect(total).not.toContainText('0,05');
    await page.locator('fieldset [role="alert"] button').click();
    await expect(render).toBeEnabled();
    assert.equal(quotes.at(-1)?.backgroundColor,'Green');
    assert.deepEqual(photoSubmits,[]);
    await render.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(page.getByRole('button',{name:'Télécharger le PNG'})).toBeVisible();
    await expect(page.getByText('Enregistré dans Médias.')).toBeVisible();
    await expect(page.getByRole('slider',{name:'Comparer la photo'})).toBeVisible();
    await expect(render).toHaveCount(0);
    assert.deepEqual(photoSubmits,[{...quotes.at(-1),acceptedQuote:{
      totalCents:5,currency:'USD',quoteId:'demo-quote-'+quotes.length,inputKey:'Green',
    }}]);
    assert.deepEqual(policy,[LIVE_PRICING_POLICY_REVISION]);
    await page.goto('https://background-removal.test/app/tools/background-removal?history=1');
    await expect(resultTab).toHaveAttribute('aria-pressed', 'true');
    await expect(video).toHaveAttribute('src', '/legacy-result.mp4');
    assert.equal(await video.getAttribute('poster'), null);
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.paused && video.currentTime === 0;
    });
    assert.ok(!mediaRequests.includes('alpha-probe'));
    await page.goto('https://background-removal.test/app/tools/background-removal?history=Transparent');
    await expect(page.getByText(/Aperçu fixe dans ce navigateur/)).toBeVisible();
    await expect(page.getByRole('img',{name:'Résultat',exact:true})).toHaveAttribute('src','/result-thumb.webp');
    await expect(page.getByRole('button', {name:'Télécharger',exact:true}).first()).toBeEnabled();
    await expect(video).toHaveCount(0);
    assert.ok(!mediaRequests.includes('/result.webm'));
    await page.goto('https://background-removal.test/app/tools/background-removal?history=Green');
    await expect(video).toHaveAttribute('src','/result.webm');
    assert.equal(mediaRequests.filter(entry => entry==='alpha-probe').length,1);
    provideAlpha = true;
    await page.goto('https://background-removal.test/app/tools/background-removal?history=Transparent');
    await expect(video).toHaveAttribute('src','/result.webm');
    await expect(video).toHaveAttribute('poster','/result-thumb.webp');
    await expect(page.getByText(/Aperçu fixe dans ce navigateur/)).toHaveCount(0);
    assert.deepEqual(errors, []);
  } finally {
    finishUpload();
    await browser.close();
  }
});
