import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { renderBook } from '../scripts/seedance-26-review';
import { readSelection } from '../frontend/server/seedance-26/review';

test('private review keeps decisions offline and exports exactly the shots selected for Camgraph', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'seed26-review-'));
  const book = join(dir, 'review.html');
  const browser = await chromium.launch({ headless: true });
  try {
    await writeFile(book, renderBook());
    const page = await browser.newPage();
    page.setDefaultTimeout(7500);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/, req => { errors.push(req.request().url()); return req.abort(); });
    await page.goto(pathToFileURL(book).href);
    const count = () => page.locator('#items article:visible').count();
    const card = (id: string) => page.locator('#plan-' + id);
    const decide = (id: string, choice: string) => card(id).locator('[data-action="' + choice + '"]').click();
    assert.equal(await count(), 26);
    assert.equal(await page.locator('textarea.prompt[readonly]').count(), 0);
    assert.equal(await page.locator('#items .sketches').count(), 26);
    assert.equal(await page.locator('#shortcuts button').count(), 12);
    assert.equal(await page.locator('.prompt[maxlength]').count(), 0);
    const pageData = JSON.parse((await page.locator('#data').textContent())!);
    assert.equal(Object.keys(pageData.images).length, 30);
    assert.deepEqual(Object.keys(pageData.directions).sort(), ['downbeat','encore','passport','relais','taxi']);
    assert.equal(await page.locator('.casting').count(), 5);
    assert.equal(await page.locator('.casting button').count(), 15);
    assert.equal(await page.locator('.tags span').filter({ hasText:/Départ.*imposé/ }).count(), 8);
    await card('encore').locator('.casting summary').click();
    assert.match(await card('encore').locator('.casting').innerText(), /Rosa, avant la chanson/);
    assert.match(await card('encore').locator('.casting').innerText(), /never first or last frames/);
    await card('encore').locator('.casting summary').click();
    assert.ok(pageData.shots.filter((s: { price?: object }) => s.price).every(
      (s: { durationSec: number }) => s.durationSec >= 10 && s.durationSec <= 20));
    assert.doesNotMatch(JSON.stringify(pageData.shots), /ceramic cup|cup-window|boxer-breakfast|toaster|score-hands-object/);
    await page.locator('#shortcuts button').nth(1).click();
    assert.match(await page.locator('#film-title').innerText(), /témoins/);
    await page.locator('#frames .picture').first().click();
    await page.locator('#other').click();
    await page.locator('#study summary').click();
    assert.match(await page.locator('#study-prompt').innerText(), /bride/i);
    await page.keyboard.press('Escape');
    await page.locator('#view-film').click();
    assert.ok(await card('relais').evaluate(n => n === document.activeElement));
    await card('relais').getByText('Tout lire', { exact: true }).click();
    await page.locator('#contact summary').click();
    assert.equal(await page.locator('#grid button:visible').count(), 26);
    for (const width of [320, 390, 1290]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await page.locator('#plan-relais .prompt').evaluateAll(nodes =>
        nodes.some(n => n.clientHeight < n.scrollHeight - 4)), false);
    }
    await page.locator('#jump-encore').click();
    assert.ok(await card('encore').evaluate(n => n === document.activeElement));
    await page.locator('#contact summary').click();
    await page.locator('[data-group="image"]').click();
    assert.equal(await count(), 6);
    await decide('sail-young', 'keep');
    assert.equal(await card('sail-young').getAttribute('data-status'), 'pending');
    await decide('sail-now', 'keep');
    await decide('sail-young', 'keep');
    await page.locator('#reset').click();
    await decide('sail', 'keep');
    await card('sail-now').locator('.prompt').fill('Different weather.');
    assert.equal(await card('sail').getAttribute('data-status'), 'edit');
    assert.equal(await card('sail-young').getAttribute('data-status'), 'edit');
    const custom = 'Cue the next verse.\n'.repeat(500) + 'One yellow glove. <script>throw 1</script>';
    await card('encore').locator('.prompt').fill(custom);
    await card('encore').locator('.extra:has(textarea) summary').click();
    await card('encore').locator('.editnote').fill('My private note');
    await decide('encore', 'keep');
    // Simulate the previous edition at the same local file URL. The new
    // prices must be used without overwriting yesterday's private choices.
    await page.evaluate(() => {
      const { revision, digest, compatibleDigests, previousPrompts } = JSON.parse(document.querySelector('#data')!.textContent!);
      const prefix = 'camgraph:' + revision + ':';
      const saved = JSON.parse(localStorage.getItem(prefix + digest)!);
      const previous = compatibleDigests[0];
      const line = saved.entries.find((entry: { id: string }) => entry.id === 'downbeat');
      Object.assign(line, { status: 'keep', prompt: previousPrompts.downbeat, note: 'Preserve the pause' });
      localStorage.setItem(prefix + previous, JSON.stringify({ ...saved, digest: previous }));
      localStorage.removeItem(prefix + digest);
    });
    await page.reload();
    assert.equal(await card('encore').getAttribute('data-status'), 'keep');
    assert.equal(await card('encore').locator('.editnote').inputValue(), 'My private note');
    assert.equal(await card('downbeat').getAttribute('data-status'), 'edit');
    assert.match(await card('downbeat').locator('.prompt').inputValue(), /Mom, I’m working/);
    assert.equal(await card('downbeat').locator('.editnote').inputValue(), 'Preserve the pause');
    assert.match(await page.locator('#retail').innerText(), /6,07/);
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#backup').click()]);
    const path = await download.path();
    assert.ok(path);
    const selection = readSelection(JSON.parse(await readFile(path, 'utf8')));
    assert.deepEqual(selection.map(s => s.id), ['encore']);
    assert.equal(selection[0].prompt, custom);
    assert.doesNotMatch(await readFile(path, 'utf8'), /data:image|imagegen|blob:/i);
    assert.doesNotMatch(JSON.stringify(selection), /My private note/);
    await decide('encore', 'skip');
    await page.setInputFiles('#import', path);
    await page.locator('#accept').click();
    await page.locator('#selection').click();
    assert.equal(await count(), 1);
    assert.ok(await card('encore').isVisible());
    const techPath = join(dir, 'score.html');
    await writeFile(techPath, renderBook(true));
    await page.goto(pathToFileURL(techPath).href);
    assert.equal(await page.locator('textarea.prompt[readonly]').count(), 16);
    assert.equal(await page.locator('.casting').count(), 0);
    assert.equal(await page.locator('#feature:visible').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
});
