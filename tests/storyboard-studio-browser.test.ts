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
          await page.getByRole('textbox', { name:'Edit', exact:true }).fill('2. Open the door. 5. Show the wheels.');
          await capture(page, 'edit');
          await button(page, /Apply edit/).click();
          await expect.poll(() => submissions.length).toBe(2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind:'edit', parentJobId:submissions[0].jobId, panels:[2,5] });
          const original = (i: number) => fixture.url + '/renders/' + submissions[i].jobId + '.webp';
          assert.deepEqual(submissions[1].imageUrls, [original(0)]);
          await page.getByRole('combobox', { name:'Video model' }).selectOption('happywan');
          await button(page, 'Ask Milo').click();
          await proposal(page, 'Refine the video prompt');
          assert.equal(turns.length, 2);
          assert.equal(turns[1].draft.workflow, 'storyboard');
          assert.notEqual(turns[0].sessionId, turns[1].sessionId);
          assert.equal(turns[1].draft.references[0].ref.type, 'job-output');
          assert.equal(turns[1].draft.references[0].ref.jobId, submissions[1].jobId);
          assert.match(turns[1].draft.text, /0–2\.1 s/);
          const editor = page.getByRole('textbox', { name:'Video prompt', exact:true });
          await expect(editor).toHaveValue(/Keep motion fluid\./);
          const edited = await editor.inputValue() + '\nEnd on her face.';
          await editor.fill(edited);
          await capture(page, 'video');
          await button(page, 'Send to video').click();
          const transfer = await page.evaluate(key => JSON.parse(sessionStorage.getItem(key + ':owner')!), STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY);
          assert.equal(transfer.prompt, edited);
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
          await family.getByRole('button', { name: 'Board 1' }).click();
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
