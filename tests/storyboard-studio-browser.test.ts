import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { chromium, webkit, expect, type Page } from '@playwright/test';
import { STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY } from '../frontend/lib/storyboard-generator-handoff';
import { startStoryboardBrowser, storyboardBrowserNetwork } from './helpers/storyboard-browser-fixture';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
async function capture(page: Page, stage: string) {
  if (!process.env.STORYBOARD_QA) return;
  const name = join(process.env.STORYBOARD_QA, `studio-simulated-${page.viewportSize()?.width}-${stage}`);
  await page.screenshot({ path: name + '-screen.jpg', quality: 90 });
  await page.screenshot({ path: name + '.jpg', fullPage: true, quality: 87 });
}

async function proposal(page: Page, action: string) {
  await page.locator('[data-assistance-message]').fill(action);
  await button(page, 'Ask Milo').click();
  await page.locator('[data-assistance-apply]').click();
}

const picture = (page: Page, index: number) => page.locator(`[data-editor-shot="${index}"] button`).first();
const videoText = (page: Page) => page.getByRole('textbox', { name: 'Video prompt', exact: true });
const wholeStory = (page: Page) => page.locator('[data-milo-scope]').getByRole('button', { name: 'Whole story' });
async function openText(page: Page) {
  if (await wholeStory(page).isVisible()) await wholeStory(page).click();
  if (!await videoText(page).isVisible()) await button(page, 'Edit prompt').click();
  return videoText(page);
}

test('Storyboard Maker keeps shot timing, selected edits and prompt text together through Milo, video and continuation', { timeout: 100_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  try {
    for (const width of [1440, 390]) {
      const browser = width === 1440 ? await chromium.launch() : await webkit.launch();
      try {
        const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 960 } });
        page.setDefaultTimeout(7500);
        const { submissions, turns, errors } = await storyboardBrowserNetwork(page);
        try {
          await page.goto(fixture.url + '/?example=high-tide');
          await expect(page.getByRole('tab')).toHaveCount(0);
          await expect(page.locator('[data-assistance-message]')).toHaveCount(1);
          await proposal(page, 'Write the shots');
          await expect(page.locator('[data-timed-prompt]')).toContainText('She turns.');
          await capture(page, 'suggestions');
          const grip = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
          await grip.press('ArrowRight');
          await openText(page);
          const sample = page.getByRole('textbox', { name: 'Video prompt', exact: true });
          await expect(sample).toHaveValue(/0–2\.1 s/);
          const preview = await sample.inputValue();
          await capture(page, 'timing');
          await button(page, /Create storyboard/).click();
          await expect(button(page, 'Script saved')).toBeDisabled();
          await expect(await openText(page)).toHaveValue(preview);
          assert.doesNotMatch(submissions[0].prompt, /Shot boundaries|10s AI video|2\.1 s/);
          assert.equal(submissions[0].storyboardScript?.cuts[1], 2.1);
          assert.match(submissions[0].prompt, /She turns\./);
          assert.match(submissions[0].prompt, /She runs\./);
          await picture(page, 2).click();
          await button(page, 'Add shot 5 to edit').click();
          await button(page, 'Add shot 3 to edit').click();
          await button(page, 'Retouch image').click();
          await page.getByLabel('New direction for shot 3', { exact: true }).fill('Hidden proposal.');
          await button(page, 'Remove shot 3 from edit').click();
          await button(page, 'Widen framing').click();
          const shared = page.getByRole('textbox', { name: 'Edit', exact: true });
          await expect(shared).toHaveValue(/^Move the camera back/);
          const suggestion = await shared.inputValue();
          await expect(button(page, /Retouch 2 shots/)).toContainText('$0.12');
          assert.equal(submissions.length, 1, 'preparing a wider shot never submits');
          await proposal(page, 'Suggest new actions');
          assert.equal(turns[1].draft.storyboard?.editor?.pendingEdit, suggestion);
          assert.doesNotMatch(JSON.stringify(turns[1].draft), /Hidden proposal/);
          await shared.clear();
          assert.deepEqual(turns[1].draft.storyboard?.editor?.selected, [2, 5]);
          assert.equal(turns[1].draft.references[0].label, 'Current board');
          const boardSource = turns[1].draft.references[0]?.ref;
          assert.ok(boardSource?.type === 'job-output');
          assert.equal(boardSource.jobId, submissions[0].jobId);
          await expect(page.getByLabel('Use shot 1', { exact: true })).toHaveCount(0);
          await capture(page, 'milo-edit');
          await expect(page.getByLabel('New direction for shot 2', { exact: true })).toHaveValue('She opens the door.');
          await expect(page.getByLabel('New direction for shot 5', { exact: true })).toHaveValue('Change the time of day.');
          assert.equal(submissions.length, 1);
          await page.getByLabel('New direction for shot 5', { exact: true }).clear();
          await expect(button(page, /Retouch 2 shots/)).toBeDisabled();
          await page.getByLabel('New direction for shot 5', { exact: true }).fill('Show the wheels.');
          await button(page, 'Add shot 1 to edit').click();
          await page.getByLabel('New direction for shot 1', { exact: true }).fill('Cut to the moon.');
          await button(page, 'Remove shot 1 from edit').click();
          await expect(button(page, /Retouch 2 shots/)).toBeEnabled();
          if (width === 390) {
            await expect(page.locator('[data-mobile-target]')).toContainText('Retouch image · $0.12');
            await expect(page.locator('[data-mobile-target]').getByRole('button', { name: /Back to Milo/ })).toBeInViewport();
            await page.locator('[data-mobile-target]').getByRole('button', { name: /Back to Milo/ }).click();
          }
          const retouch = page.locator('[data-sticky-quote] [data-retouch-action]');
          await expect(retouch).toContainText('$0.12');
          await expect(retouch).toBeInViewport({ ratio: 0.96 });
          await expect(page.locator('[data-assistance-message]')).toBeInViewport({ ratio: 0.95 });
          await expect(button(page, /Retouch 2 shots/)).toContainText('$0.12');
          await expect(page.getByText('One edit for 2 shots.', { exact: false })).toContainText('$0.16');
          await capture(page, 'edit');
          await button(page, /Retouch 2 shots/).click();
          await expect.poll(() => submissions.length).toBe(2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind:'edit', parentJobId:submissions[0].jobId, panels:[2,5], render:'selection' });
          const original = (i: number) => fixture.url + '/renders/' + submissions[i].jobId + '.webp';
          assert.deepEqual(submissions[1].imageUrls, [original(0)]);
          assert.doesNotMatch(submissions[1].prompt, /Cut to the moon|Remove the train|Replace the setting|Show the sky|Change the time of day|She drops her bag/);
          assert.match(submissions[1].prompt, /Shot 2 direction: She opens the door/);
          assert.match(submissions[1].prompt, /Shot 5 direction: Show the wheels/);
          await expect(button(page, 'Script saved')).toBeDisabled();
          await page.getByRole('combobox', { name:'Video model' }).selectOption('happywan');
          const model = page.getByRole('combobox', { name:'Video model' });
          const audio = page.getByRole('checkbox', { name:'Generate sound with the video' });
          await model.selectOption('kling-v4');
          await expect(audio).toHaveCount(0);
          await model.selectOption('happywan');
          await picture(page, 2).click();
          await button(page, 'Dialogue & sound').click();
          await audio.check();
          await wholeStory(page).click();
          await proposal(page, 'Refine the video prompt');
          assert.equal(turns.length, 3);
          assert.equal(turns[2].draft.workflow, 'storyboard');
          assert.equal(turns[2].draft.storyboard?.editor?.sound, true);
          assert.equal(turns[2].draft.storyboard?.editor?.resolution, '720p');
          assert.equal(turns[0].sessionId, turns[2].sessionId);
          assert.equal(turns[2].draft.storyboard?.editor?.videoTarget, 'happywan');
          const ref = turns[2].draft.references[0]?.ref;
          assert.ok(ref?.type === 'job-output');
          assert.equal(ref.jobId, submissions[1].jobId);
          assert.match(turns[2].draft.storyboard?.editor?.videoPrompt!, /0–2\.1 s/);
          assert.match(turns[2].draft.storyboard?.editor?.videoPrompt!, /\[2\.1–3\.5 s · panel 2, row 1 col 2\] Shot 2\. She opens the door/);
          assert.match(turns[2].draft.storyboard?.editor?.videoPrompt!, /\[6\.5–8 s · panel 5, row 3 col 1\] Shot 5\. Show the wheels/);
          const editor = await openText(page);
          await expect(editor).toHaveValue(/Keep motion fluid\./);
          const edited = await editor.inputValue() + '\nEnd on her face.';
          await editor.fill(edited);
          const cut = grip;
          await cut.press('ArrowRight');
          await expect(editor).toHaveValue(edited.replace('0–2.1 s', '0–2.2 s').replace('2.1–3.5 s', '2.2–3.5 s'));
          await cut.press('ArrowLeft');
          await expect(editor).toHaveValue(edited);
          await editor.fill('Free form with my own timing.');
          await expect(cut).toBeDisabled();
          await editor.fill(edited);
          await expect(cut).toBeEnabled();
          await capture(page, 'video');
          await button(page, 'Export to Create').click();
          const review = page.getByRole('dialog', { name: 'Ready for Create' });
          await expect(review).toBeVisible();
          await expect(review.locator('li')).toHaveCount(6);
          await expect(review.locator('li').nth(1)).toContainText('2.1–3.5 s');
          await expect(review.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src', original(1));
          await expect(review.getByRole('combobox', { name: 'Video model' })).toHaveValue('happywan');
          const videoSize = review.getByRole('combobox', { name: 'Resolution' });
          await expect(videoSize).toHaveValue('720p');
          await videoSize.selectOption('1080p');
          await review.getByRole('button', { name: 'View as text' }).click();
          await expect(review.getByRole('textbox')).toHaveValue(edited);
          await review.getByRole('button', { name: 'Shot list' }).click();
          await capture(page, 'export');
          await review.getByRole('button', { name: 'Open in Create' }).click();
          await expect(review).toHaveCount(0);
          const transfer = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key + ':owner')!), STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY);
          assert.equal(transfer.prompt, edited);
          assert.equal(transfer.audioEnabled, true);
          assert.equal(transfer.imageUrl, original(1));
          assert.equal(transfer.referenceFieldId, 'reference_image_urls');
          assert.equal(transfer.engineId, 'happywan');
          assert.equal(transfer.resolution, '1080p');
          assert.match(await page.evaluate(() => (window as any).destination), /engine=happywan/);
          await button(page, 'Next board').click();
          const subject = page.locator('[data-assistance-message]');
          await expect(subject).toHaveValue('');
          await subject.fill('Inside the train, she opens the package.');
          await button(page, 'Use my text').click();
          await page.getByLabel('Number of shots', { exact:true }).selectOption('8');
          await page.getByLabel('Board duration', { exact:true }).selectOption('15');
          await capture(page, 'continue');
          await button(page, /Create storyboard/).click();
          await expect.poll(() => submissions.length).toBe(3);
          assert.deepEqual(submissions[2].storyboardOperation, { kind:'continue', parentJobId:submissions[1].jobId });
          assert.equal(submissions[2].imageUrls?.[1], original(1));
          await expect(page.getByText(/Board 2 · 10–25 s/).first()).toBeVisible();
          await expect(await openText(page)).toHaveValue(/0–2 s/);
          await expect(editor).not.toHaveValue(/End on her face/);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth + 1),true);
          const family = page.getByRole('navigation', { name: 'Linked storyboards' });
          await family.getByRole('button', {name:'Play boards · 25 s'}).click();
          const scene = page.getByRole('dialog', { name:'Linked storyboards' });
          await expect(scene).toBeVisible();
          await scene.getByRole('button', { name:'Pause', exact:true }).click();
          await scene.getByRole('button', { name:/^Board 1 · Shot 6 ·/ }).click();
          await page.keyboard.press('ArrowRight');
          await expect(scene.locator('p:visible')).toContainText('10–12 s · Board 2 · Shot 1');
          await expect(scene.locator('[data-storyboard-frame="1"] img')).toHaveAttribute('src', original(2));
          const passenger = scene.locator('[data-storyboard-frame="1"] img');
          await expect.poll(() => passenger.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1672);
          const rendered = await passenger.boundingBox();
          assert.ok(rendered && Math.abs(rendered.width / rendered.height - 1672 / 941) < .02);
          await capture(page, 'link');
          await page.keyboard.press('ArrowLeft');
          await expect(scene.locator('p:visible')).toContainText('8–10 s · Board 1 · Shot 6');
          await expect(scene.locator('[data-storyboard-frame="6"] img')).toHaveAttribute('src', original(1));
          await page.keyboard.press('Escape');
          await expect(scene).toHaveCount(0);
          await capture(page, 'sequence');
          await family.getByRole('button', { name: 'Board 1', exact:true }).click();
          await expect(page.getByRole('combobox', { name:'Video model' })).toHaveValue('happywan');
          await button(page,'Export to Create').click();
          await expect(page.getByRole('combobox', { name: 'Resolution' })).toHaveValue('1080p');
          await page.keyboard.press('Escape');
          await openText(page);
          await expect(editor).toHaveValue(edited);
          await button(page, 'Before this edit').click();
          await expect(await openText(page)).toHaveValue(preview);
          assert.equal(submissions.length, 3);
          assert.deepEqual(errors, []);
        } catch (error) {
          console.error(errors, (await page.locator('body').innerText()).slice(0,1250));
          await capture(page, 'failure');
          throw error;
        }
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});

async function moveFirstCut(page: Page, touch: boolean) {
  const grip = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
  await grip.scrollIntoViewIfNeeded();
  const [cut, ruler] = await Promise.all([grip.boundingBox(), page.locator('[data-cut-editor] input[type=range]').boundingBox()]);
  if (!cut || !ruler) throw new Error('Missing cut handle');
  const x = cut.x + cut.width / 2;
  const y = cut.y + cut.height / 2;
  const delta = ruler.width * 0.04;
  if (touch) {
    assert.equal(await grip.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x, y }), true);
    const client = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', offset: number) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + offset, y }] });
    await send('touchStart', 0);
    for (let i = 1; i <= 5; i++) await send('touchMove', delta * i / 5);
    await send('touchEnd', 0);
    await client.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + delta, y, { steps: 8 });
    await page.mouse.up();
  }
  await expect(grip).toHaveAttribute('aria-valuenow', '2.4');
  await expect(page.locator('[data-fine-cut]')).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(grip).toHaveAttribute('aria-valuenow', '2');
  await button(page, 'Redo').click();
  await expect(grip).toHaveAttribute('aria-valuenow', '2.4');
}

test('both film formats keep mobile cut handles above app navigation, including after scrolling a small screen', async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    for (const [width, height] of [[390, 844], [320, 684], [430, 932]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const { errors } = await storyboardBrowserNetwork(page);
      for (const orientation of ['portrait', 'landscape']) {
        await page.goto(fixture.url + '/?example=high-tide&orientation=' + orientation);
        const shots = page.locator('[data-editor-shot]');
        await expect(shots).toHaveCount(6);
        const grip = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
        if (width === 320) await grip.scrollIntoViewIfNeeded();
        const nav = await page.locator('.app-navigation-mobile').boundingBox();
        const track = await page.locator('[data-cut-editor]').boundingBox();
        const first = await picture(page, 1).boundingBox();
        const bar = await page.locator('[data-storyboard-maker] h1').locator('..').boundingBox();
        assert.ok(first && bar && first.y >= bar.y + bar.height, JSON.stringify({ width, orientation, bar, first }));
        assert.ok(track && nav && track.y + track.height < nav.y, JSON.stringify({ width, orientation, nav, track }));
        assert.equal(await grip.evaluate(el => {
          const box = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }), true);
        await capture(page, 'mobile-' + orientation);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('three portrait boards and the film player share one mobile row above six full frames', { timeout: 60_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await webkit.launch();
  try {
    for (const [width, height] of [[320, 684], [390, 844], [430, 932]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const { errors } = await storyboardBrowserNetwork(page);
      await page.goto(fixture.url + '/?example=high-tide&revision=rescue&film=45&orientation=portrait&board=2');
      const rail = page.getByRole('navigation', { name: 'Linked storyboards' });
      await expect(button(page, 'Board 2')).toHaveAttribute('aria-current', 'step');
      const full = button(page, 'Play boards · 45 s');
      await expect(full).toBeVisible();
      const row = await rail.getByRole('button').evaluateAll(buttons => buttons.map(button => {
        const r = button.getBoundingClientRect();
        return { center: r.top + r.height / 2, left: r.left, right: r.right };
      }));
      assert.equal(row.length, 4);
      assert.ok(row.every(r => Math.abs(r.center - row[0].center) < 2 && r.left >= 0 && r.right <= width),
        JSON.stringify({ width, row }));
      const shots = page.locator('[data-editor-shot]');
      await expect(shots).toHaveCount(6);
      const nav = await page.locator('.app-navigation-mobile').boundingBox();
      const last = await shots.last().boundingBox();
      assert.ok(nav && last && last.y + last.height <= nav.y, JSON.stringify({ width, nav, last }));
      if (width >= 390) {
        const play = await button(page, 'Play').boundingBox();
        assert.ok(play && play.y + play.height < nav.y, JSON.stringify({ width, nav, play }));
      }
      await capture(page, 'film-rail');
      await full.tap();
      const viewer = page.getByRole('dialog', { name: 'Linked storyboards' });
      await expect(viewer).toContainText('Pick a marker to pause on a shot.');
      await viewer.getByRole('button', { name: 'Pause', exact: true }).tap();
      const steps = viewer.locator('[data-viewer-shot]');
      await expect(steps).toHaveCount(6);
      const targets = await steps.evaluateAll(elements => elements.map(el => {
        const { width, height } = el.getBoundingClientRect();
        const bar = el.querySelector('span')!.getBoundingClientRect();
        return { width, height, ink: bar.width, stroke: bar.height };
      }));
      assert.ok(targets.every(t => t.width >= 24 && t.height >= 40 && t.ink >= 20 && t.stroke >= 4),
        JSON.stringify({ width, targets }));
      const bounds = () => viewer.evaluate(dialog => {
        const frame = dialog.querySelector('[data-storyboard-frame]')!.getBoundingClientRect();
        const play = dialog.querySelector('[aria-label="Play"]')!.getBoundingClientRect();
        return { top: frame.top, height: frame.height, ratio: frame.width / frame.height, play: play.top,
          overflow: Math.max(dialog.scrollHeight - dialog.clientHeight, dialog.scrollWidth - dialog.clientWidth) };
      });
      const first = await bounds();
      assert.ok(first.overflow < 2 && Math.abs(first.ratio - 9 / 16) < 0.001 && first.height > height / 2, JSON.stringify(first));
      await steps.nth(4).tap();
      await expect(viewer.locator('p:visible')).toContainText('9.8–12 s · Board 1 · Shot 5');
      await expect(steps.nth(4)).toHaveAttribute('aria-pressed', 'true');
      await capture(page, 'film-monitor');
      await steps.last().tap();
      await viewer.getByRole('button', { name: 'Shot 7', exact: true }).tap();
      await expect(viewer.locator('p:visible')).toContainText('15–18 s · Board 2 · Shot 1');
      assert.deepEqual(await bounds(), first, 'the camera and playback controls stay still when the caption changes');
      await capture(page, 'film-key');
      if (width === 320) {
        await page.setViewportSize({ width: 568, height: 320 });
        await expect.poll(async () => (await bounds()).height).toBeGreaterThan(256);
        const turned = await bounds();
        assert.ok(turned.overflow < 2 && Math.abs(turned.ratio - 9 / 16) < 0.001, JSON.stringify(turned));
        await capture(page, 'film-turned');
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('Milo leaves the full creation price and button above the app menu on a short phone', async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 686 }, isMobile: true, hasTouch: true });
    const { errors } = await storyboardBrowserNetwork(page);
    await page.goto(fixture.url + '/?example=high-tide&revision=rescue&orientation=portrait&film=45&board=2');
    const create = button(page, /Create storyboard/);
    await expect(create).toContainText('$0.27');
    await expect(button(page, 'Copy 45 s · Full video prompt')).toBeVisible();
    await expect(button(page, 'Copy 15 s · Board 2 prompt')).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect.poll(() => create.evaluate(el => {
      const r = el.getBoundingClientRect();
      const nav = document.querySelector('.app-navigation-mobile')?.getBoundingClientRect();
      return nav && r.bottom < nav.top && [r.top + 1, r.bottom - 1].every(y =>
        el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    })).toBe(true);

    // Denied clipboard access selects the entire board once. Editing the
    // selected text must not return the caret to the active shot.
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
    await button(page, 'Copy 15 s · Board 2 prompt').tap();
    const local = videoText(page);
    await expect(local).toBeFocused();
    const original = await local.inputValue();
    assert.deepEqual(await local.evaluate((n:HTMLTextAreaElement) => [n.selectionStart, n.selectionEnd]), [0, original.length]);
    await local.evaluate((n:HTMLTextAreaElement) => n.setSelectionRange(n.value.length, n.value.length));
    await page.keyboard.insertText(' More');
    await expect(local).toHaveValue(original + ' More');
    await page.keyboard.insertText(' room.');
    await expect(local).toHaveValue(original + ' More room.');

    await button(page, 'Export to Create').tap();
    const dialog = page.getByRole('dialog', { name: 'Ready for Create' });
    await expect(dialog.locator('footer')).toContainText('Review the video price');
    const fullCopy = dialog.getByRole('button', { name: 'Copy 45 s · Full video prompt', exact: true });
    const inView = (n: Element) => {
      const r = n.getBoundingClientRect();
      return [r.top + 1, r.bottom - 1].every(y => n.contains(document.elementFromPoint(r.left + r.width / 2, y)));
    };
    await expect.poll(() => fullCopy.evaluate(inView)).toBe(true);
    await fullCopy.tap();
    const text = dialog.getByRole('textbox');
    await expect(text).toBeFocused();
    await expect.poll(() => text.evaluate(inView)).toBe(true);
    assert.ok((await text.inputValue()).includes(' More room.'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await fixture.close(); }
});

test('tap a cut to adjust tenths without dragging, including adjacent cuts on a phone', { timeout: 55_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390, 320]) {
      const touch = width < 500;
      const page = await browser.newPage({ viewport: { width, height: touch ? 776 : 940 }, isMobile: touch, hasTouch: touch });
      const { errors } = await storyboardBrowserNetwork(page);
      await page.goto(fixture.url + '/?example=high-tide&orientation=portrait');
      const first = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
      const second = page.getByRole('slider', { name: 'Cut after shot 2', exact: true });
      const controls = page.locator('[data-fine-cut]');
      await expect(first).toHaveAttribute('aria-valuenow', '2');
      await expect(controls).toHaveCount(0);
      assert.ok((await first.boundingBox())!.width >= 24);
      await first.scrollIntoViewIfNeeded();
      if (touch) await first.tap();
      else await first.press('Enter');
      await expect(controls).toHaveAttribute('data-fine-cut', '1');
      const later = controls.getByRole('button', { name: /Extend/ });
      if (touch) await later.tap();
      else await later.click();
      await expect(first).toHaveAttribute('aria-valuenow', '2.1');
      await expect(second).toHaveAttribute('aria-valuenow', '3.5');
      await capture(page, 'precision');
      await later.press('Escape');
      await expect(controls).toHaveCount(0);
      await expect(first).toBeFocused();
      await openText(page);
      await expect(videoText(page)).toHaveValue(/\[0–2\.1 s · panel 1, row 1 col 1\].*\n\[2\.1–3\.5 s · panel 2, row 1 col 2\]/);
      await button(page, 'Undo').click();
      await expect(first).toHaveAttribute('aria-valuenow', '2');
      if (touch) {
        await first.press('End');
        await expect(first).toHaveAttribute('aria-valuenow', '3.3');
        await first.scrollIntoViewIfNeeded();
        await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
        const box = (await first.boundingBox())!;
        // The next hit area overlaps the first. The closest divider wins.
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await expect(controls).toHaveAttribute('data-fine-cut', '1');
        await expect(later).toBeDisabled();
        await controls.getByRole('button', { name: /Shorten/ }).tap();
        await expect(first).toHaveAttribute('aria-valuenow', '3.2');
        await expect(second).toHaveAttribute('aria-valuenow', '3.5');
        await button(page, 'Undo').tap();
        await expect(controls).toHaveCount(0);
        await expect(first).toHaveAttribute('aria-valuenow', '3.3');
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('a mouse or touch trim is one edit and only approved shot dialogue goes to the video and the saved script', { timeout: 100_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const touch = width < 500;
      const page = await browser.newPage({ viewport: { width, height: touch ? 844 : 960 }, isMobile: touch, hasTouch: touch });
      page.setDefaultTimeout(7500);
      const { submissions, turns, errors, saved } = await storyboardBrowserNetwork(page);
      const prompt = page.getByRole('textbox', { name: 'Video prompt', exact: true });
      const line = page.getByRole('textbox', { name: 'Dialogue', exact: true });
      const sound = page.getByRole('textbox', { name: 'Sound', exact: true });
      try {
        await page.goto(fixture.url + '/?example=high-tide');
        await button(page, 'Rename storyboard').click();
        const name = page.getByRole('textbox', { name: 'Rename storyboard' });
        await name.fill('The Last Departure');
        await name.press('Enter');
        if (touch) {
          const nav = await page.locator('.app-navigation-mobile').boundingBox();
          const timing = await page.locator('[data-cut-editor]').boundingBox();
          assert.ok(nav && timing && timing.y + timing.height < nav.y, JSON.stringify({ timing, nav }));
        }
        await moveFirstCut(page, touch);
        await picture(page, 2).click();
        await button(page, 'Dialogue & sound').click();
        await expect(line).toBeInViewport({ ratio: 0.9 });
        await expect(page.locator('[data-scene-milo] .app-reference-add-compact')).toBeInViewport({ ratio: 0.95 });
        await page.getByRole('textbox', { name: 'Speaker' }).fill('June');
        await sound.fill('A distant whistle.');
        await page.locator('[data-assistance-message]').fill('Write a line');
        await button(page, 'Ask Milo').click();
        await expect(page.locator('[data-assistance-apply]')).toBeEnabled();
        assert.equal(turns.length, 1);
        assert.deepEqual(turns[0].draft.storyboard?.editor?.selected, [2]);
        assert.equal(turns[0].draft.storyboard?.editor?.cues?.[1]?.speaker, 'June');
        assert.equal(turns[0].draft.storyboard?.cuts[1], 2.4);
        assert.deepEqual(turns[0].draft.references, []);
        await expect(line).toHaveValue('');
        await page.locator('[data-assistance-apply]').click();
        await expect(line).toHaveValue('Hold that train!');
        await button(page, 'Extend this shot by 0.1 s').click();
        await expect(page.getByRole('slider', { name: 'Cut after shot 2' })).toHaveAttribute('aria-valuenow', '3.6');
        await button(page, 'Shorten this shot by 0.1 s').click();
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowRight');
        await expect(line).toHaveValue('Hold that train!');
        await expect(page.locator('[data-shot-dialogue="2"]')).toContainText('2.5–3.5 s');
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowLeft');
        await expect(line).toHaveValue('Hold that train!');
        await expect(page.getByRole('checkbox', { name: 'Generate sound with the video' })).toBeChecked();
        await capture(page, 'dialogue');
        await openText(page);
        await expect(prompt).toHaveValue(/\[2\.4–3\.5 s · panel 2, row 1 col 2\] Shot 2\.[^\n]+June: “Hold that train!” Sound: A distant whistle\./);
        const draft = await prompt.inputValue();
        assert.doesNotMatch(draft, /The Last Departure/);
        assert.equal(draft.match(/Hold that train!/g)?.length, 1);
        await button(page, /Create storyboard/).click();
        await expect(button(page, 'Script saved')).toBeDisabled();
        await expect(await openText(page)).toHaveValue(draft);
        assert.equal(submissions.length, 1);
        assert.doesNotMatch(submissions[0].prompt, /2\.4|The Last Departure|Hold that train|distant whistle|June|Shot boundaries|Shot 2 sound|Dialogue\/audio/);
        assert.equal(submissions[0].storyboardScript?.cues?.[1]?.line, 'Hold that train!');
        await picture(page, 2).click();
        await button(page, 'Dialogue & sound').click();
        await expect(line).toHaveValue('Hold that train!');
        await line.fill('Wait!');
        await page.getByRole('checkbox', {name:'Silence for this shot'}).check();
        await openText(page);
        await expect(prompt).toHaveValue(/\[2\.4–3\.5 s · panel 2, row 1 col 2\][^\n]+Silence\./);
        await expect(prompt).not.toHaveValue(/June|Hold that train|Wait!|distant whistle/);
        await picture(page, 2).click();
        await button(page, 'Dialogue & sound').click();
        await page.getByRole('checkbox', {name:'Silence for this shot'}).uncheck();
        await expect(line).toHaveValue('Wait!');
        await openText(page);
        const revised = draft.replace('Hold that train!', 'Wait!');
        await expect(prompt).toHaveValue(revised);
        await prompt.fill(revised + '\nEnd on a close-up.');
        await button(page, 'Save script').click();
        await expect(button(page, 'Script saved')).toBeDisabled();
        assert.equal(saved[0]?.script.cues?.[1]?.line, 'Wait!');
        assert.equal(saved[0]?.script.cuts[1], 2.4);
        assert.equal(saved[0]?.version, 0);
        assert.equal(saved[0]?.script.name, 'The Last Departure');
        await capture(page, 'saved');
        await page.reload();
        await button(page, 'My storyboards').click();
        const archive = page.getByRole('dialog', { name: 'My storyboards', exact: true });
        await expect(archive).toContainText('The Last Departure');
        await archive.locator('img').first().evaluate((element: HTMLImageElement) => element.decode());
        await capture(page, 'archive');
        await archive.getByRole('button', { name: /The Last Departure/ }).click();
        await expect(await openText(page)).toHaveValue(revised + '\nEnd on a close-up.');
        await expect(button(page, 'Script saved')).toBeDisabled();
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowLeft');
        await expect(prompt).toHaveValue(/\[2\.3–3\.5 s · panel 2, row 1 col 2\][^\n]+June: “Wait!”/);
        await button(page, 'Save script').click();
        await expect(button(page, 'Script saved')).toBeDisabled();
        assert.equal(saved[1]?.version, 1);
        assert.equal(saved[1]?.script.cuts[1], 2.3);
        await button(page, 'Next board').click();
        await expect(page.locator('[data-assistance-message]')).toHaveValue('');
        await expect(page.getByRole('button', { name: /The Last Departure/ })).toBeVisible();
        assert.equal(submissions.length, 1);
        assert.deepEqual(errors, []);
      } catch (error) {
        console.error(errors, (await page.locator('body').innerText()).slice(0, 1450));
        await capture(page, 'dialogue-failure');
        throw error;
      } finally { await page.close(); }
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('the pencil retouches just one shot at the displayed rate and preserves an independently exportable original', { timeout: 100_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  try {
    for (const width of [1440, 390]) {
      const browser = width === 1440 ? await chromium.launch() : await webkit.launch();
      try {
        const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 960 } });
        const { submissions, saved, errors } = await storyboardBrowserNetwork(page);
        page.setDefaultTimeout(7500);
        const requests: string[] = [];
        page.on('request', request => {
          if (request.url().includes('/api/images/estimate')) requests.push(request.postData()!);
        });
        const rates = page.locator('[data-board-rates]');
        const onScreen = async () => {
          const rect = await rates.boundingBox();
          const nav = await page.locator('.app-navigation-mobile').boundingBox();
          const top = await page.locator('.app-connected-header').boundingBox();
          const bottom = nav?.y ?? page.viewportSize()!.height;
          assert.ok(rect && top && rect.y >= top.y + top.height - 1 && rect.y + rect.height <= bottom + 1,
            JSON.stringify({ rect, top, bottom }));
          if (width === 390) assert.ok(nav && nav.height >= 60);
        };
        try {
          await page.goto(fixture.url + '/?example=high-tide');
          const create = button(page, /Create storyboard/);
          await expect(create).toContainText('$0.27');
          await expect(rates).toContainText('Edit 1 shot $0.08');
          await expect(rates).toContainText('Edit 2 shots $0.12');
          await expect(page.locator('[data-editor-shot]')).toHaveCount(6);
          await page.locator('[data-storyboard-model]').selectOption('happywan');
          await rates.getByRole('button').first().click();
          await expect(rates.locator('dl')).toContainText('$0.12');
          await expect(rates.locator('dl')).toContainText('$0.18');
          await capture(page, 'rate-table');
          await rates.getByRole('button').first().click();
          await onScreen();
          await create.click();
          const prompt = page.getByRole('textbox', { name: 'Video prompt', exact: true });
          await expect(button(page, 'Script saved')).toBeDisabled();
          await openText(page);
          await expect(prompt).toBeVisible();
          const initial = await prompt.inputValue();
          await expect(button(page, 'Script saved')).toBeDisabled();
          await expect(rates).toContainText('$0.08');
          const estimates = requests.length;
          assert.equal(submissions.length, 1);
          await button(page, 'Edit shot 3').click();
          const editOne = button(page, /Retouch shot 03/);
          const instruction = page.getByLabel('New direction for shot 3', { exact: true });
          await expect(page.getByRole('textbox', { name: 'Edit', exact: true })).toHaveCount(0);
          await expect(editOne).toContainText('$0.08');
          await expect(editOne).toBeDisabled();
          await expect(page.getByText('5 shots stay identical.', { exact:false })).toBeVisible();
          await button(page, 'Widen framing').click();
          const framing = page.getByRole('textbox', { name: 'Edit', exact: true });
          await expect(instruction).toHaveValue(/^Move the camera back/);
          await expect(framing).toHaveCount(0);
          await expect(editOne).toBeEnabled();
          await capture(page, 'widen');
          await instruction.clear();
          await expect(editOne).toBeDisabled();
          await instruction.fill('Reverse angle. The conductor sees her through the glass.');
          await button(page, 'Widen framing').click();
          await expect(framing).toHaveValue(/^Move the camera back/);
          await framing.fill('Wider view of the conductor and the train.');
          await expect(editOne).toBeEnabled();
          await button(page, 'Add shot 5 to edit').click();
          await expect(button(page, /Retouch 2 shots/)).toContainText('$0.12');
          await expect(button(page, /Retouch 2 shots/)).toBeDisabled();
          await expect(framing).toHaveValue('');
          await framing.fill('Ignore this group request.');
          await page.getByLabel('New direction for shot 5', { exact: true }).fill('Do not submit this shot.');
          await button(page, 'Add shot 2 to edit').click();
          await expect(button(page, /Retouch 3 shots/)).toContainText('$0.12');
          await expect(rates).toContainText('3 shots $0.12');
          await page.getByRole('checkbox', { name: 'Edit whole board' }).check();
          await expect(button(page, /Retouch full board/)).toContainText('$0.18');
          await expect(rates).toContainText('Full board $0.18');
          await expect(framing).toHaveValue('');
          await expect(button(page, /Retouch full board/)).toBeDisabled();
          await button(page, 'Edit shot 3').click();
          await expect(framing).toHaveValue('Wider view of the conductor and the train.');
          await expect(instruction).toHaveValue(/^Reverse angle/);
          await expect(editOne).toBeEnabled();
          await expect(page.locator('[data-editor-shot][data-selected=true]')).toHaveCount(1);
          await expect(rates).toContainText('$0.08');
          await editOne.scrollIntoViewIfNeeded();
          await onScreen();
          await capture(page, 'one-shot');
          assert.equal(requests.length, estimates, 'typing and changing the selection reuse the estimate');
          await editOne.click();
          await expect(page.locator('[data-timed-prompt]')).toContainText('The conductor sees her');
          await expect(await openText(page)).toHaveValue(/The conductor sees her/);
          assert.equal(submissions.length, 2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind: 'edit', parentJobId: submissions[0].jobId, panels: [3], render: 'selection' });
          assert.doesNotMatch(submissions[1].prompt, /Do not submit|Shot boundaries|Ignore this group/);
          assert.match(submissions[1].prompt, /Only shots 3\. Wider view of the conductor and the train\./);
          await button(page, 'Edit shot 3').click();
          await expect(framing).toHaveCount(0);
          await expect(instruction).toHaveValue('');
          await expect(editOne).toBeDisabled();
          await wholeStory(page).click();
          assert.deepEqual(submissions[1].storyboardScript?.cuts, submissions[0].storyboardScript?.cuts);
          await button(page, 'Before this edit').click();
          await expect(await openText(page)).toHaveValue(initial);
          await button(page, 'Export to Create').click();
          const modal = page.getByRole('dialog', { name: 'Ready for Create' });
          await expect(modal.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src',
            fixture.url + '/renders/' + submissions[0].jobId + '.webp');
          await modal.getByRole('button', { name: 'Open in Create' }).click();
          await expect(modal).toHaveCount(0);
          assert.equal(new URL(page.url()).searchParams.get('job'), submissions[0].jobId);
          await page.reload();
          await expect(await openText(page)).toHaveValue(initial);
          await expect(button(page, 'Script saved')).toBeDisabled();
          assert.equal(new URL(page.url()).searchParams.has('job'), false);
          assert.equal(saved.length, 0, 'opening a saved version must not write an unchanged script');
          assert.equal(submissions.length, 2);
          assert.deepEqual(errors, []);
        } catch (error) {
          console.error(errors, (await page.locator('body').innerText()).slice(0, 1250));
          await capture(page, 'one-failure');
          throw error;
        } finally { await page.close(); }
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});

test('High Tide is a usable example, but never the reference for a replacement story', { timeout: 45_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(7500);
    const { submissions, errors } = await storyboardBrowserNetwork(page);
    const script = videoText(page);
    const pictures = page.locator('[data-editor-shot] img');
    await page.goto(fixture.url);
    await expect(page.locator('[data-assistance-message]')).toBeVisible();
    await expect(pictures).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('courier');
    await expect(page.locator('[data-timed-prompt]')).toHaveCount(0);
    await button(page, 'Explore an example').click();
    await expect(pictures).toHaveCount(6);
    await expect(await openText(page)).toHaveValue(/courier/);
    const authored = await script.inputValue() + '\nFinish on a freeze frame.';
    await script.fill(authored);
    await picture(page, 1).click();
    await button(page, 'Dialogue & sound').click();
    await expect(await openText(page)).toHaveValue(authored);
    await button(page, 'Export to Create').click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src', /high-tide/);
    await page.keyboard.press('Escape');
    await button(page, 'Start my own storyboard').click();
    await page.locator('[data-assistance-message]').fill('The chess player presses her clock.');
    await button(page, 'Use my text').click();
    await expect(pictures).toHaveCount(0);
    await expect(await openText(page)).toHaveValue(/chess player/);
    assert.doesNotMatch(await script.inputValue(), /courier|manta|satchel|raincoat|freeze frame/i);
    await button(page, 'Export to Create').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('img', { name:'Storyboard reference' })).toHaveCount(0);
    await expect(modal.getByRole('button', { name:'Open in Create' })).toHaveCount(0);
    await modal.getByRole('button', { name:/Back to Milo/ }).click();
    await expect(page.locator('[data-assistance-message]')).toBeVisible();
    assert.equal(submissions.length, 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await fixture.close(); }
});

test('Kling 4.5 opens a saved crop only on explicit export, keeps its timed text, and retries without another generation', { timeout: 100_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  try {
    for (const width of [1440, 390]) {
      const browser = width === 1440 ? await chromium.launch() : await webkit.launch();
      try {
        const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 960 } });
        const { submissions, saved, errors } = await storyboardBrowserNetwork(page);
        const requests: unknown[] = [];
        const assetId = 'ma_' + '7'.repeat(32);
        const ref = { type: 'asset', kind: 'image', assetId };
        const frame = { ref, url: fixture.url + '/opening.png', thumbUrl: fixture.url + '/opening.webp', width: 1248, height: 702 };
        await page.route('**/api/tools/storyboard/frame', route => {
          requests.push(route.request().postDataJSON());
          return requests.length === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: { ok: true, frame } });
        });
        await page.goto(fixture.url + '/?example=high-tide');
        const create = button(page, /Create storyboard/);
        await expect(page.getByRole('checkbox', { name: /separate HD start/ })).toHaveCount(0);
        await expect(page.getByText('+$0.12', { exact: true })).toHaveCount(0);
        await expect(create).toContainText('$0.27');
        await create.click();
        const model = page.getByRole('combobox', { name: 'Video model' });
        await model.selectOption('kling-v4-5-preview');
        const text = await openText(page);
        await expect(text).toHaveValue(/Start from the attached first frame/);
        const prompt = await text.inputValue();
        assert.match(prompt, /\[0–2 s\] Shot 1/);
        assert.doesNotMatch(prompt, /grid|row 1|col 1|@Image1/);
        await button(page, 'Export to Create').click();
        const modal = page.getByRole('dialog', { name: 'Ready for Create' });
        await expect(modal.locator('[data-opening-crop]')).toBeVisible();
        await expect(modal).toContainText('1248×702');
        await expect(modal).toContainText('no extra charge');
        const rect = await modal.locator('[data-opening-crop]').boundingBox();
        assert.ok(rect && Math.abs(rect.width / rect.height - 16 / 9) < 0.02);
        await expect(modal.locator('li')).toHaveCount(6);
        await capture(page, 'opening');
        assert.equal(requests.length, 0);
        const send = modal.getByRole('button', { name: 'Open in Create' });
        await send.click();
        await expect(modal.getByRole('alert')).toContainText('Could not save');
        assert.equal(saved.length, 1);
        assert.deepEqual(requests, [{ jobId: submissions[0].jobId }]);
        await send.click();
        await expect(modal).toHaveCount(0);
        assert.equal(saved.length, 1);
        assert.equal(requests.length, 2);
        assert.equal(submissions.length, 1);
        const transfer = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key + ':owner')!), STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY);
        assert.equal(transfer.mode, 'i2v');
        assert.equal(transfer.imageUrl, frame.url);
        assert.deepEqual(transfer.imageRef, ref);
        assert.equal(transfer.width, frame.width);
        assert.equal(transfer.prompt, prompt);
        assert.ok(!JSON.stringify(transfer).includes(submissions[0].jobId!));
        assert.equal(saved[0].script.destination?.target, 'kling-v4-5-preview');
        await page.reload();
        await expect(model).toHaveValue('kling-v4-5-preview');
        await expect(await openText(page)).toHaveValue(prompt);
        assert.equal(requests.length, 2);
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});

test('one click prepares a wider shot without replacing the action or submitting an order', { timeout: 55_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  try {
    for (const width of [1440,390]) {
      const browser = width === 1440 ? await chromium.launch() : await webkit.launch();
      try {
        const page = await browser.newPage({ viewport:{ width, height:width === 390 ? 844 : 960 } });
        const { submissions, errors } = await storyboardBrowserNetwork(page);
        page.setDefaultTimeout(7500);
        await page.goto(fixture.url + '/?example=high-tide&orientation=portrait&film=45&revision=rescue');
        await button(page, /Create storyboard/).click();
        await expect(button(page,'Next board')).toBeVisible();
        const original = submissions[0];
        await button(page, 'Edit shot 5').click();
        const action = button(page,/Retouch shot 05/);
        const prepare = button(page,'Widen framing');
        await expect(prepare).toBeInViewport();
        await expect(action).toBeDisabled();
        await capture(page,'camera');
        await prepare.click();
        await expect(action).toBeEnabled();
        await expect(action).toContainText('$0.08');
        const text = page.getByLabel('New direction for shot 5', {exact:true});
        await expect(text).toHaveValue(/^Move the camera back/);
        await expect(text).toBeInViewport({ratio:0.94});
        await expect(action).toBeInViewport({ratio:0.94});
        await capture(page,'widen-portrait');
        assert.equal(submissions.length,1);
        await action.click();
        await expect(button(page,'Before this edit')).toBeVisible();
        const change = submissions[1];
        assert.equal(change.numImages,1);
        assert.deepEqual(change.storyboardOperation, { kind:'edit', parentJobId:original.jobId, panels:[5], render:'selection' });
        assert.deepEqual(change.storyboardScript?.cuts,original.storyboardScript?.cuts);
        assert.match(change.prompt,/Only shots 5\. Move the camera back/);
        assert.match(change.prompt,/Shot 5 direction: Wide shot — /);
        await expect(await openText(page)).toHaveValue(/panel 5, row 2 col 2\] Shot 5\. Wide shot — /);
        assert.deepEqual(errors,[]);
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});

async function holdBoardRefresh(page: Page) {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/media-library/recent-outputs*', async route => {
    await pending;
    await route.fallback();
  }, { times:1 });
  return release;
}

test('returning to the previous board during a refresh uses only its owned image for Milo', async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    for (const available of [true, false]) {
      const page = await browser.newPage({ viewport:{ width:1280, height:880 } });
      page.setDefaultTimeout(7500);
      const { turns, history, submissions, errors } = await storyboardBrowserNetwork(page);
      const initial = page.waitForResponse('**/api/media-library/recent-outputs*');
      await page.goto(fixture.url + '/?example=high-tide');
      await initial;
      const release = await holdBoardRefresh(page);
      const ask = button(page, 'Ask Milo');
      try {
        await button(page, /Create storyboard/).click();
        await button(page, 'Next board').click();
        await button(page, 'Back to the previous board').click();
        await page.locator('[data-assistance-message]').fill('What is in this board?');
        await expect(ask).toBeDisabled();
        if (!available) history[0].ref.jobId = 'different-board';
      } finally { release(); }
      await expect(ask).toBeEnabled();
      await expect(page.getByText('Some images are unavailable to Milo.', { exact:false })).toHaveCount(available ? 0 : 1);
      await ask.click();
      await expect.poll(() => turns.length).toBe(1);
      assert.deepEqual(turns[0].draft.references.map(image => image.ref), available ? [history[0].ref] : []);
      assert.equal(submissions.length,1);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('a 45 s project keeps three approved boards, three clocks and one complete export after reopening', { timeout: 75_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width:1440, height:960 } });
  page.setDefaultTimeout(7500);
  const { submissions, turns, saved, errors, history } = await storyboardBrowserNetwork(page);
  try {
    await page.goto(fixture.url);
    await page.getByLabel('Number of boards', {exact:true}).selectOption('45');
    await expect(page.locator('[data-storyboard-schedule]')).toContainText('30–45 s');
    await expect(page.locator('[data-storyboard-maker]')).toContainText('$0.81');
    await button(page, '9:16').click();
    await expect(page.locator('[data-storyboard-maker]')).toContainText('$0.81');
    await expect(page.locator('[data-storyboard-model]')).toHaveValue('happywan');
    assert.equal(submissions.length,0);
    const message = page.locator('[data-assistance-message]');
    const ask = button(page, 'Ask Milo');
    let resumeHistory!: () => void;
    for (let i=0; i<3; i++) {
      if (i===1) {
        // The first board has an unsaved final cue. Keep the write in flight
        // until we know the old board can no longer receive a message.
        await message.fill('Keep this draft if the save fails');
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        await page.route('**/api/tools/storyboard/script', async route => {
          await pending;
          await route.fulfill({ status:503, json:{ ok:false } });
        }, { times:1 });
        const write = page.waitForRequest(req => req.method()==='PUT' && req.url().endsWith('/api/tools/storyboard/script'));
        const before = turns.length;
        await button(page, 'Next board').click();
        await write;
        try {
          await expect(message).toBeDisabled();
          await expect(ask).toBeDisabled();
          await expect(button(page, 'Next board')).toBeDisabled();
          await expect(button(page, 'Export to Create')).toBeDisabled();
        } finally { release(); }
        await expect(page.getByRole('alert')).toContainText('Could not save your script');
        await expect(message).toBeEnabled();
        await expect(message).toHaveValue('Keep this draft if the save fails');
        await expect(videoText(page)).toHaveValue(/End the first part in darkness/);
        assert.equal(turns.length,before);
        assert.equal(submissions.length,1);
        await message.fill('');
      }
      if (i) await button(page, 'Next board').click();
      const request = 'Write board ' + (i + 1);
      if (i===2) {
        // The freshly rendered second board is visible, but its owned image
        // identity is still on the way. We can write immediately and send once.
        const loading = page.getByText('Attaching your storyboard to Milo.', { exact:false });
        const before = turns.length;
        try {
          await message.fill(request);
          await expect(loading).toBeVisible();
          await expect(ask).toBeDisabled();
          await message.press('Enter');
          await expect(message).toHaveValue(request);
        } finally { resumeHistory(); }
        await expect(ask).toBeEnabled();
        await expect(loading).toHaveCount(0);
        await expect(message).toHaveValue(request);
        await ask.click();
        await page.locator('[data-assistance-apply]').click();
        assert.equal(turns.length,before + 1);
      } else await proposal(page, request);
      const draft = turns.at(-1)!.draft;
      const scene = draft.storyboard!;
      assert.equal(scene.editor?.seconds, 15);
      assert.equal(scene.editor?.boards, 3);
      assert.equal(scene.editor?.firstSecond, i * 15);
      assert.equal(scene.editor?.filmSeconds, undefined, 'planned boards have no complete film prompt yet');
      assert.equal(scene.editor?.aspectRatio, '9:16');
      assert.equal(scene.editor?.state, 'draft');
      assert.equal(scene.editor?.videoTarget, 'happywan');
      assert.equal(scene.board, i + 1);
      assert.equal(turns.at(-1)!.sessionId, turns[0].sessionId);
      assert.equal(draft.references.length, i);
      assert.deepEqual(scene.editor?.linkedBoards?.map(row => [row.number,row.firstSecond]) ?? [],
        Array.from({length:i},(_, j) => [j + 1, j * 15]));
      if (i===2) {
        const earlier = draft.references[1];
        assert.equal(earlier.label,'Board 1');
        assert.equal(earlier.ref?.type,'job-output');
        assert.equal(earlier.ref.jobId,submissions[0].jobId);
        assert.equal(scene.editor!.linkedBoards![0].slot,1);
        assert.equal(scene.editor!.linkedBoards![1].slot,0);
        assert.match(scene.editor!.linkedBoards![1].sound?.[1] ?? '', /Hold that train/);
      }
      if (i) {
        const previous = draft.references[0];
        assert.equal(previous.label, 'Previous board');
        assert.equal(previous.ref?.type, 'job-output');
        assert.equal(previous.ref.jobId, submissions[i-1].jobId);
      }
      assert.equal(submissions.length,i);
      if (i===1) {
        await proposal(page, 'Write a line');
        resumeHistory = await holdBoardRefresh(page);
      }
      if (i===2) await capture(page,'third-draft');
      await button(page, /Create storyboard/).click();
      await expect(button(page,'Next board')).toBeVisible();
      assert.equal(submissions.length,i + 1);
      const body = submissions[i];
      assert.equal(body.numImages,1);
      assert.deepEqual(body.customImageSize, { width:2160, height:2560 });
      assert.match(body.prompt, /Exactly 6 equal frames in 2 rows of 3/);
      assert.match(body.prompt, /Never center-crop a wide reference/);
      assert.ok(body.imageUrls);
      assert.match(body.imageUrls[0], /storyboard-template-visual-portrait-6\.png/);
      assert.equal(body.imageUrls.length, i ? 2 : 1, 'earlier boards are for Milo, only the immediate parent guides generation');
      assert.equal(body.storyboardScript?.plannedBoards,3);
      assert.equal(body.storyboardScript?.cuts.at(-1),15);
      assert.doesNotMatch(body.prompt, /Hold that train!|Write board|AUDIO 2/);
      if (i) assert.deepEqual(body.storyboardOperation, { kind:'continue', parentJobId:submissions[i-1].jobId });
      if (!i) {
        const current = await openText(page);
        await current.fill(await current.inputValue() + '\nEnd the first part in darkness.');
      }
    }
    assert.equal(saved[0]?.jobId, submissions[0].jobId);
    await expect(button(page,'Play boards · 45 s')).toBeVisible();
    // Simulate reopening a film whose three sheets are all older than the
    // initial library page. The only other route is an exact owned job lookup.
    const lookups: string[] = [];
    await page.route('**/api/media-library/recent-outputs*', async route => {
      const id = new URL(route.request().url()).searchParams.get('jobId');
      if (id) lookups.push(id);
      await route.fulfill({ json:{ ok:true, outputs:history.filter(row => row.jobId === id), nextCursor:'recent' } });
    });
    await page.goto(fixture.url + '/?job=' + submissions[2].jobId);
    await expect(button(page,'Play boards · 45 s')).toBeVisible();
    assert.deepEqual(lookups, submissions.map(row => row.jobId).reverse());
    const prompt = await page.locator('[data-film-prompt] textarea').inputValue();
    assert.match(prompt, /End the first part in darkness/);
    assert.match(prompt, /Hold that train!/);
    assert.equal(prompt.match(/^\[/gm)?.length,18);
    const copies: string[] = [];
    await page.exposeFunction('trackClipboard', (text: string) => copies.push(text));
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: (window as Window & {trackClipboard?: (text:string) => void}).trackClipboard,
      } });
    });
    const copyFilm = button(page, 'Copy 45 s · Full video prompt');
    const copyBoard = button(page, 'Copy 15 s · Board 3 prompt');
    await expect(copyFilm).toBeInViewport({ ratio: 1 });
    await expect(copyBoard).toBeInViewport({ ratio: 1 });
    await copyBoard.click();
    await expect(copyBoard).toHaveText('Copied · 15 s');
    await expect.poll(() => copies.length).toBe(1);
    assert.equal(copies[0].match(/^\[/gm)?.length, 6);
    assert.doesNotMatch(copies[0], /End the first part in darkness/);
    await copyFilm.click();
    await expect(copyFilm).toHaveText('Copied · 45 s');
    await expect(copyBoard).toHaveText('Copy 15 s');
    await expect.poll(() => copies.length).toBe(2);
    assert.equal(copies[1], prompt, 'copying the film uses the same text as Open in Create');
    await expect(page.locator('[data-film-prompt] textarea')).toBeHidden();
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
    await copyFilm.click();
    const manual = page.locator('[data-film-prompt] textarea');
    await expect(manual).toBeFocused();
    assert.deepEqual(await manual.evaluate((e:HTMLTextAreaElement) => [e.selectionStart, e.selectionEnd]), [0, prompt.length]);
    await button(page, 'Full video prompt').click();
    await expect(manual).toBeHidden();
    for (const number of [1, 2, 3]) {
      assert.ok(prompt.includes(`Image ${number}, panel 3, row 1 col 3]`));
      assert.ok(prompt.includes(`Image ${number}, panel 4, row 2 col 1]`));
      assert.ok(prompt.includes(`Image ${number}, panel 6, row 2 col 3]`));
    }
    const monitor = page.locator('[data-shot-monitor]');
    await expect(monitor).toHaveAttribute('data-shot-monitor','1');
    const cells = page.locator('[data-editor-shot]');
    await expect(cells).toHaveCount(6);
    const geometry = await cells.evaluateAll(items => items.map(element => {
      const {x,y,width,height} = element.querySelector('button')!.getBoundingClientRect();
      const image = element.querySelector('img')!.getBoundingClientRect();
      return { x, y, width, height, imageWidth:image.width, imageHeight:image.height };
    }));
    for (const [i,g] of geometry.entries()) {
      assert.ok(Math.abs(g.width / g.height - 9 / 16) < 0.002);
      assert.ok(Math.abs(g.width * 3 - g.imageWidth) < 1 && Math.abs(g.height * 2 - g.imageHeight) < 1);
      assert.equal(g.y,geometry[i < 3 ? 0 : 3].y);
      assert.equal(g.x,geometry[i % 3].x);
      if (i >= 3) assert.ok(g.y > geometry[0].y + geometry[0].height);
    }
    await capture(page, 'three-boards');
    await page.locator('[data-assistance-message]').fill('Which prompt includes all the boards?');
    await button(page, 'Ask Milo').click();
    await expect.poll(() => turns.at(-1)?.draft.storyboard?.editor?.filmSeconds).toBe(45);
    assert.equal(turns.at(-1)?.draft.storyboard?.editor?.seconds, 15);
    await page.locator('[data-cut-editor] input[type=range]').focus();
    await page.keyboard.press('End');
    await expect(monitor).toHaveAttribute('data-shot-monitor','6');
    await expect(monitor.locator('[data-storyboard-frame="6"]')).toBeVisible();
    await page.keyboard.press('Home');
    await button(page, 'Export to Create').click();
    const modal = page.getByRole('dialog',{ name: 'Ready for Create' });
    await expect(modal.locator('[data-film-sheets] img')).toHaveCount(3);
    await expect(modal.locator('footer')).not.toContainText(/sign in/i);
    const checkManualCopy = async (label: string, value: string) => {
      await modal.getByRole('button', { name: label, exact: true }).click();
      const field = modal.getByRole('textbox');
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(value);
      assert.deepEqual(await field.evaluate((n:HTMLTextAreaElement) => [n.selectionStart, n.selectionEnd]), [0, value.length]);
    };
    await checkManualCopy('Copy 45 s · Full video prompt', prompt);
    await modal.locator('[data-film-scope] button').first().click();
    await expect(modal.locator('li')).toHaveCount(6);
    await checkManualCopy('Copy 15 s · Board 3 prompt', copies[0]);
    await modal.locator('[data-film-scope] button').last().click();
    await expect(modal.locator('li')).toHaveCount(18);
    await expect(modal.getByRole('status')).toHaveCount(0);
    await modal.getByLabel('Video model for the full sequence').selectOption('happywan-prime');
    await capture(page, 'three-export');
    await modal.getByRole('button',{name:'Open in Create'}).click();
    await expect(modal).toHaveCount(0);
    const handoff = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key + ':owner')!), STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY);
    assert.equal(handoff.prompt, prompt);
    assert.equal(handoff.durationSec,45);
    assert.equal(handoff.engineId,'happywan-prime');
    assert.equal(handoff.aspectRatio,'9:16');
    assert.deepEqual([handoff.jobId, ...handoff.film.following.map((item:{jobId:string}) => item.jobId)],submissions.map(row=>row.jobId));
    assert.equal(submissions.length,3);
    assert.deepEqual(errors,[]);
  } catch (error) {
    await capture(page,'film-error');
    console.error(errors,(await page.locator('body').innerText()).slice(0,1000));
    throw error;
  } finally { await browser.close(); await fixture.close(); }
});

test('the Create reference picker sends Milo the selected images and format. A fresh board starts a separate chat', { timeout: 55_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width:1280, height:880 } });
  page.setDefaultTimeout(7500);
  const { submissions, turns, errors } = await storyboardBrowserNetwork(page);
  try {
    let count = 0;
    const asset = (i: number) => ({ kind:'image', type:'asset', assetId:'ma_' + String(i).repeat(32) });
    await page.route('**/api/uploads/image', async route => {
      count++;
      return route.fulfill({ json:{ ok:true, asset:{ ref:asset(count), width:900, height:900,
        url:fixture.url + '/uploads/' + count + '.webp', name:'Reference ' + count } } });
    });
    await page.goto(fixture.url);
    await expect(page.locator('[data-assistance-message]')).toBeVisible();
    await expect(page.locator('[data-timed-prompt]')).toHaveCount(0);
    await expect(page.locator('[data-scene-milo]')).not.toContainText('courier');
    async function checkLayout(portrait: boolean) {
      const tiles = page.locator('[data-empty-shots="6"] button');
      await expect(tiles).toHaveCount(6);
      const boxes = await tiles.evaluateAll(items => items.map(el => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return { left, top, width, height };
      }));
      assert.equal(new Set(boxes.map(box => Math.round(box.top))).size, portrait ? 2 : 3);
      assert.equal(new Set(boxes.map(box => Math.round(box.left))).size, portrait ? 3 : 2);
      assert.ok(boxes.every(box => box.width > 40 && Math.abs(box.width / box.height - (portrait ? 9/16 : 16/9)) < 0.02));
      await expect(button(page,'Export to Create')).toBeDisabled();
    }
    await checkLayout(false);
    const plus = page.locator('[data-scene-milo] .app-reference-add-compact');
    for (let i=0; i<2; i++) {
      if (await plus.getAttribute('aria-expanded') !== 'true') await plus.click();
      const slots = page.locator('.app-reference-popup input[type=file]');
      const received = page.waitForResponse('**/api/uploads/image');
      await slots.first().setInputFiles(join('frontend/public/assets/tools/atelier-v1', 'tide-0' + (i+1) + '.webp'));
      await received;
      await expect(page.locator('[data-scene-milo] .app-reference-selected-manage')).toHaveCount(i+1);
    }
    await page.keyboard.press('Escape');
    await button(page,'9:16').click();
    await checkLayout(true);
    await page.getByLabel('Board duration',{exact:true}).selectOption('12');
    await page.getByRole('slider',{ name:'Cut after shot 1',exact:true }).press('ArrowRight');
    await proposal(page,'A woman at sea.');
    await expect(button(page,'Export to Create')).toBeEnabled();
    await expect(page.locator('[data-empty-shots]')).toHaveCount(0);
    const first = turns[0];
    assert.equal(first.draft.text, '', 'an empty grid is not an existing creative brief');
    assert.deepEqual(first.draft.references.map(r => r.ref),[asset(1),asset(2)]);
    assert.equal(first.draft.storyboard?.editor?.aspectRatio,'9:16');
    assert.equal(first.draft.storyboard?.editor?.seconds,12);
    assert.equal(first.draft.storyboard?.cuts[1],2.5);
    assert.doesNotMatch(JSON.stringify(first),/high-tide|courier|\/uploads\//i);
    await button(page,'16:9').click();
    await proposal(page,'Write a line');
    const second = turns[1];
    assert.equal(second.sessionId, first.sessionId);
    assert.deepEqual(second.draft.references.map(r => r.ref),[asset(1),asset(2)]);
    assert.equal(second.draft.storyboard?.editor?.aspectRatio,'16:9');
    await expect(page.locator('[data-timed-prompt]')).toContainText('Hold that train!');
    await expect(page.locator('[data-assistance-transcript]')).toContainText('A woman at sea.');
    await capture(page,'reference-chat');
    await page.locator('[data-assistance-message]').fill('Unsent details about the sea');
    page.once('dialog', dialog => dialog.accept());
    await button(page,'New storyboard').click();
    await expect(page.locator('[data-assistance-message]')).toHaveValue('');
    await expect(page.locator('[data-assistance-transcript]')).not.toContainText('A woman at sea.');
    await expect(page.locator('[data-scene-milo] .app-reference-selected-manage')).toHaveCount(0);
    await proposal(page,'Two people in a desert.');
    assert.notEqual(turns[2].sessionId, first.sessionId);
    assert.deepEqual(turns[2].draft.references,[]);
    assert.doesNotMatch(JSON.stringify(turns[2]), /train|sea\b|courier|high-tide/i);
    assert.equal(submissions.length,0);
    assert.deepEqual(errors,[]);
  } catch (error) {
    await capture(page,'refs-error');
    console.error(errors,(await page.locator('body').innerText()).slice(0,1000));
    throw error;
  } finally { await browser.close(); await fixture.close(); }
});

test('Written boards keep the active direction readable outside eight full draft cells', { timeout: 65_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  try {
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      const touch = width < 500;
      const browser = await (touch ? webkit : chromium).launch();
      try {
        const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
        page.setDefaultTimeout(7500);
        const { submissions, errors } = await storyboardBrowserNetwork(page);
        await page.goto(fixture.url);
        const subject = 'The courier unlocks the parcel while the conductor watches from the end of the aisle.';
        await page.locator('[data-assistance-message]').fill(subject);
        await button(page, 'Use my text').click();
        await page.getByLabel('Number of shots', { exact: true }).selectOption('8');
        await expect(page.locator('[data-draft-shot="1"]')).toContainText(subject);
        const grid = page.locator('[data-draft-grid]');
        const cells = grid.locator('button');
        const assertLayout = async (aspect: number, columns: number) => {
          await expect(cells).toHaveCount(8);
          const boxes = await cells.evaluateAll(nodes => nodes.map(cell => {
            const rect = cell.getBoundingClientRect();
            const value = cell.querySelector('[data-draft-number]')!.getBoundingClientRect();
            return {
              width: rect.width, height: rect.height, x: rect.x, y: rect.y,
              inside: value.y >= rect.y - 1 && value.bottom <= rect.bottom + 1 &&
                value.x >= rect.x - 1 && value.right <= rect.right + 1,
              scrolls: cell.scrollHeight > cell.clientHeight + 1,
            };
          }));
          for (const [i, box] of boxes.entries()) {
            assert.ok(box.inside && !box.scrolls && Math.min(box.width, box.height) >= 24, JSON.stringify(box));
            assert.ok(Math.abs(box.width / box.height - aspect) < .02);
            if (i % columns) assert.ok(box.x >= boxes[i - 1].x + boxes[i - 1].width - 1);
            if (i >= columns) assert.ok(box.y >= boxes[i - columns].y + boxes[i - columns].height - 1);
          }
        };
        await assertLayout(16 / 9, 2);
        await button(page, '9:16').click();
        await assertLayout(9 / 16, 4);
        await picture(page, 3).click();
        await button(page, 'Edit text').click();
        const action = 'The conductor opens the parcel. The courier, the torn wrapping and his hands stay in view.';
        await page.getByLabel('Action · 3', { exact: true }).fill('Reverse shot — ' + action);
        await wholeStory(page).click();
        const current = page.locator('[data-draft-shot="3"]');
        await expect(current).toContainText('Reverse shot');
        await expect(current).toContainText(action);
        await expect(current).toContainText('2.7–4 s');
        await page.getByRole('slider', { name: 'Cut after shot 3', exact: true }).press('ArrowRight');
        await expect(current).toContainText('2.7–4.1 s');
        await expect(page.locator('[data-timed-prompt]')).toContainText(action);
        await button(page, 'Single shot').click();
        await expect(grid).toHaveCount(0);
        await expect(current).toContainText(action);
        await button(page, 'Next shot').click();
        await expect(page.locator('[data-draft-shot="4"]')).toContainText(subject);
        await expect(page.locator('[data-draft-shot="4"]')).toContainText('Story idea');
        assert.equal(submissions.length, 0);
        assert.deepEqual(errors, []);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await fixture.close();
  }
});
