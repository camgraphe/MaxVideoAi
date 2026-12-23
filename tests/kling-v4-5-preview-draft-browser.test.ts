import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build } from 'esbuild';
import { klingDraftReviewCopy } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-kling-draft-copy';
import { LIVE_PRICING_POLICY_REVISION, PRICING_POLICY_HEADER } from '../frontend/src/lib/membership-policy';
import { REFERENCE_RIGHTS_VERSION } from '../frontend/src/lib/reference-rights';
import { CUSTOMER_TARIFF_REVISION_HEADER } from '../frontend/lib/customer-tariff-revision';

// Serve every URL in memory. No live account, provider, or wallet is used.
test('Create checks only the chosen take, reconfirms price changes, follows the final, and blocks expired drafts', async () => {
  const bundle = await build({
    absWorkingDir: join(process.cwd(), 'frontend'), bundle: true, write: false, platform: 'browser', format: 'iife',
    jsx: 'automatic', tsconfig: 'tsconfig.json', define: { 'process.env.NODE_ENV': '"production"' },
    stdin: { resolveDir: join(process.cwd(), 'frontend'), loader: 'tsx', contents: `
      import { createRoot } from 'react-dom/client';
      import { useState } from 'react';
      import { KlingDraftContext, KlingDraftActions } from './components/library/KlingDraftActions.client';
      import { useWorkspaceKlingDrafts } from './app/(core)/(workspace)/app/_hooks/useWorkspaceKlingDrafts';
      import { KlingDraftReviewModal } from './app/(core)/(workspace)/app/_components/KlingDraftReviewModal.client';
      const engineId = 'kling-v4-5-preview';
      const engineMap = new Map([[engineId, { id: engineId, label: 'Kling 4.5 Preview' }]]);
      const recentJobs = ['one','two','hd','expired'].map((name, index) => ({
        jobId: 'job_' + name, status: 'completed', surface: 'video', engineId, videoUrl: '/' + name + '.mp4',
        durationSec: 18, aspectRatio: '9:16', prompt: 'A cyclist accelerates. Cut to the cheering crowd.',
        settingsSnapshot: { core: { resolution: index === 2 ? '1080p' : '480p' },
          klingDraftExpiresAt: new Date(Date.now() + (index === 3 ? -1 : 3500_000)).toISOString() },
      }));
      const preview = { items: recentJobs.map(job => ({ ...job, url: job.videoUrl, meta: { status: job.status } })) };
      const card = { count: 1, members: [{ ...recentJobs[0], job: recentJobs[0] }] };
      function Fixture() {
        const [renders, setRenders] = useState([]);
        const [user, setUser] = useState('owner');
        window.changeUser = setUser;
        const drafts = useWorkspaceKlingDrafts({
          account: user ? { userId:user, token:'fixture-token' } : null,
          app: { recentJobs, engineMap, uiLocale: location.search.slice(1), mutateLatestJobs: () => window.events.push('refresh') },
          renderState: { renders, setRenders }, selected: null, viewer: null, openWallet: () => window.events.push('wallet'),
        });
        return <KlingDraftContext.Provider value={drafts.commands}>
          <div id="card"><KlingDraftActions card={card} /></div>
          <div id="preview"><KlingDraftActions preview={preview} /></div>
          <output>{renders.map(item => item.jobId + ':' + item.requestedResolution).join(' ')}</output>
          {drafts.dialog ? <KlingDraftReviewModal key={user + drafts.dialog.jobId} {...drafts.dialog} /> : null}
        </KlingDraftContext.Provider>
      }
      window.events = [];
      window.addEventListener('jobs:status', event => window.events.push(event.detail.jobId));
      window.addEventListener('wallet:invalidate', () => window.events.push('balance'));
      createRoot(document.getElementById('root')).render(<Fixture />);
    ` },
  });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const locale of ['en', 'fr', 'es']) {
      const page = await browser.newPage({ viewport: { width: locale === 'en' ? 1200 : 375, height: 812 }, timezoneId: 'Europe/Paris' });
      const errors: string[] = [];
      const gets: string[] = [];
      const posts: { body: unknown; headers: Record<string, string> }[] = [];
      let mode = 'ready';
      let code = 409;
      let totalCents = 513;
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (path === '/fixture') return route.fulfill({ contentType: 'text/html',
          body: '<!doctype html><meta name="viewport" content="width=device-width"><div id="root"></div><script>window.process={env:{NODE_ENV:"production"}}</script>' });
        if (path === '/api/legal/reference-rights') return route.fulfill({ json: { accepted: true, userId: 'owner', version: REFERENCE_RIGHTS_VERSION } });
        if (path.startsWith('/api/kling-drafts/')) {
          const draftJobId = path.split('/').pop()!;
          gets.push(draftJobId);
          if (mode === 'submitted') return route.fulfill({ json: { ok: true, status: 'submitted', jobId: 'job_existing' } });
          if (mode === 'unavailable') return route.fulfill({ status: 404, json: { ok: false, error: 'DRAFT_UNAVAILABLE' } });
          return route.fulfill({ json: {
            ok: true, status: 'ready', draftJobId, durationSec: 18, mode: 'i2v', currency: 'EUR', totalCents,
            expiresAt: new Date(Date.now() + (mode === 'expiring' ? 1500 : 3500_000)).toISOString(),
            pricing: { currency: 'EUR', totalCents, meta: { pricingMode: 'manual_tariff', customerTariffRevision: 84 } },
          } });
        }
        if (path === '/api/generate') {
          posts.push({ body: request.postDataJSON(), headers: request.headers() });
          return route.fulfill({ status: code, json: code === 200
            ? { ok: true, jobId: 'job_final', status: 'pending', progress: 5, paymentStatus: 'paid_wallet' }
            : { ok: false, error: code === 402 ? 'INSUFFICIENT_FUNDS' : 'PRICING_REFRESH_REQUIRED' } });
        }
        errors.push('Unexpected request ' + path);
        return route.abort();
      });
      await page.goto('http://kling-draft.test/fixture?' + locale);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const action = page.locator('#card button');
      const variants = page.locator('#preview button');
      const modal = page.getByRole('dialog');
      const confirm = modal.getByRole('button', { name: /EUR/ });
      await expect(action).toHaveText(locale === 'fr' ? 'Finaliser en 1080p' : locale === 'es' ? 'Finalizar en 1080p' : 'Finish in 1080p');
      await expect(variants).toHaveCount(2);
      await expect(page.locator('#card time')).toHaveText(/GMT|CET|UTC/);
      assert.deepEqual(gets, []);
      assert.deepEqual(posts, []);
      await variants.nth(1).click();
      await expect(confirm).toHaveText(/5[,.]13/);
      await expect(modal).toContainText(locale === 'fr' ? 'Prise 2' : locale === 'es' ? 'Toma 2' : 'Take 2');
      await expect(modal.getByRole('timer')).toHaveText(/00:\d\d:\d\d/);
      await expect(modal.locator('time')).toHaveText(/GMT|CET|UTC/);
      assert.deepEqual(gets, ['job_two']);
      assert.equal(posts.length, 0);
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);
      await action.click();
      await expect(confirm).toBeEnabled();
      await confirm.evaluate(element => { (element as HTMLButtonElement).click(); (element as HTMLButtonElement).click(); });
      // The busy dialog also hides the amount and shows two buttons. Wait for the 409 response.
      await expect(modal.getByRole('status')).toHaveText(klingDraftReviewCopy(locale).changed);
      await expect(confirm).toHaveCount(0);
      await expect(modal.getByRole('button')).toHaveCount(2);
      assert.equal(posts.length, 1);
      assert.deepEqual(gets, ['job_two', 'job_one']);
      totalCents = 607;
      code = 200;
      await modal.getByRole('button', { name: klingDraftReviewCopy(locale).check }).click();
      await expect(confirm).toHaveText(/6[,.]07/);
      assert.equal(posts.length, 1);
      await confirm.click();
      await expect(modal.getByRole('link')).toHaveAttribute('href', '/app?job=job_final');
      await expect(page.locator('output')).toHaveText('job_final:1080p');
      assert.deepEqual(await page.evaluate(() => (window as any).events), ['job_final', 'balance', 'refresh']);
      assert.equal(posts.length, 2);
      assert.deepEqual(posts[1].body, { engineId: 'kling-v4-5-preview', klingDraft: {
        draftJobId: 'job_one', confirmedTotalCents: 607, confirmedCurrency: 'EUR',
      } });
      assert.equal(posts[1].headers.authorization, 'Bearer fixture-token');
      assert.equal(posts[1].headers[PRICING_POLICY_HEADER], LIVE_PRICING_POLICY_REVISION);
      assert.equal(posts[1].headers[CUSTOMER_TARIFF_REVISION_HEADER], '84');
      await modal.getByRole('button').click();
      mode = 'submitted';
      await action.click();
      await expect(modal.getByRole('link')).toHaveAttribute('href', '/app?job=job_existing');
      await modal.getByRole('button').click();
      mode = 'unavailable';
      await action.click();
      await expect(modal.getByRole('status')).toContainText(/unavailable|indisponible|no está disponible/);
      await modal.getByRole('button').click();
      if (locale === 'fr') {
        mode = 'expiring';
        await action.click();
        await expect(confirm).toBeEnabled();
        await expect(modal.getByRole('status')).toHaveText(/dépassé.*480p reste disponible/);
        await expect(confirm).toHaveCount(0);
        assert.equal(posts.length, 2);
        await modal.getByRole('button').click();
        mode = 'ready';
        code = 402;
        await action.click();
        await confirm.click();
        await modal.getByRole('button', { name: 'Recharger mon compte' }).click();
        await expect(modal).toHaveCount(0);
        assert.equal((await page.evaluate(() => (window as any).events)).at(-1), 'wallet');
      }
      mode = 'ready';
      await action.click();
      await expect(confirm).toBeEnabled();
      await page.evaluate(() => (window as any).changeUser(null));
      await expect(modal).toHaveCount(0);
      await expect(action).toHaveCount(0);
      await expect(variants).toHaveCount(0);
      assert.equal(posts.length, locale === 'fr' ? 3 : 2);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});
