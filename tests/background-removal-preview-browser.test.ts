import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { bundleClientFlow } from './helpers/client-flow-dom';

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
    '@/lib/i18n/I18nProvider': 'export const useI18n=()=>({locale:"fr",t:()=>null});',
    'next/image': 'export default ({fill,fetchPriority,...props})=><img {...props} />;',
    'next/link': 'export default ({href,children})=><a href={href}>{children}</a>;',
    '@/lib/authFetch': 'export const authFetch=fetch;',
    '@/lib/owned-auth-fetch': 'export const ownedAuthFetch=(input,_owner,init)=>fetch(input,init);',
    './background-removal/_hooks/useBackgroundRemovalPricingPreview':
      'export const useBackgroundRemovalPricingPreview=()=>({pricePreview:{ready:true},priceLabel:"—"});',
    '@/lib/api': `
      const stableJobs=location.search==='?history=1' ? [{
        jobId:'legacy-result', status:'completed', videoUrl:'/legacy-result.mp4',
        engineLabel:'Background removal', createdAt:'2026-01-01T00:00:00Z',
      }] : [];
      const mutate=async()=>{};
      export const useInfiniteJobs=()=>({stableJobs,mutate});
      export const getJobStatus=async()=>null;
      export const saveAssetToLibrary=async()=>null;
      export const runBackgroundRemovalTool=async input=>{
        if(input.videoUrl!==location.origin+'/source.mp4') throw Error('Expected the canonical source URL');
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
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => Object.defineProperty(window, 'process', { value: { env: {} } }));
    await page.route('http://background-removal.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/app/tools/background-removal') {
        return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script src="/fixture.js"></script>' });
      }
      if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: bundle });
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

    await page.goto('http://background-removal.test/app/tools/background-removal');
    const importInput = page.getByLabel('Importer');
    const original = page.getByRole('button', { name: 'Original', exact: true });
    const resultTab = page.getByRole('button', { name: 'Résultat', exact: true });
    const video = page.locator('video');
    const render = page.getByRole('button', { name: 'Détourer', exact: true });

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
    await expect(page.getByText('Fond uni · MP4 H.264')).toBeVisible();
    await page.locator('fieldset summary').click();
    const format = page.locator('fieldset select');
    assert.equal(await format.locator('option[value="avi_h264"]').count(), 0);
    await format.selectOption('gif');
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await expect(page.getByRole('checkbox')).toBeDisabled();
    await page.getByRole('button', { name: 'Transparent', exact: true }).click();
    await expect(format).toHaveCount(0);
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
    await expect(video).toHaveAttribute('src', 'http://background-removal.test' + signedSource);
    await expect(video).toHaveAttribute('poster', signedThumbnail);
    await expect.poll(() => mediaRequests.includes(signedThumbnail)).toBe(true);

    await render.click();
    await expect(resultTab).toHaveAttribute('aria-pressed', 'true');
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

    await page.goto('http://background-removal.test/app/tools/background-removal?history=1');
    await expect(resultTab).toHaveAttribute('aria-pressed', 'true');
    await expect(video).toHaveAttribute('src', '/legacy-result.mp4');
    assert.equal(await video.getAttribute('poster'), null);
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.paused && video.currentTime === 0;
    });
    assert.deepEqual(errors, []);
  } finally {
    finishUpload();
    await browser.close();
  }
});
