import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { bundleClientFlow } from './helpers/client-flow-dom';

test('a reference resumes once after acceptance, including retries, cancellation and account changes', async () => {
  const bundle = await bundleClientFlow(`
    import { authFetch } from './src/lib/authFetch';
    window.run = path => authFetch(path, { method: 'POST', body: JSON.stringify(path === '/api/generate' ? { prompt: 'A lake' } : {}) })
      .then(r => r.status).catch(() => 0);
  `, {
    '@/lib/last-known': 'export const readLastKnownUserId = () => window.owner;',
    '@/lib/supabaseClient': 'export const supabase = {auth:{getSession:async () => ({data:{session:null}})}};',
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    let owner = 'first';
    const accepted = new Set(['terms-current']);
    const uploads: string[] = [];
    let posts = 0, checks = 0, fail = true;
    await page.route('https://example.test/**', async route => {
      const req = route.request(), path = new URL(req.url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<html lang="fr"><body></body></html>' });
      if (path === '/api/legal/reference-rights') {
        if (req.method() === 'POST') {
          posts++;
          if (fail || req.postDataJSON().userId !== owner) return route.fulfill({ status: 409, json: {} });
          accepted.add(owner);
        } else checks++;
        return route.fulfill({ json: { userId: owner, accepted: accepted.has(owner), version: '2026-11-30' } });
      }
      if (path === '/api/uploads/image') uploads.push(req.headers()['x-reference-rights-owner']);
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto('https://example.test/');
    await page.addScriptTag({ content: bundle });
    const setOwner = (id: string) => page.evaluate(value => { (window as any).owner = value; }, id);
    const run = (path: string) => page.evaluate(value => (window as any).run(value), path);
    await setOwner(owner);
    assert.equal(await run('/api/generate'), 200);
    assert.equal(checks, 0);
    const canceled = run('/api/uploads/image');
    const agree = page.getByRole('button', { name: 'Accepter et continuer' });
    await expect(agree).toBeVisible();
    await page.keyboard.press('Escape');
    assert.equal(await canceled, 0);
    assert.equal(posts, 0);
    const first = run('/api/uploads/image');
    const second = run('/api/uploads/image');
    await agree.click();
    await expect(page.getByRole('alert')).toBeVisible();
    assert.deepEqual(uploads, []);
    fail = false;
    await agree.click();
    assert.deepEqual(await Promise.all([first, second]), [200, 200]);
    assert.deepEqual(uploads, ['first', 'first']);
    assert.equal(await run('/api/uploads/image'), 200);
    owner = 'terms-current';
    await setOwner(owner);
    assert.equal(await run('/api/uploads/image'), 200);
    assert.equal(posts, 2);
    owner = 'old-account';
    await setOwner(owner);
    const switched = run('/api/uploads/image');
    await expect(agree).toBeVisible();
    owner = 'different-account';
    await setOwner(owner);
    await agree.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.keyboard.press('Escape');
    assert.equal(await switched, 0);
    assert.equal(accepted.has(owner), false);
    assert.equal(uploads.length, 4);
  } finally { await browser.close(); }
});
