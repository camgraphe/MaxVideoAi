import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';
import { studioMediaByteResponse } from './helpers/studio-media-byte-fixture';

const source = `
import {createRoot} from 'react-dom/client';
import {GroupPreviewMedia} from './components/GroupedJobCardMedia';
import {LibraryImageThumbnail} from './components/library/LibraryImageThumbnail.client';
import {ProgressiveMediaReader} from './components/library/ProgressiveMediaReader.client';
const {asset, preview} = globalThis.fixtureConfig;
createRoot(document.getElementById('root')).render(<main style={{width:800}}>
  <div id="activity" style={{width:100,height:75}}><LibraryImageThumbnail asset={asset} posterOnly /></div>
  <div id="rail" style={{width:220,height:124}}><GroupPreviewMedia preview={preview} readAccess={asset} shouldPlay shouldWarm /></div>
  <section id="details" style={{width:600,height:350}}><ProgressiveMediaReader asset={asset} locale="en" label="Owned video" /></section>
</main>);`;

const authFixture = `
const listeners = new Set();
const session = {user:{id:'fixture-owner'},access_token:'fixture-token'};
let activeSession = session;
globalThis.switchOwnedJobAccount = () => {
  activeSession = {user:{id:'different-owner'},access_token:'new-token'};
  listeners.forEach(callback => callback('SIGNED_IN', activeSession));
};
export const loadSupabaseClient = async () => ({auth:{
  getSession: async () => ({data:{session:activeSession}}),
  onAuthStateChange: callback => {
    listeners.add(callback);
    return {data:{subscription:{unsubscribe:()=>listeners.delete(callback)}}};
  },
}});`;

test('owned job readers use only signed roles across expiry and account switches', { timeout: 60_000 }, async () => {
  const base = '/editorial/drafts/owned-media/by-content/0123456789abcdef0123456789abcdef';
  const canonical = { url: `${base}/master.mp4`, thumbUrl: `${base}/poster.svg`, previewUrl: `${base}/loop.mp4`, playbackVideoUrl: `${base}/playback.mp4` };
  const descriptor = {
    readAccessOwnerId: 'fixture-owner', readAccessRevision: `ra_${'a'.repeat(64)}`,
    readAccessRef: { type: 'job-output', outputId: 'job:video:0', jobId: 'job', kind: 'video' },
  };
  const grant = (lease: string, expiresAt: number) => ({
    ...descriptor, readAccessExpiresAt: new Date(expiresAt).toISOString(), accessUrl: `${canonical.url}?X-Amz-Signature=${lease}`,
    thumbnailAccessUrl: `${canonical.thumbUrl}?X-Amz-Signature=${lease}`, previewAccessUrl: `${canonical.previewUrl}?X-Amz-Signature=${lease}`,
    playbackAccessUrl: `${canonical.playbackVideoUrl}?X-Amz-Signature=${lease}`,
  });
  const fixture = await startWorkspaceReferenceFixture({
    source, hostModules: { '@/lib/supabaseClientLoader': authFixture },
    config: {
      asset: { id: 'job', kind: 'video', ...canonical, ...grant('expired', 0) },
      preview: { id: 'job', thumbUrl: canonical.thumbUrl, previewVideoUrl: canonical.previewUrl, videoUrl: canonical.url },
    },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const bytes = await readFile('tests/fixtures/studio-media/pattern-a.mp4');
    let renewals = 0;
    const observed = new Set<string>();
    const unsigned = new Set<string>();
    await page.route('**/api/media-library/read-access', async route => {
      renewals++;
      assert.equal(route.request().headers().authorization, 'Bearer fixture-token');
      assert.deepEqual(route.request().postDataJSON(), { reference: descriptor.readAccessRef, revision: descriptor.readAccessRevision });
      await route.fulfill({ json: { ok: true, access: grant('renewed', Date.now() + 300_000) } });
    });
    await page.route(`**${base}/**`, async route => {
      const request = route.request();
      const url = new URL(request.url());
      const signature = url.searchParams.get('X-Amz-Signature');
      if (!signature) unsigned.add(url.pathname);
      if (signature !== 'renewed') return route.fulfill({ status: 403 });
      observed.add(url.pathname);
      if (url.pathname === canonical.thumbUrl) return route.fulfill({
        contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="#458"/></svg>',
      });
      return route.fulfill(studioMediaByteResponse(bytes, { method: request.method(), range: request.headers().range }));
    });
    await page.goto(fixture.url);
    await expect.poll(() => page.locator('#activity img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(64);
    await expect(page.locator('#rail video')).toHaveAttribute('src', `${canonical.previewUrl}?X-Amz-Signature=renewed`);
    await expect(page.locator('#details video source')).toHaveAttribute('src', `${canonical.playbackVideoUrl}?X-Amz-Signature=renewed`);
    await expect.poll(() => page.locator('#rail video').evaluate((video: HTMLVideoElement) => video.videoWidth)).toBe(320);
    assert.equal(renewals, 1, 'mounted readers renew the same exact output once');
    assert.ok(observed.has(canonical.thumbUrl) && observed.has(canonical.previewUrl));
    assert.deepEqual([...unsigned], [], 'the unsigned S3 URL never reaches a media element');
    await page.evaluate(() => (globalThis as typeof globalThis & { switchOwnedJobAccount: () => void }).switchOwnedJobAccount());
    await expect(page.locator('img,video')).toHaveCount(0);
    assert.equal(renewals, 1, 'retired readers cannot renew from another account');
    assert.deepEqual([...unsigned], []);
  } finally { await browser.close(); await fixture.close(); }
});
