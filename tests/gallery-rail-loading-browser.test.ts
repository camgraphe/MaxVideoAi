import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, webkit, type Page } from '@playwright/test';
import tailwindConfig from '../frontend/tailwind.config';
import { buildGalleryFixture } from './helpers/gallery-rail-fixture';

const frontend = join(process.cwd(), 'frontend');
const requireFrontend = createRequire(join(frontend, 'package.json'));
const postcss = requireFrontend('postcss');
const tailwind = requireFrontend('tailwindcss');
const evidenceDirectory = process.env.GALLERY_RAIL_EVIDENCE_DIR;

async function buildStyles() {
  const styles = await Promise.all([
    'app/globals.css', 'src/styles/tokens.css', 'src/styles/skeleton.css', 'src/styles/app-experience.css',
  ].map(file => readFile(join(frontend, file), 'utf8')));
  const result = await postcss([tailwind({ ...tailwindConfig, content: tailwindConfig.content.map(pattern => join(frontend, pattern)) })])
    .process(styles.join('\n').replace(/@(?:import|config)[^;]+;/g, ''), { from: join(frontend, 'app/globals.css') });
  return result.css;
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const rail = document.querySelector('.app-gallery-rail-grid')!;
    return {
      rail: rail.getBoundingClientRect().toJSON(),
      cards: [...rail.querySelectorAll('figure')].map(element => element.getBoundingClientRect().toJSON()),
      placeholders: rail.querySelectorAll('.skeleton').length,
      scrollHeight: document.documentElement.scrollHeight,
    };
  });
}

const styles = buildStyles();
for (const [browserName, launch] of [
  ['chromium', () => chromium.launch()],
  ['webkit', () => webkit.launch()],
] as const) {
  test(`${browserName}: polling preserves mobile rail geometry and pagination adds placeholders`, async () => {
    const browser = await launch();
    const results: unknown[] = [];
    try {
      for (const count of [1, 2]) {
        const script = await buildGalleryFixture({ feedType: 'image', variant: 'mobile', count });
        for (const width of [390, 768]) {
          const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
          const errors: string[] = [];
          page.on('pageerror', error => errors.push(error.message));
          try {
            await page.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="app-experience"><div class="app-image-results-rail"><div id="root"></div></div></body></html>');
            await page.addStyleTag({ content: await styles });
            await page.addScriptTag({ content: script });
            await page.evaluate('galleryFixture.act(galleryFixture.render)');
            await page.locator('figure').last().waitFor();
            const before = await geometry(page);
            assert.equal(before.cards.length, count);
            if (evidenceDirectory && width === 390 && count === 1) {
              await mkdir(evidenceDirectory, { recursive: true });
              await page.screenshot({ path: join(evidenceDirectory, `${browserName}-settled.png`) });
            }
            const refreshing = [];
            for (let cycle = 0; cycle < 3; cycle += 1) {
              await page.evaluate('galleryFixture.act(() => galleryFixture.revalidate(true))');
              refreshing.push(await geometry(page));
              if (evidenceDirectory && cycle === 0 && width === 390 && count === 1) {
                await page.screenshot({ path: join(evidenceDirectory, `${browserName}-refreshing.png`) });
              }
              await page.evaluate('galleryFixture.act(() => galleryFixture.revalidate(false))');
              assert.deepEqual(await geometry(page), before);
            }
            const originalCards = await page.locator('.app-gallery-rail-grid figure').elementHandles();
            await page.evaluate('galleryFixture.act(galleryFixture.loadNextPage)');
            const paginating = await geometry(page);
            assert.equal(paginating.placeholders, 2);
            assert.equal(paginating.cards.length, originalCards.length);
            for (const card of originalCards) assert.ok(await card.evaluate(node => node.isConnected));
            if (evidenceDirectory && width === 390 && count === 1) {
              await page.screenshot({ path: join(evidenceDirectory, `${browserName}-pagination.png`) });
            }
            await page.evaluate('galleryFixture.act(() => galleryFixture.revalidate(false))');
            assert.deepEqual(await geometry(page), before);
            results.push({ count, width, before, refreshing, paginating, errors });
            assert.deepEqual(errors, []);
            for (const during of refreshing) assert.deepEqual(during, before, 'background polling must not add transient cards or move the mobile page');
          } finally {
            await page.close();
          }
        }
      }
    } finally {
      if (evidenceDirectory) {
        await mkdir(evidenceDirectory, { recursive: true });
        await writeFile(join(evidenceDirectory, `${browserName}.json`), JSON.stringify(results, null, 2));
      }
      await browser.close();
    }
  });
}
