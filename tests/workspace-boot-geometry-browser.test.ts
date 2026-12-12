import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';

const source = `
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './lib/i18n/I18nProvider';
import WorkspaceEntry from './app/(core)/(workspace)/app/WorkspaceEntry';

const group = { id: 'personal', layout: 'x1', provider: 'fal', status: 'ready', items: [
  { id: 'last', jobId: 'last', aspect: '9:16', url: '/never-played.mp4',
    thumb: '/fixture-poster.svg', meta: { mediaType: 'video', status: 'completed' } }
] };
const noop = () => {};
createRoot(document.getElementById('root')).render(
  <I18nProvider locale="en" dictionary={{}} fallback={{}}>
    <PathnameContext.Provider value="/app">
      <AppRouterContext.Provider value={{ prefetch:noop, push:noop, refresh:noop }}>
        <WorkspaceEntry initialPreviewGroup={group} />
      </AppRouterContext.Provider>
    </PathnameContext.Provider>
  </I18nProvider>
);`;

// Use real video boot, ready shell, dock and CSS. Account/network readers are irrelevant to placement.
test('the video editor keeps the poster position and the open app menu when replacing the boot surface', { timeout: 60_000 }, async () => {
  const fixture = await startWorkspaceReferenceFixture({ source, config: {}, assistanceLive: true, appMenu: 'v3', hostModules: {
    './_hooks/useWorkspaceAppBootstrap': 'export const useWorkspaceAppBootstrap = () => ({});',
    './AppClient': `
      import { WorkspaceAppShell } from './app/(core)/(workspace)/app/_components/WorkspaceAppShell';
      let ready = false;
      const wait = new Promise(resolve => {
        window.finishLoading = () => { ready = true; resolve(); };
      });
      export default function Editor({initialPreviewGroup}) {
        if (!ready) throw wait;
        return <WorkspaceAppShell displayCompositeGroup={initialPreviewGroup} modeLabelLocale="en" recentMedia={<span />}
          normalizedPendingGroups={[]} renderGroups={new Map()} engines={[]} engineId="fixture" selectedEngineId="fixture" activeMode="t2v" composerSurface={<span data-editor-ready />} />;
      }`,
    '@/components/HeaderBar': `
      import { AppSiteMenu } from './components/app/AppSiteMenu.client';
      export function HeaderBar() {
        return <header className="app-connected-header">
          <AppSiteMenu email={null} authResolved isAdmin={false} signinHref="/login" signupHref="/signup" onSignOut={() => {}} />
        </header>;
      }`,
    '@/components/AppSidebar': 'export function AppSidebar() { return null; }',
    './AppNavigation.client': 'export function AppNavigation() { return <nav className="app-navigation-activities" />; }',
    '@/components/GalleryRail': 'export function GalleryRail() { return <aside />; }',
    '@/components/EngineSettingsBar': 'export function EngineSettingsBar() { return null; }',
    '@/components/composer/WorkspaceComposerModel.client': 'export function WorkspaceComposerModel() { return null; }',
  } });
  const browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 412, height: 823 }, { width: 1440, height: 900 }]) {
      const page = await browser.newPage({ viewport });
      try {
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/fixture-poster.svg', route => route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="160"><rect width="90" height="160" fill="#ca7"/></svg>',
        }));
        await page.goto(fixture.url);
        assert.deepEqual(errors, []);
        const poster = page.locator('main [data-workspace-preview-media] figure img');
        await expect(poster).toBeVisible();
        const before = await poster.boundingBox();
        const trigger = page.locator('.app-site-trigger');
        const dialog = page.locator('dialog.app-site-dialog[open]');
        await trigger.click();
        const account = dialog.getByRole('button', { name: 'Account', exact: true });
        await account.click();
        await expect(account).toHaveAttribute('aria-pressed', 'true');
        await account.focus();
        const originalDialog = await dialog.elementHandle();
        await page.waitForFunction(() => 'finishLoading' in window);
        await page.evaluate(() => (window as Window & { finishLoading(): void }).finishLoading());
        await expect.poll(async () => errors[0] ?? await page.locator('[data-editor-ready]').count()).toBe(1);
        assert.equal(await originalDialog.evaluate(el => el.isConnected && el.hasAttribute('open')), true);
        await expect(account).toBeFocused();
        await expect(account).toHaveAttribute('aria-pressed', 'true');
        await expect(dialog.locator('a[href="/billing"]')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
        await expect(poster).toBeVisible();
        const after = await poster.boundingBox();
        assert.ok(before && after);
        for (const key of ['x', 'y', 'width', 'height'] as const) {
          assert.ok(Math.abs(after[key] - before[key]) <= 2,
            `${viewport.width}px poster ${key} changed from ${before[key]} to ${after[key]}`);
        }
      } finally { await page.close(); }
    }
  } finally {
    await browser.close();
    await fixture.close();
  }
});
