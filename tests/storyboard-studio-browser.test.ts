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
  await button(page, action).click();
  await button(page, 'Send message to Milo').click();
  await page.locator('[data-assistance-apply]').click();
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
          await button(page, 'Plan shots with Milo').click();
          await proposal(page, 'Write the shots');
          await page.getByLabel('Use shot 2', { exact: true }).uncheck();
          await capture(page, 'suggestions');
          await button(page, 'Apply shots').click();
          const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
          const grip = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
          await grip.press('ArrowRight');
          await tab('Prompt');
          const sample = page.getByRole('textbox', { name: 'Video prompt', exact: true });
          await expect(sample).toHaveValue(/0–2\.1 s/);
          const preview = await sample.inputValue();
          await capture(page, 'timing');
          await tab('Scene');
          await button(page, /Create storyboard/).click();
          await expect(page.getByRole('textbox', { name:'Video prompt', exact:true })).toHaveValue(preview);
          await tab('Shots');
          await button(page, 'Clear').click();
          assert.doesNotMatch(submissions[0].prompt, /Shot boundaries|10s AI video|2\.1 s/);
          assert.equal(submissions[0].storyboardScript?.cuts[1], 2.1);
          assert.match(submissions[0].prompt, /She turns\./);
          assert.doesNotMatch(submissions[0].prompt, /She runs\./);
          const choices = page.getByRole('group', {name:'Choose shots'});
          await choices.getByRole('button', { name:/^Shot 2$/ }).click();
          await choices.getByRole('button', { name:/^Shot 5$/ }).click();
          await button(page, 'Revise selected shots with Milo').click();
          await proposal(page, 'Suggest new actions');
          assert.deepEqual(turns[1].draft.storyboard?.editShots, [2, 5]);
          assert.equal(turns[1].draft.references[0].label, 'Current board');
          const boardSource = turns[1].draft.references[0]?.ref;
          assert.ok(boardSource?.type === 'job-output');
          assert.equal(boardSource.jobId, submissions[0].jobId);
          await expect(page.getByLabel('Use shot 1', { exact: true })).toHaveCount(0);
          await page.getByLabel('Use shot 5', { exact: true }).uncheck();
          await expect(button(page, /Retouch 2 shots/)).toBeDisabled();
          await capture(page, 'milo-edit');
          await button(page, 'Use checked directions').click();
          await expect(page.getByLabel('New direction for shot 2', { exact: true })).toHaveValue('She opens the door.');
          await expect(page.getByLabel('New direction for shot 5', { exact: true })).toHaveValue('');
          assert.equal(submissions.length, 1);
          await expect(button(page, /Retouch 2 shots/)).toBeDisabled();
          await page.getByLabel('New direction for shot 5', { exact: true }).fill('Show the wheels.');
          await choices.getByRole('button', { name:/^Shot 1$/ }).click();
          await page.getByLabel('New direction for shot 1', { exact: true }).fill('Cut to the moon.');
          await choices.getByRole('button', { name:/^Shot 1$/ }).click();
          await expect(button(page, /Retouch 2 shots/)).toBeEnabled();
          await expect(button(page, /Retouch 2 shots/)).toContainText('$0.10');
          await expect(page.getByText('One edit for 2 shots.', { exact: false })).toContainText('$0.20');
          await capture(page, 'edit');
          await button(page, /Retouch 2 shots/).click();
          await expect.poll(() => submissions.length).toBe(2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind:'edit', parentJobId:submissions[0].jobId, panels:[2,5], render:'selection' });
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
          assert.equal(turns[2].draft.settings.resolution, '720p');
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
          await button(page, 'Export').click();
          const review = page.getByRole('dialog', { name: 'Ready for Create' });
          await expect(review).toBeVisible();
          await expect(review.locator('li')).toHaveCount(6);
          await expect(review.locator('li').nth(1)).toContainText('2.1–3.5 s');
          await expect(review.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src', original(1));
          await expect(review.getByRole('combobox', { name: 'Video model' })).toHaveValue('happywan');
          const videoSize = review.getByRole('combobox', { name: 'Resolution' });
          await expect(videoSize).toHaveValue('720p');
          await videoSize.selectOption('1080p');
          await review.getByRole('button', { name: 'Full prompt' }).click();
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
          await tab('Scene');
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
          await tab('Scene');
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
          await expect(page.getByRole('combobox', { name: 'Resolution' })).toHaveValue('1080p');
          await expect(editor).toHaveValue(edited);
          await tab('Scene');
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

async function moveFirstCut(page: Page, touch: boolean) {
  const grip = page.getByRole('slider', { name: 'Cut after shot 1', exact: true });
  await grip.scrollIntoViewIfNeeded();
  const [cut, ruler] = await Promise.all([grip.boundingBox(), page.locator('[data-cut-editor] input[type=range]').boundingBox()]);
  if (!cut || !ruler) throw new Error('Missing cut handle');
  const x = cut.x + cut.width / 2;
  const y = cut.y + cut.height / 2;
  const delta = ruler.width * 0.04;
  if (touch) {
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
  await button(page, 'Undo').click();
  await expect(grip).toHaveAttribute('aria-valuenow', '2');
  await button(page, 'Redo').click();
  await expect(grip).toHaveAttribute('aria-valuenow', '2.4');
}

test('a mouse or touch trim is one edit and only approved shot dialogue goes to the video and the saved script', { timeout: 100_000 }, async () => {
  const fixture = await startStoryboardBrowser();
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 390]) {
      const touch = width < 500;
      const page = await browser.newPage({ viewport: { width, height: touch ? 844 : 960 }, isMobile: touch, hasTouch: touch });
      page.setDefaultTimeout(7500);
      const { submissions, turns, errors, saved } = await storyboardBrowserNetwork(page);
      const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
      const prompt = page.getByRole('textbox', { name: 'Video prompt', exact: true });
      const line = page.getByRole('textbox', { name: 'Dialogue', exact: true });
      const sound = page.getByRole('textbox', { name: 'Sound', exact: true });
      try {
        await page.goto(fixture.url + '/?example=high-tide');
        await button(page, 'Name this scene').click();
        const name = page.getByRole('textbox', { name: 'Name this scene' });
        await name.fill('The Last Departure');
        await name.press('Enter');
        await moveFirstCut(page, touch);
        await tab('Shots');
        await page.getByRole('group', { name: 'Shots', exact: true }).getByRole('button', { name: 'Shot 2' }).click();
        await button(page, 'Dialogue & sound').click();
        await page.getByRole('textbox', { name: 'Speaker' }).fill('June');
        await sound.fill('A distant whistle.');
        await button(page, 'Write with Milo').click();
        await proposal(page, 'Write a line');
        assert.equal(turns.length, 1);
        assert.equal(turns[0].draft.storyboard?.voice?.shot, 2);
        assert.equal(turns[0].draft.storyboard?.voice?.speaker, 'June');
        assert.equal(turns[0].draft.storyboard?.cuts[1], 2.4);
        assert.deepEqual(turns[0].draft.references, []);
        await expect(line).toHaveValue('');
        await button(page, 'Use this line').click();
        await expect(line).toHaveValue('Hold that train!');
        await button(page, 'Extend this shot by 0.1 s').click();
        await expect(page.getByRole('slider', { name: 'Cut after shot 2' })).toHaveAttribute('aria-valuenow', '3.6');
        await button(page, 'Shorten this shot by 0.1 s').click();
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowRight');
        await expect(line).toHaveValue('Hold that train!');
        await expect(page.locator('[data-shot-dialogue="2"]')).toContainText('2.5–3.5 s');
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowLeft');
        await expect(line).toHaveValue('Hold that train!');
        await capture(page, 'dialogue');
        await tab('Prompt');
        await expect(prompt).toHaveValue(/\[2\.4–3\.5 s · panel 2, row 1 col 2\] Shot 2\.[^\n]+June: “Hold that train!” Sound: A distant whistle\./);
        const draft = await prompt.inputValue();
        assert.doesNotMatch(draft, /The Last Departure/);
        assert.equal(draft.match(/Hold that train!/g)?.length, 1);
        await expect(page.getByRole('checkbox', { name: 'Generate sound with the video' })).toBeChecked();
        await tab('Scene');
        await button(page, /Create storyboard/).click();
        await expect(prompt).toHaveValue(draft);
        assert.equal(submissions.length, 1);
        assert.doesNotMatch(submissions[0].prompt, /2\.4|The Last Departure|Hold that train|distant whistle|June|Shot boundaries|Shot 2 sound|Dialogue\/audio/);
        assert.equal(submissions[0].storyboardScript?.cues?.[1]?.line, 'Hold that train!');
        await page.locator('[data-cut-editor] button[aria-pressed]').nth(1).click();
        await button(page, 'Dialogue & sound').click();
        await expect(line).toHaveValue('Hold that train!');
        await line.fill('Wait!');
        await page.getByRole('checkbox', {name:'Silence for this shot'}).check();
        await tab('Prompt');
        await expect(prompt).toHaveValue(/\[2\.4–3\.5 s · panel 2, row 1 col 2\][^\n]+Silence\./);
        await expect(prompt).not.toHaveValue(/June|Hold that train|Wait!|distant whistle/);
        await page.locator('[data-editor-shot="2"] button').first().click();
        await page.getByRole('checkbox', {name:'Silence for this shot'}).uncheck();
        await expect(line).toHaveValue('Wait!');
        await tab('Prompt');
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
        await button(page, 'Boards').click();
        const archive = page.getByRole('dialog', { name: 'Boards', exact: true });
        await expect(archive).toContainText('The Last Departure');
        await archive.locator('img').first().evaluate((element: HTMLImageElement) => element.decode());
        await capture(page, 'archive');
        await archive.getByRole('button', { name: /The Last Departure/ }).click();
        await expect(prompt).toHaveValue(revised + '\nEnd on a close-up.');
        await expect(button(page, 'Script saved')).toBeDisabled();
        await page.getByRole('slider', { name: 'Cut after shot 1' }).press('ArrowLeft');
        await expect(prompt).toHaveValue(/\[2\.3–3\.5 s · panel 2, row 1 col 2\][^\n]+June: “Wait!”/);
        await button(page, 'Save script').click();
        await expect(button(page, 'Script saved')).toBeDisabled();
        assert.equal(saved[1]?.version, 1);
        assert.equal(saved[1]?.script.cuts[1], 2.3);
        await button(page, 'Next board').click();
        await expect(page.locator('#storyboard-scene')).toHaveValue('');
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
          assert.ok(rect && rect.y >= -1 && rect.y + rect.height <= page.viewportSize()!.height + 1, JSON.stringify(rect));
        };
        try {
          await page.goto(fixture.url + '/?example=high-tide');
          const create = button(page, /Create storyboard/);
          await expect(create).toContainText('$0.33');
          await expect(rates).toContainText('Edit 1 shot $0.10');
          await expect(rates).toContainText('Edit 2 shots $0.10');
          await expect(page.getByText('One image · 3 × 2 grid', { exact: false })).toBeVisible();
          await rates.getByRole('button').first().click();
          await expect(rates.locator('dl')).toContainText('$0.12');
          await expect(rates.locator('dl')).toContainText('$0.22');
          await capture(page, 'rate-table');
          await rates.getByRole('button').first().click();
          await onScreen();
          await create.click();
          const prompt = page.getByRole('textbox', { name: 'Video prompt', exact: true });
          await expect(prompt).toBeVisible();
          const initial = await prompt.inputValue();
          await expect(button(page, 'Script saved')).toBeDisabled();
          await expect(rates).toContainText('$0.10');
          const estimates = requests.length;
          assert.equal(submissions.length, 1);
          await button(page, 'Edit shot 3').click();
          const editOne = button(page, /Retouch shot 03/);
          const instruction = page.getByLabel('New direction for shot 3', { exact: true });
          await expect(page.getByRole('textbox', { name: 'Edit', exact: true })).toHaveCount(0);
          await expect(editOne).toContainText('$0.10');
          await expect(editOne).toBeDisabled();
          await expect(page.getByText('5 shots stay identical.', { exact:false })).toBeVisible();
          await instruction.fill('Reverse angle. The conductor sees her through the glass.');
          await expect(editOne).toBeEnabled();
          await page.locator('[data-editor-shot="5"] button').first().click();
          await expect(button(page, /Retouch 2 shots/)).toContainText('$0.10');
          await expect(button(page, /Retouch 2 shots/)).toBeDisabled();
          await page.getByLabel('New direction for shot 5', { exact: true }).fill('Do not submit this shot.');
          await page.locator('[data-editor-shot="2"] button').first().click();
          await expect(button(page, /Retouch 3 shots/)).toContainText('$0.12');
          await expect(rates).toContainText('3 shots $0.12');
          await page.getByRole('checkbox', { name: 'Edit whole board' }).check();
          await expect(button(page, /Retouch full board/)).toContainText('$0.22');
          await expect(rates).toContainText('Full board $0.22');
          await button(page, 'Edit shot 3').click();
          await expect(instruction).toHaveValue(/^Reverse angle/);
          await expect(editOne).toBeEnabled();
          await expect(page.locator('[data-editor-shot][data-selected=true]')).toHaveCount(1);
          await expect(rates).toContainText('$0.10');
          await editOne.scrollIntoViewIfNeeded();
          await onScreen();
          await capture(page, 'one-shot');
          assert.equal(requests.length, estimates, 'typing and changing the selection reuse the estimate');
          await editOne.click();
          await expect(prompt).toHaveValue(/The conductor sees her/);
          assert.equal(submissions.length, 2);
          assert.deepEqual(submissions[1].storyboardOperation, { kind: 'edit', parentJobId: submissions[0].jobId, panels: [3], render: 'selection' });
          assert.doesNotMatch(submissions[1].prompt, /Do not submit|Shot boundaries/);
          assert.deepEqual(submissions[1].storyboardScript?.cuts, submissions[0].storyboardScript?.cuts);
          await page.getByRole('tab', { name: 'Scene', exact: true }).click();
          await button(page, 'Before this edit').click();
          await expect(prompt).toHaveValue(initial);
          await button(page, 'Export to Create').click();
          const modal = page.getByRole('dialog', { name: 'Ready for Create' });
          await expect(modal.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src',
            fixture.url + '/renders/' + submissions[0].jobId + '.webp');
          await modal.getByRole('button', { name: 'Open in Create' }).click();
          await expect(modal).toHaveCount(0);
          assert.equal(new URL(page.url()).searchParams.get('job'), submissions[0].jobId);
          await page.reload();
          await expect(prompt).toHaveValue(initial);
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
    const scene = page.getByRole('tab', { name: 'Scene', exact: true });
    const video = page.getByRole('tab', { name: 'Prompt', exact: true });
    const script = page.getByRole('textbox', { name: 'Video prompt', exact: true });
    const pictures = page.locator('[data-editor-shot] img');
    await page.goto(fixture.url);
    await expect(pictures).toHaveCount(6);
    await video.click();
    await expect(script).toHaveValue(/courier/);
    const authored = await script.inputValue() + '\nFinish on a freeze frame.';
    await script.fill(authored);
    await button(page, 'Dialogue & sound').click();
    await video.click();
    await expect(script).toHaveValue(authored);
    await button(page, 'Export to Create').click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('img', { name: 'Storyboard reference' })).toHaveAttribute('src', /high-tide/);
    await page.keyboard.press('Escape');
    await scene.click();
    await page.locator('#storyboard-scene').fill('The chess player presses her clock.');
    await expect(pictures).toHaveCount(0);
    await video.click();
    await expect(script).toHaveValue(/chess player/);
    await expect(script).toHaveValue(/freeze frame/);
    assert.doesNotMatch(await script.inputValue(), /courier|manta|satchel|raincoat/i);
    await button(page, 'Export to Create').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('img', { name:'Storyboard reference' })).toHaveCount(0);
    await expect(modal.getByRole('button', { name:'Open in Create' })).toHaveCount(0);
    await modal.getByRole('button', { name:/Go to scene/ }).click();
    await expect(scene).toHaveAttribute('aria-selected', 'true');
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
        const advanced = page.locator('summary').filter({ hasText: 'Advanced' });
        await advanced.click();
        const extra = page.getByRole('checkbox', { name: /separate HD start/ });
        await expect(extra).not.toBeChecked();
        await expect(page.getByText('+$0.12', { exact: true })).toBeVisible();
        await expect(create).toContainText('$0.33');
        await extra.check();
        await expect(create).toContainText('$0.45');
        await extra.uncheck();
        await expect(create).toContainText('$0.33');
        await advanced.click();
        await create.click();
        const model = page.getByRole('combobox', { name: 'Video model' });
        await model.selectOption('kling-v4-5-preview');
        const text = page.getByRole('textbox', { name: 'Video prompt', exact: true });
        await expect(text).toHaveValue(/Start from the attached first frame/);
        const prompt = await text.inputValue();
        assert.match(prompt, /\[0–2 s\] Shot 1/);
        assert.doesNotMatch(prompt, /grid|row 1|col 1|@Image1/);
        await button(page, 'Export').click();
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
        await expect(text).toHaveValue(prompt);
        assert.equal(requests.length, 2);
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});
