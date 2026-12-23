import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { chromium, webkit, expect, type Page } from '@playwright/test';
import { STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY } from '../frontend/lib/storyboard-generator-handoff';
import { startStoryboardBrowser, storyboardBrowserNetwork } from './helpers/storyboard-browser-fixture';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
async function capture(page: Page, stage: string) {
  if (process.env.STORYBOARD_QA) await page.screenshot({path: join(process.env.STORYBOARD_QA, `studio-simulated-${page.viewportSize()?.width}-${stage}.jpg`), fullPage: true, quality: 87 });
}

async function proposal(page: Page, action: string) {
  await button(page, action).click();
  await button(page, 'Send message to Milo').click();
  await page.locator('[data-assistance-apply]').click();
}

test('Storyboard Studio keeps shot timing, selected edits and prompt text together through Milo, video and continuation', { timeout: 100_000 }, async () => {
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
          await button(page, 'Plan shots with Milo').click();
          await proposal(page, 'Write the shots');
          await page.getByLabel('Use shot 2', { exact: true }).uncheck();
          await capture(page, 'suggestions');
          await button(page, 'Apply shots').click();
          const map = page.locator('details').filter({ hasText: 'Shots and timing' });
          if (!await map.locator('input[type=range]').isVisible()) await map.locator('summary').click();
          await map.locator('input[type=range]').press('ArrowRight');
          await page.getByText('Preview the video prompt', { exact:true }).click();
          const sample = page.locator('[data-storyboard-prompt-sample]');
          await expect(sample).toContainText('0–2.1 s');
          const preview = await sample.innerText();
          await capture(page, 'timing');
          await button(page, /Create storyboard/).click();
          await expect(page.getByRole('textbox', { name:'Video prompt', exact:true })).toHaveValue(preview);
          await button(page, 'Edit shots').click();
          assert.match(submissions[0].prompt, /Shot boundaries in seconds: 0 \| 2\.1 \|/);
          assert.match(submissions[0].prompt, /She turns\./);
          assert.doesNotMatch(submissions[0].prompt, /She runs\./);
          const choices = page.getByRole('group', {name:'Choose shots'});
          await choices.getByRole('button', { name:/^Shot 2 ·/ }).click();
          await choices.getByRole('button', { name:/^Shot 5 ·/ }).click();
          await button(page, 'Revise selected shots with Milo').click();
          await proposal(page, 'Suggest new actions');
          assert.deepEqual(turns[1].draft.storyboard?.editShots, [2, 5]);
          assert.equal(turns[1].draft.references[0].label, 'Current board');
          const boardSource = turns[1].draft.references[0]?.ref;
          assert.ok(boardSource?.type === 'job-output');
          assert.equal(boardSource.jobId, submissions[0].jobId);
          await expect(page.getByLabel('Use shot 1', { exact: true })).toHaveCount(0);
          await page.getByLabel('Use shot 5', { exact: true }).uncheck();
          await expect(button(page, /Apply edit/)).toBeDisabled();
          await capture(page, 'milo-edit');
          await button(page, 'Use checked directions').click();
          await expect(page.getByLabel('New direction for shot 2', { exact: true })).toHaveValue('She opens the door.');
          await expect(page.getByLabel('New direction for shot 5', { exact: true })).toHaveValue('');
          assert.equal(submissions.length, 1);
          await expect(button(page, /Apply edit/)).toBeDisabled();
          await page.getByLabel('New direction for shot 5', { exact: true }).fill('Show the wheels.');
          await choices.getByRole('button', { name:/^Shot 1 ·/ }).click();
          await page.getByLabel('New direction for shot 1', { exact: true }).fill('Cut to the moon.');
          await choices.getByRole('button', { name:/^Shot 1 ·/ }).click();
          await expect(button(page, /Apply edit/)).toBeEnabled();
          await capture(page, 'edit');
          await button(page, /Apply edit/).click();
          await expect.poll(() => submissions.length).toBe(2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind:'edit', parentJobId:submissions[0].jobId, panels:[2,5] });
          const original = (i: number) => fixture.url + '/renders/' + submissions[i].jobId + '.webp';
          assert.deepEqual(submissions[1].imageUrls, [original(0)]);
          assert.doesNotMatch(submissions[1].prompt, /Cut to the moon|Remove the train|Replace the setting|Show the sky|Change the time of day|She drops her bag/);
          assert.match(submissions[1].prompt, /Shot 2 direction: She opens the door/);
          assert.match(submissions[1].prompt, /Shot 5 direction: Show the wheels/);
          await page.getByRole('combobox', { name:'Video model' }).selectOption('happywan');
          const model = page.getByRole('combobox', { name:'Video model' });
          const audio = page.getByRole('checkbox', { name:'Generate sound with the video' });
          await model.selectOption('kling-v4');
          await expect(audio).toHaveCount(0);
          await model.selectOption('happywan');
          await audio.check();
          await button(page, 'Ask Milo').click();
          await proposal(page, 'Refine the video prompt');
          assert.equal(turns.length, 3);
          assert.equal(turns[2].draft.workflow, 'storyboard');
          assert.equal(turns[2].draft.settings.audio, true);
          assert.notEqual(turns[0].sessionId, turns[2].sessionId);
          const ref = turns[2].draft.references[0]?.ref;
          assert.ok(ref?.type === 'job-output');
          assert.equal(ref.jobId, submissions[1].jobId);
          assert.match(turns[2].draft.text, /0–2\.1 s/);
          assert.match(turns[2].draft.text, /\[2\.1–3\.5 s · panel 2, row 1 col 2\] Shot 2\. She opens the door/);
          assert.match(turns[2].draft.text, /\[6\.5–8 s · panel 5, row 2 col 2\] Shot 5\. Show the wheels/);
          const editor = page.getByRole('textbox', { name:'Video prompt', exact:true });
          await expect(editor).toHaveValue(/Keep motion fluid\./);
          const edited = await editor.inputValue() + '\nEnd on her face.';
          await editor.fill(edited);
          const cut = page.locator('#storyboard-render input[type=range]');
          await cut.press('ArrowRight');
          await expect(editor).toHaveValue(edited.replace('0–2.1 s', '0–2.2 s').replace('2.1–3.5 s', '2.2–3.5 s'));
          await cut.press('ArrowLeft');
          await expect(editor).toHaveValue(edited);
          await editor.fill('Free form with my own timing.');
          await expect(cut).toBeDisabled();
          await editor.fill(edited);
          await expect(cut).toBeEnabled();
          await capture(page, 'video');
          await button(page, 'Send to video').click();
          const transfer = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key + ':owner')!), STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY);
          assert.equal(transfer.prompt, edited);
          assert.equal(transfer.audioEnabled, true);
          assert.equal(transfer.imageUrl, original(1));
          assert.equal(transfer.referenceFieldId, 'reference_image_urls');
          assert.equal(transfer.engineId, 'happywan');
          assert.match(await page.evaluate(() => (window as any).destination), /engine=happywan/);
          await button(page, 'Continue on a new board').click();
          const subject = page.locator('#storyboard-scene');
          await expect(subject).toHaveValue('');
          await subject.fill('Inside the train, she opens the package.');
          await button(page, /8 shots/).click();
          await capture(page, 'continue');
          await button(page, /Create storyboard/).click();
          await expect.poll(() => submissions.length).toBe(3);
          assert.deepEqual(submissions[2].storyboardOperation, { kind:'continue', parentJobId:submissions[1].jobId });
          assert.equal(submissions[2].imageUrls?.[1], original(1));
          await expect(page.getByText(/Board 2 · 10–25 s/).first()).toBeVisible();
          await expect(editor).toHaveValue(/0–2 s/);
          await expect(editor).not.toHaveValue(/End on her face/);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth + 1),true);
          const family = page.getByRole('navigation', { name: 'Boards in this scene' });
          await family.getByRole('button', {name:'Play boards · 25 s'}).click();
          const scene = page.getByRole('dialog', { name:'Boards in this scene' });
          await expect(scene).toBeVisible();
          await scene.getByRole('button', { name:'Pause', exact:true }).click();
          await scene.getByRole('button', { name:/^Board 1 · Shot 6 ·/ }).click();
          await page.keyboard.press('ArrowRight');
          await expect(scene).toContainText('10–12 s · Board 2 · Shot 1');
          await expect(scene.locator('[data-storyboard-frame="1"] img')).toHaveAttribute('src', original(2));
          const passenger = scene.locator('[data-storyboard-frame="1"] img');
          await expect.poll(() => passenger.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1672);
          const rendered = await passenger.boundingBox();
          assert.ok(rendered && Math.abs(rendered.width / rendered.height - 1672 / 941) < .02);
          await capture(page, 'link');
          await page.keyboard.press('ArrowLeft');
          await expect(scene).toContainText('8–10 s · Board 1 · Shot 6');
          await expect(scene.locator('[data-storyboard-frame="6"] img')).toHaveAttribute('src', original(1));
          await page.keyboard.press('Escape');
          await expect(scene).toHaveCount(0);
          await capture(page, 'sequence');
          await family.getByRole('button', { name: 'Board 1', exact:true }).click();
          await expect(page.getByRole('combobox', { name:'Video model' })).toHaveValue('happywan');
          await expect(editor).toHaveValue(edited);
          await button(page, 'Before this edit').click();
          await expect(editor).toHaveValue(preview);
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
