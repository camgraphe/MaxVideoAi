import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { bundleClientFlow } from './helpers/client-flow-dom';

const home = 'frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema';
const version = 'qa-policy-v1';
const fixture = `
  import { createRoot } from 'react-dom/client';
  import { CookieBanner } from './components/legal/CookieBanner';
  createRoot(document.getElementById('root')).render(<CookieBanner cinemaHome={location.search !== '?classic'} />);
`;

// Use the actual storage, switches and consent owner. No cookies or preferences
// leave this isolated browser context.
test('Home keeps consent optional, reversible and usable at the first visit', async t => {
  const script = await bundleClientFlow(fixture, {
    'next/navigation': 'export const usePathname = () => location.pathname;',
    'next/link': 'export default function Link(props) { return <a {...props} />; }',
  });
  const css = await Promise.all([readFile('frontend/src/styles/cookie-consent.css', 'utf8'), readFile(home + '/consent.css', 'utf8')]);
  const browser = await chromium.launch();
  t.after(() => browser.close());

  const cases = [
    { path: '/', width: 1366, height: 768, accept: 'Accept all', reject: 'Reject all', action: 'accept' },
    { path: '/fr', width: 390, height: 844, accept: 'Tout accepter', reject: 'Tout refuser', action: 'reject' },
    { path: '/es', width: 320, height: 640, accept: 'Aceptar todo', reject: 'Rechazar todo', action: 'save' },
  ];
  for (const { path, width, height, accept, reject, action } of cases) {
    const page = await browser.newPage({ viewport: { width, height } });
    const submissions: unknown[] = [];
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/legal/cookies/version') return route.fulfill({ json: { ok: true, version } });
      if (url.pathname === '/api/legal/cookies' && route.request().method() === 'POST') {
        submissions.push(route.request().postDataJSON());
        return route.fulfill({ json: { ok: true } });
      }
      if (route.request().resourceType() !== 'document') return route.abort();
      return route.fulfill({ contentType: 'text/html', body: `
        <style>
          * {box-sizing:border-box} body {margin:0;min-height:1800px;font-family:Arial,sans-serif}
          .fixed {position:fixed} .hidden {display:none} .w-full {width:100%} .overflow-y-auto {overflow-y:auto}
          ${css.join('\n')}
        </style>
        <div class="marketing-site"><header></header><main class="mv-hero"></main></div>
        <div id="root"></div><script>window.process = {env:{}}</script>` });
    });
    const open = async (target: string) => {
      await page.goto('https://consent.test' + target);
      await page.addScriptTag({ content: script });
    };
    const banner = page.locator('.cookie-consent-home');
    const settings = page.locator('.cookie-consent-manage');
    const switches = page.getByRole('switch');
    const readCookie = async () => (await page.context().cookies()).find(c => c.name === 'mv-consent')?.value;
    await open(path);
    await banner.waitFor({ timeout: 5000 }).catch(err => { throw errors.length ? new Error(errors.join(' ')) : err; });
    const first = await banner.getByRole('button', { name: accept, exact: true }).boundingBox();
    const second = await banner.getByRole('button', { name: reject, exact: true }).boundingBox();
    assert.ok(first && second);
    assert.ok(first.height >= 42 && first.y === second.y && first.height === second.height);
    assert.ok(Math.abs(first.width - second.width) < 1);
    assert.ok(first.x >= 0 && first.y >= 0 && first.y + first.height <= height && second.x + second.width <= width);
    assert.equal(await banner.getByRole('link').getAttribute('href'), (path === '/' ? '' : path) + '/legal/cookies-list');
    const checkWidth = () => page.evaluate(() => {
      const panel = document.querySelector('.cookie-consent-surface')!;
      return panel.scrollWidth <= panel.clientWidth && document.documentElement.scrollWidth <= innerWidth;
    });
    assert.ok(await checkWidth());
    await page.evaluate(() => { scrollTo(0, 100); document.querySelector('header')!.setAttribute('data-home-scrolled', ''); });
    // Simulate pointer activation in browsers that leave focus on the document.
    await settings.evaluate(button => (button as HTMLButtonElement).click());
    assert.equal(await switches.count(), 2);
    assert.deepEqual(await switches.evaluateAll(items => items.map(s => s.getAttribute('aria-checked'))), ['false', 'false']);
    assert.ok(await checkWidth());
    await switches.first().click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.classList.contains('cookie-consent-manage'));
    assert.equal(await readCookie(), undefined);
    assert.deepEqual(submissions, []);

    const categories = { analytics: action !== 'reject', ads: action === 'accept' };
    const saved = page.waitForResponse('**/api/legal/cookies');
    if (action === 'save') {
      await page.keyboard.press('Enter');
      await switches.first().waitFor();
      assert.equal(await switches.first().getAttribute('aria-checked'), 'false');
      await switches.first().click();
      await page.locator('.cookie-consent-preferences > button').click();
    } else {
      await banner.getByRole('button', { name: action === 'reject' ? reject : accept, exact: true }).click();
    }
    await saved;
    await banner.waitFor({ state: 'hidden' });
    assert.deepEqual(submissions, [{ categories }]);
    const record = JSON.parse(decodeURIComponent((await readCookie())!));
    assert.deepEqual(record.categories, categories);
    assert.equal(record.version, version);
    assert.equal(record.source, action === 'save' ? 'preferences' : 'banner');

    // Reload with the saved choice, then reopen the real footer preferences.
    await page.addInitScript(() => window.addEventListener('consent:updated', () => document.body.dataset.loaded = 'yes'));
    await open(path);
    await page.waitForFunction(() => document.body.dataset.loaded === 'yes');
    assert.equal(await banner.count(), 0);
    await page.evaluate(() => window.dispatchEvent(new Event('consent:open-preferences')));
    await switches.first().waitFor();
    assert.equal(await switches.first().getAttribute('aria-checked'), String(categories.analytics));
    assert.equal(await switches.last().getAttribute('aria-checked'), String(categories.ads));
    await page.keyboard.press('Escape');
    assert.equal(submissions.length, 1);

    await page.context().clearCookies();
    for (const other of ['/?classic', '/login', '/fr/models']) {
      await open(other);
      await settings.waitFor();
      assert.equal(await banner.count(), 0, other);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});
