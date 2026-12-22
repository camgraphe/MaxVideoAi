import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium, webkit } from '@playwright/test';

const browsers = { chromium: () => chromium.launch(), webkit: () => webkit.launch() };
for (const [name, launch] of Object.entries(browsers)) {
  test(`desktop Academy steps stay under the introduction as the document streams in (${name})`, async () => {
    const css = await readFile('frontend/app/(localized)/[locale]/(marketing)/academy/reader.css', 'utf8');
    const browser = await launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
      await page.setContent(`<style>${css}</style>
        <main class="academy reader-page">
          <div class="academy-reader">
            <div class="academy-overview">Introduction</div>
            <aside class="academy-reference" style="height:850px"></aside>
            <div class="academy-writing">First step</div>
          </div>
        </main>`);
      const positions = await page.locator('.academy-writing').evaluate((column) => {
        const before = column.getBoundingClientRect().top;
        const steps = document.createElement('section');
        steps.style.height = '2400px';
        column.append(steps);
        return { before, after: column.getBoundingClientRect().top };
      });
      assert.equal(positions.after, positions.before);
    } finally {
      await browser.close();
    }
  });
}
