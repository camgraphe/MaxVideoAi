import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect, type Locator } from '@playwright/test';
import { createMarketingNavigationBrowserFixture } from './helpers/marketing-navigation-browser-fixture';
import { getMarketingHeaderNavigation, marketingHeaderNavigation } from '../frontend/config/public-marketing-navigation';

test('only the enabled French header appends the creators destination after the normal sections', () => {
  for (const locale of ['en', 'fr', 'es']) {
    for (const enabled of [false, true]) {
      const links = getMarketingHeaderNavigation(locale, enabled).links;
      if (locale === 'fr' && enabled) {
        assert.deepEqual(links, [...marketingHeaderNavigation.links, { key: 'creators', href: '/createurs' }]);
      } else {
        assert.deepEqual(links, marketingHeaderNavigation.links);
      }
    }
  }
});

async function expectActiveCreator(link: Locator) {
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(link).toHaveCSS('text-decoration-line', 'underline');
  await expect(link).toHaveCSS('text-decoration-thickness', '2px');
  const [ink, brand] = await link.evaluate(node => {
    const swatch = node.appendChild(document.createElement('span'));
    swatch.style.color = 'var(--brand)';
    const colors = [getComputedStyle(node).color, getComputedStyle(swatch).color];
    swatch.remove();
    return colors;
  });
  assert.equal(ink, brand);
}

async function expectHeaderTint(header: Locator, active: boolean) {
  const values = await header.evaluate((node, selected) => {
    const swatch = node.appendChild(document.createElement('span'));
    swatch.style.backgroundColor = selected ? 'color-mix(in srgb, var(--brand) 10%, var(--bg))' : 'var(--bg)';
    swatch.style.borderBottomColor = selected
      ? 'color-mix(in srgb, var(--brand) 24%, var(--hairline))'
      : 'var(--hairline)';
    const actual = getComputedStyle(node);
    const expected = getComputedStyle(swatch);
    const result = {
      actual: [actual.backgroundColor, actual.borderBottomColor],
      expected: [expected.backgroundColor, expected.borderBottomColor],
    };
    swatch.remove();
    return result;
  }, active);
  assert.deepEqual(values.actual, values.expected);
  return values.actual[0];
}

test('the last content link is distinct in SSR, after hydration, and in the mobile menu', async () => {
  const fixture = await createMarketingNavigationBrowserFixture({ creatorsEnabled: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const header = page.locator('.marketing-site > header');
    const desktop = header.locator('nav > :last-child');
    const mobile = page.locator('.marketing-menu-nav > :last-child');
    const loginLinks = page.locator('a[data-analytics-cta-name="marketing_nav_login"]');
    const expectLoginNext = async (target: string) => {
      assert.deepEqual(await loginLinks.evaluateAll(links => links.map(link =>
        new URL((link as HTMLAnchorElement).href).searchParams.get('next'))), [target, target]);
    };
    await page.goto(fixture.url + '/fr/createurs?vue=relier', { waitUntil: 'commit' });
    await expect(desktop).toHaveAttribute('href', '/fr/createurs');
    await expect(mobile).toHaveAttribute('href', '/fr/createurs');
    await expectActiveCreator(desktop);
    await expectActiveCreator(mobile);
    await expectHeaderTint(header, true);
    await expectLoginNext('/fr/createurs');
    fixture.releaseHydration();
    await page.waitForFunction(() => Boolean((window as any).__fixtureHydrated));
    assert.deepEqual(await page.evaluate(() => (window as any).__fixtureHydrationErrors), []);
    for (const width of [1024, 1100, 1121, 1199, 1200, 1260, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(desktop).toBeVisible();
      await expectActiveCreator(desktop);
      const geometry = await header.evaluate(h => {
        const nav = h.querySelector('nav')!;
        return {
          width: h.scrollWidth,
          gap: nav.parentElement!.nextElementSibling!.getBoundingClientRect().left - nav.getBoundingClientRect().right,
        };
      });
      assert.ok(geometry.width <= width, `header overflows at ${width}px`);
      assert.ok(geometry.gap >= 12, `language switch touches the last link at ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const overlay = page.locator('.marketing-menu-overlay');
    await expect(overlay).toBeHidden();
    const lightTint = await expectHeaderTint(header, true);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    const darkTint = await expectHeaderTint(header, true);
    assert.notEqual(darkTint, lightTint);
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await header.locator('button[aria-haspopup="dialog"]').click();
    await expect(mobile).toBeVisible();
    await expectActiveCreator(mobile);
    assert.equal(await mobile.evaluate(n => n.parentElement!.nextElementSibling!.classList.contains('marketing-menu-account')), true);
    for (const query of ['', '?vue=programme', '?vue=galerie', '?vue=credits']) {
      await page.goto(fixture.url + '/fr/createurs' + query, { waitUntil: 'load' });
      await expectActiveCreator(desktop);
      await expectActiveCreator(mobile);
      await expect(overlay).toBeHidden();
      await expectHeaderTint(header, true);
      await expectLoginNext('/fr/createurs');
    }
    for (const href of ['/fr', '/es', '/']) {
      await page.goto(fixture.url + href, { waitUntil: 'load' });
      await expect(overlay).toBeHidden();
      const normalBackground = await expectHeaderTint(header, false);
      await expectLoginNext('/app');
      assert.notEqual(normalBackground, lightTint);
      const creators = page.locator('a.marketing-creators-link');
      if (href === '/fr') {
        assert.equal(await creators.count(), 2);
        assert.equal(await page.locator('a.marketing-creators-link[aria-current]').count(), 0);
      } else {
        await expect(creators).toHaveCount(0);
      }
    }
  } finally { await browser.close(); await fixture.close(); }
});
