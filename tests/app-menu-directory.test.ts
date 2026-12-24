import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect, type Page } from '@playwright/test';
import { getAppMenuItems } from '../frontend/components/app/app-navigation';
import { groupAppMenu } from '../frontend/components/app/app-menu-directory';

test('workspace groups contain exactly the eligible destinations, once per view', () => {
  for (const tools of [false, true]) for (const studio of [false, true]) {
    const source = getAppMenuItems(tools, studio);
    const groups = groupAppMenu(source);
    assert.deepEqual(Object.values(groups).flat().map(i => i.href).sort(), source.map(i => i.href).sort());
    assert.deepEqual(groups.account.map(i => i.href), ['/billing', '/settings', '/account/connections']);
    assert.equal(groups.tools.length > 0, tools);
    if (!studio) assert.ok(groups.projects.every(i => i.href !== '/app/studio'));
  }
});

// Only the menu props vary. No session tokens, account service or real data.
const source = `
import { useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server.browser';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { I18nProvider } from './lib/i18n/I18nProvider';
import { AppSiteMenu } from './components/app/AppSiteMenu.client';
import { HeaderWalletStatus } from './components/header/HeaderWalletStatus';
const config = new URLSearchParams(location.search);
const role = config.get('role');
const noop = () => {};
const root = document.getElementById('root');
function Wallet() {
  const [open, setOpen] = useState(false);
  return <HeaderWalletStatus promptId="wallet" t={(_,f)=>f} walletLoading={false} walletPromptOpen={open}
    wallet={role === 'visitor' ? null : {balance:12.34}}
    onOpenPrompt={() => setOpen(true)} onSchedulePromptClose={() => setOpen(false)}/>;
}
const tree = (
  <I18nProvider locale={config.get('lang')} dictionary={{}} fallback={{}}>
    <PathnameContext.Provider value="/app/image">
      <AppRouterContext.Provider value={{ prefetch:noop, push:noop, refresh:noop }}>
        <AppSiteMenu email={role === 'visitor' ? null : 'member@example.invalid'} isAdmin={role==='admin'}
          authResolved signinHref="/login" signupHref="/signup" onSignOut={noop}>
          <Wallet/>
        </AppSiteMenu>
      </AppRouterContext.Provider>
    </PathnameContext.Provider>
  </I18nProvider>
);
if (role === 'visitor') {
  root.innerHTML = renderToString(tree);
  window.startMenu = () => hydrateRoot(root, tree, { onRecoverableError(e) { throw e; } });
} else {
  createRoot(root).render(tree);
}`;

async function uncoverTrigger(page: Page, selector: string) {
  // The viewer's close button can land directly above either header menu.
  const point = await page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect();
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'margin:0;max-width:none;max-height:none;width:100vw;height:100vh';
    dialog.onclick = () => { dialog.close(); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(point.x, point.y);
  await expect(page.locator(selector + ':hover')).toBeVisible();
  return point;
}

async function checkHeaderAfterDialog(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  const menus = page.locator('#wallet, #app-header-connect-panel:visible');
  for (const selector of ['.app-wallet-trigger', '.app-connect-trigger']) {
    const point = await uncoverTrigger(page, selector);
    await page.clock.runFor(500);
    assert.equal(await menus.count(), 0, 'closing the viewer keeps its play button accessible');
    await page.mouse.move(point.x + 2, point.y);
    await page.clock.runFor(40);
    assert.equal(await menus.count(), 0, 'moving through the header should not cover the next control');
    await page.mouse.move(900, 600);
    await page.clock.runFor(500);
    assert.equal(await menus.count(), 0, 'leaving the header cancels the pending menu');
  }
  await page.clock.resume();
  const wallet = page.locator('.app-wallet-trigger');
  const prompt = page.locator('#wallet');
  await wallet.hover();
  await expect(prompt).toBeVisible();
  await page.mouse.move(900, 600);
  await expect(prompt).toHaveCount(0);
  await wallet.focus();
  await expect(prompt).toBeVisible();
  await expect(wallet).toHaveAttribute('aria-describedby', 'wallet');
  await wallet.blur();
  await expect(prompt).toHaveCount(0);
  const connect = page.locator('.app-connect-trigger');
  await connect.hover();
  await expect(connect).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(connect).toHaveAttribute('aria-expanded', 'false');
}

test('account opens directly, retains role and wallet, and returns focus to the right trigger', {timeout: 60_000}, async () => {
  const frontend = join(process.cwd(), 'frontend');
  const js = await build({
    stdin: { contents:source, loader:'tsx', resolveDir:frontend }, bundle:true, write:false,
    banner:{ js:'var process = { env: {} };' }, platform:'browser', jsx:'automatic', tsconfig:join(frontend, 'tsconfig.json'),
    define:{ 'process.env.NODE_ENV':'"production"', 'process.env.NEXT_PUBLIC_MAXVIDEOAI_APP_MENU':'"v3"' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.request().isNavigationRequest()
      ? route.fulfill({ contentType:'text/html', body:'<div id="root"></div>' })
      : route.abort());
    for (const [role,lang] of [['visitor','en'],['member','fr'],['admin','es']]) {
      await page.goto(`http://localhost/app/image?role=${role}&lang=${lang}`);
      await page.addScriptTag({ content:js.outputFiles[0].text });
      const main = page.locator('.app-site-trigger');
      const account = page.locator('.app-header-account button');
      const modal = page.locator('dialog');
      const groups = modal.locator('.app-directory-switch button');
      await expect(page.locator('.app-wallet-trigger')).toHaveAttribute('href','/billing');
      if (role === 'visitor') {
        await expect(account).toHaveCount(0);
        // Keep the server-rendered trigger in place while the client bundle is pending.
        await expect(main).toBeDisabled({ timeout: 1_500 });
        const ssrTrigger = await main.elementHandle();
        await page.evaluate(() => { (window as Window & { startMenu(): void }).startMenu(); });
        await expect(main).toBeEnabled();
        assert.equal(await ssrTrigger.evaluate(el => el.isConnected), true);
        await main.click();
        await expect(modal).toBeVisible();
        await groups.nth(1).click();
        await expect(modal.locator('.app-site-auth a')).toHaveCount(2);
      } else {
        await expect(page.locator('.app-wallet-trigger')).toContainText('$12.34');
        if (role === 'member') await checkHeaderAfterDialog(page);
        await account.click();
        await expect(groups.nth(1)).toHaveAttribute('aria-pressed','true');
        await expect(modal.locator('.app-site-auth button')).toBeVisible();
      }
      await expect(modal.locator('a[href="/admin"]')).toHaveCount(role === 'admin' ? 1 : 0);
      await expect(modal.locator('a[href="/billing"]')).toBeVisible();
      await groups.first().click();
      await expect(modal.locator('a[aria-current="page"]')).toHaveAttribute('href', '/app/image');
      await groups.last().click();
      await expect(modal.locator('.app-public-menu a[target="_blank"]')).toHaveCount(7);
      await expect(modal.locator('.app-assistant-options a')).toHaveCount(5);
      await page.keyboard.press('Escape');
      await expect(role === 'visitor' ? main : account).toBeFocused();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
