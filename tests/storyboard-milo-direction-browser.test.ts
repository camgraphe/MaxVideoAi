import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect, webkit, type Page } from '@playwright/test';
import { stageGuestCreation } from '../frontend/lib/guest-creation-continuation';
import { startStoryboardBrowser, storyboardBrowserNetwork } from './helpers/storyboard-browser-fixture';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cell = (page: Page, n: number) => page.locator(`[data-editor-shot="${n}"] button`).first();
const scope = (page: Page) => page.locator('[data-milo-scope]');
const input = (page: Page) => page.locator('[data-assistance-message]');
const toStory = (page: Page) => scope(page).getByRole('button', { name: 'Whole story' }).click();
const frameRects = (page: Page) => page.locator('[data-editor-shot]').evaluateAll(nodes =>
  nodes.map(node => {
    const r = node.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(Math.round);
  }));
async function ask(page: Page, text: string) {
  await input(page).fill(text);
  await button(page, 'Ask Milo').click();
  await expect(page.locator('[data-assistance-apply]')).toBeEnabled();
}

for (const mobile of [false, true]) {
  test(`Milo keeps the same cells, clock and unsent text when targeting a shot on ${mobile ? 'a phone' : 'desktop'}`,
    { timeout: 60_000 }, async () => {
      const fixture = await startStoryboardBrowser();
      const browser = await (mobile ? webkit : chromium).launch();
      try {
        const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1012, height: 997 },
          isMobile: mobile, hasTouch: mobile });
        const { turns, submissions, errors } = await storyboardBrowserNetwork(page);
        await page.goto(fixture.url);
        const desk = page.locator('[data-storyboard-maker]');
        await expect(input(page)).toBeEditable();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize()!.width,
          'the native quality picker stays inside the viewport, including on iOS');
        await expect(scope(page)).toHaveCount(0);
        await expect(desk).not.toContainText(/Wide shot|New angle|Untitled scene/);
        await expect(desk).toContainText('6 shots for 10 seconds');
        await expect(desk.locator('[data-sticky-quote]').getByRole('button', { name: /Create storyboard/ })).toHaveCount(0);
        await expect(desk.locator('[data-board-rates]')).toContainText('$0.27');
        const draftRates = (await desk.locator('[data-board-rates]').innerText()).trim();
        const help = desk.locator('[data-assistance-help]');
        const helpToggle = desk.locator('[data-storyboard-help]');
        await button(page, 'How does it work?').click();
        await expect(help).toContainText('6 shots for 10 seconds');
        await expect(help).toContainText('Check the image price below the message box');
        await expect(help).toContainText('Milo credits are separate');
        await expect(helpToggle).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(help).toHaveCount(0);
        await expect(helpToggle).toBeFocused();
        const longMessage = 'I want to change the light in the station without moving the camera. '.repeat(3);
        await input(page).fill(longMessage);
        for (const expanded of ['false', 'true']) {
          const resize = page.locator('[data-milo-resize]');
          await expect(resize).toHaveAttribute('aria-expanded', expanded);
          const textRight = await input(page).evaluate(node =>
            node.getBoundingClientRect().right - parseFloat(getComputedStyle(node).paddingInlineEnd));
          assert.ok((await resize.boundingBox())!.x >= textRight, 'the expand button never covers the message');
          await resize.click();
          await expect(input(page)).toHaveValue(longMessage);
        }
        await input(page).fill('Keep this idea as I browse');
        for (const format of ['16:9', '9:16']) {
          await button(page, format).click();
          const first = cell(page, 1);
          await first.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          const before = await frameRects(page);
          assert.equal(before.length, 6);
          await first.click();
          await expect(scope(page)).toContainText('Shot 01 · 0–2 s');
          await expect(first).toHaveAttribute('aria-pressed', 'true');
          await expect(input(page)).toHaveValue('Keep this idea as I browse');
          await expect(desk.locator('textarea:visible')).toHaveCount(1);
          await expect(desk.locator('[data-editor-shot][data-selected=true]')).toHaveCount(1);
          assert.deepEqual(await frameRects(page), before);
          await cell(page, 3).click();
          await expect(scope(page)).toContainText('Shot 03 · 3.5–5 s');
          assert.deepEqual(await frameRects(page), before);
          await expect(first).toHaveAttribute('aria-pressed', 'false');
          await expect(desk.locator('[data-editor-shot][data-selected=true]')).toHaveCount(1);
          await cell(page, 3).click();
          await expect(scope(page)).toHaveCount(0);
          assert.deepEqual(await frameRects(page), before);
          await expect(input(page)).toHaveValue('Keep this idea as I browse');
        }
        assert.equal(turns.length, 0);
        const timeline = page.locator('[data-cut-editor]');
        await timeline.getByRole('button', { name: /^Shot 3 ·/ }).click();
        await expect(cell(page, 3)).toHaveAttribute('aria-pressed', 'true');
        await expect(scope(page)).toContainText('Shot 03 · 3.5–5 s');
        await page.getByRole('slider', { name: 'Cut after shot 3' }).press('ArrowRight');
        await expect(scope(page)).toContainText('Shot 03 · 3.5–5.1 s');
        if (mobile) await page.locator('[data-mobile-target]').getByRole('button', { name: /Back to Milo/ }).tap();
        await helpToggle.click();
        await expect(help).toBeVisible();
        await expect(scope(page)).toContainText('Shot 03 · 3.5–5.1 s');
        await helpToggle.click();
        await expect(input(page)).toBeInViewport();
        await expect(input(page)).toHaveValue('Keep this idea as I browse');
        await ask(page, 'Show the conductor from the train.');
        assert.deepEqual(turns[0].draft.storyboard?.editor?.selected, [3]);
        assert.equal(turns[0].draft.storyboard?.editor?.aspectRatio, '9:16');
        assert.equal(turns[0].draft.storyboard?.cuts[3], 5.1);
        assert.equal(turns[0].draft.text, '');
        await expect(desk.locator('[data-inline-review] li')).toHaveCount(1);
        await expect(desk.locator('[data-inline-review]')).toContainText('Shot 3');
        await expect(desk.locator('[data-inline-review]')).toContainText('3.5–5.1 s');
        await expect(desk.locator('[data-inline-review]')).toContainText('conductor');
        await helpToggle.click();
        await expect(page.locator('[data-assistance-apply]')).not.toBeVisible();
        await help.getByRole('button', { name: 'Back to Milo' }).click();
        await expect(page.locator('[data-assistance-apply]')).toBeEnabled();
        assert.equal(turns.length, 1, 'opening the help for a pending correction never sends another request');
        await expect(desk.locator('[data-assistance-preview-open]')).toHaveCount(0);
        await expect(cell(page, 3)).not.toContainText('conductor');
        await page.locator('[data-assistance-apply]').click();
        await expect(cell(page, 3)).toContainText('conductor');
        await expect(page.locator('[data-draft-grid] [data-written=true]')).toHaveCount(1);
        await button(page, 'Plan the rest').click();
        await expect(scope(page)).toContainText('To plan · 5');
        assert.equal((await desk.locator('[data-board-rates]').innerText()).trim(), draftRates,
          'asking for five more lines does not change the rate for a one-shot image edit');
        await expect(input(page)).toHaveValue(/^Plan the missing shots/);
        assert.equal(turns.length, 1, 'a shortcut only prepares an editable message');
        await button(page, 'Ask Milo').click();
        await expect(page.locator('[data-assistance-apply]')).toBeEnabled();
        await expect(desk.locator('[data-inline-review] li')).toHaveCount(5);
        await expect(desk.locator('[data-inline-review]')).not.toContainText('Shot 3');
        assert.deepEqual(turns[1].draft.storyboard?.editor?.selected, [1, 2, 4, 5, 6]);
        assert.equal(turns[0].sessionId, turns[1].sessionId);
        assert.match(turns[1].draft.text, /3\. Reverse angle/);
        await page.locator('[data-assistance-apply]').click();
        await expect(scope(page)).toHaveCount(0);
        await expect(page.locator('[data-timed-prompt]')).toContainText('conductor');
        await expect(page.locator('[data-timed-prompt]')).toContainText('3.5–5.1 s');
        await expect(page.locator('[data-draft-grid] [data-written=true]')).toHaveCount(6);
        await ask(page, 'Rewrite my story.');
        await expect(desk.locator('[data-create-storyboard]')).toHaveAccessibleName(/Create without changes/);
        assert.deepEqual(turns[2].draft.storyboard?.editor?.selected, []);
        await cell(page, 4).click();
        await expect(page.locator('[data-assistance-apply]:enabled')).toHaveCount(0);
        await expect(desk.locator('[data-create-storyboard]')).toHaveAccessibleName(/Create storyboard/);
        await toStory(page);
        await expect(scope(page)).toHaveCount(0);
        assert.equal(submissions.length, 0);
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
        await fixture.close();
      }
    });
}

test('a short phone keeps the selected shot, approval button, input and price clear of one another', async () => {
  const fixture = await startStoryboardBrowser('es');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    const { submissions, turns, errors } = await storyboardBrowserNetwork(page);
    await page.goto(fixture.url);
    const apply = page.locator('[data-assistance-apply]');
    for (const [i, message] of ['Una mujer corre hacia el tren.', 'Show the conductor from the train.'].entries()) {
      if (i) {
        await cell(page, 3).click();
        await page.locator('[data-mobile-target] button').first().click();
      }
      await input(page).fill(message);
      await button(page, 'Preguntar a Milo').click();
      await expect(page.locator('[data-inline-review] li')).toHaveCount(i ? 1 : 6);
      if (i) await expect(page.locator('[data-create-storyboard]')).toHaveAccessibleName(/Crear sin cambios/);
      await expect(apply).toBeInViewport({ ratio: 1 });
      const positions = await page.evaluate(() => [
        '[data-assistance-transcript]', '[data-assistance-apply]', '[data-assistance-input]',
        '[data-sticky-quote]', '.app-navigation-mobile',
      ].map(selector => {
        const { top, bottom } = document.querySelector(selector)!.getBoundingClientRect();
        return { selector, top, bottom };
      }));
      for (const [index, next] of positions.slice(1).entries()) {
        const previous = positions[index];
        assert.ok(previous.bottom <= next.top + 1, previous.selector + ' overlaps ' + next.selector);
      }
      await apply.click();
      await expect(apply).toHaveCount(0);
    }
    assert.deepEqual(turns[1].draft.storyboard?.editor?.selected, [3]);
    assert.equal(submissions.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await fixture.close();
  }
});

test('signing in restores the unsent message on the selected draft shot without sending it', async () => {
  const fixture = await startStoryboardBrowser('fr');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1012, height: 997 } });
    const { submissions, turns, errors } = await storyboardBrowserNetwork(page);
    const message = 'Elle aperçoit le train derrière le quai.';
    const data = JSON.stringify({ miloSelection:[3], brief: { subject:'', action:'', dialogue:'', style:'cinema',
      visualNotes:'', byLength:{}, miloMessage:message, duration:12 }, length:'medium', previous:null,
      tier:'4k', orientation:'portrait', destination:'universal' });
    const staged = new Map<string, string>();
    stageGuestCreation({ setItem: (key, value) => staged.set(key, value), getItem: () => null, removeItem: () => {} },
      '/app/tools/storyboard', data, 'storyboard-test');
    await page.addInitScript(entries => {
      for (const [k,v] of entries) sessionStorage.setItem(k,v);
    }, Array.from(staged.entries()));
    await page.goto(fixture.url + '/app/tools/storyboard?continueDraft=storyboard-test');
    await expect(input(page)).toHaveValue(message);
    await expect(scope(page)).toContainText('Plan 03');
    await expect(cell(page, 3)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-draft-shot="3"]')).toBeVisible();
    assert.equal(new URL(page.url()).search, '');
    assert.equal(turns.length, 0);
    assert.equal(submissions.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await fixture.close();
  }
});

test('ordinary image clicks replace a correction. Only an explicit addition expands its price and scope', async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    const { submissions, turns, errors } = await storyboardBrowserNetwork(page);
    await page.goto(fixture.url);
    await ask(page, 'A train arrives.');
    assert.deepEqual(turns[0].draft.storyboard?.editor?.selected, []);
    await expect(page.locator('[data-inline-review] li')).toHaveCount(6);
    await expect(page.locator('[data-draft-grid] [data-written=true]')).toHaveCount(0);
    await page.locator('[data-assistance-apply]').click();
    await expect(page.locator('[data-inline-review]')).toHaveCount(0);
    await page.getByRole('button', { name: /Create storyboard/ }).click();
    await expect(button(page, 'Script saved')).toBeVisible();
    await page.setViewportSize({ width: 1012, height: 997 });
    await expect(page.locator('[data-shot-monitor]')).toBeHidden();
    await expect(cell(page, 1)).toBeInViewport();
    const before = await frameRects(page);
    assert.ok(before.every(rect => rect[2] > 200), 'the six images use the available width');
    await cell(page, 1).click();
    await cell(page, 2).click();
    assert.deepEqual(await frameRects(page), before);
    await expect(scope(page)).toContainText('Shot 02');
    await expect(page.locator('[data-editor-shot][data-selected=true]')).toHaveCount(1);
    await expect(page.locator('[data-board-rates]')).toContainText('$0.08');
    await expect(page.locator('[data-retouch-action]')).toHaveCount(0);
    await input(page).fill('Show a red suitcase.');
    await button(page, 'Review edit').click();
    await expect(page.locator('[data-retouch-action]')).toContainText('Retouch shot 02');
    await cell(page, 4).click();
    await expect(page.locator('[data-retouch-action]')).toHaveCount(0);
    await button(page, 'Add shot 5 to edit').click();
    await expect(scope(page)).toContainText('4, 5');
    await expect(page.locator('[data-board-rates]')).toContainText('$0.12');
    await page.locator('[data-storyboard-help]').click();
    await expect(page.locator('[data-assistance-help]')).toContainText('use + on another shot');
    await expect(page.locator('[data-board-rates]')).toContainText('$0.12');
    await page.locator('[data-storyboard-help]').click();
    await ask(page, 'Correct these shots.');
    assert.deepEqual(turns[1].draft.storyboard?.editor?.selected, [4, 5]);
    assert.doesNotMatch(JSON.stringify(turns[1].draft), /red suitcase/);
    await page.locator('[data-assistance-apply]').click();
    await expect(page.locator('[data-retouch-action]')).toContainText('Retouch 2 shots · $0.12');
    await expect(page.getByLabel('New direction for shot 4')).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByLabel('New direction for shot 5')).toBeInViewport({ ratio: 0.9 });
    assert.equal(submissions.length, 1);
    await button(page, 'Edit shot 2').click();
    await expect(page.getByLabel('New direction for shot 2')).toHaveValue('Show a red suitcase.');
    await page.locator('[data-retouch-action] button').click();
    await expect.poll(() => submissions.length).toBe(2);
    const operation = submissions[1].storyboardOperation;
    assert.equal(operation?.kind, 'edit');
    assert.deepEqual(operation.panels, [2]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await fixture.close();
  }
});
