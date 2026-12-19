import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import scenes from '../docs/model-launch/seedance-2-6/frames.json';
import {
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
} from '../frontend/src/server/video-providers/byteplus-modelark-constants';
import { buildBytePlusSeedancePayload } from '../frontend/src/server/video-providers/byteplus-modelark-payload';

const locales = ['en', 'fr', 'es'] as const;
const standard = 'seedance-2-6';
const flash = 'seedance-2-6-flash';
type Tab = { id: string; title: string; copy: string };

function tabFor(locale: string, engineId: string, tabId: string) {
  const page = JSON.parse(readFileSync(`content/models/${locale}/${engineId}.json`, 'utf8'));
  const tabs: Tab[] = page.prompting.tabs.filter((tab: Tab) => tab.id === tabId);
  assert.equal(tabs.length, 1, `${locale}/${engineId}/${tabId}`);
  return tabs[0];
}

test('the review contains one image and one first/last workflow per engine with no duplicate video prompts', () => {
  const rows = scenes.map(scene => [
    scene.engineId, scene.id, scene.tabId, scene.durationSec, scene.aspectRatio, scene.generateAudio,
  ]);
  assert.deepEqual(rows.sort(), [
    [standard, 'image', null, 12, '9:16', true],
    [standard, 'frames', 'two-frames', 16, '16:9', true],
    [flash, 'image', 'first-frame', 14, '16:9', true],
    [flash, 'frames', null, 15, '16:9', true],
  ].sort());

  for (const scene of scenes) {
    assert.equal(scene.resolution, scene.engineId === standard ? '720p' : '1080p');
    if (scene.tabId) {
      assert.equal(scene.prompt, null, 'the localized model tab owns this prompt');
      for (const locale of locales) {
        const tab = tabFor(locale, scene.engineId, scene.tabId);
        assert.equal(scene.title[locale], tab.title);
        assert.ok(tab.copy.trim());
      }
    } else {
      assert.ok(scene.prompt && scene.prompt.trim().length > 0);
      assert.ok(scene.prompt.includes(scene.aspectRatio));
    }
  }
});

test('each last frame edits only its own first frame and all six stills have distinct reviewable briefs', () => {
  const inputs = scenes.flatMap(scene => scene.inputs);
  assert.equal(inputs.length, 6);
  assert.equal(new Set(inputs.map(input => input.id)).size, 6);
  assert.equal(new Set(inputs.map(input => input.prompt)).size, 6);
  for (const scene of scenes) {
    assert.equal(scene.inputs.length, scene.id === 'image' ? 1 : 2);
    for (const [index, input] of scene.inputs.entries()) {
      assert.match(input.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert.equal(input.editOf, index === 0 ? null : scene.inputs[0].id);
      assert.ok(input.prompt.includes(scene.aspectRatio));
      assert.ok(input.prompt.trim());
      if (index === 1) assert.match(input.prompt, /^Edit the supplied /);
    }
    for (const item of [scene, ...scene.inputs]) {
      for (const locale of locales) assert.ok(item.title[locale].trim());
      assert.ok(item.review.trim());
    }
  }
});

test('the offline provider payload preserves the video text, settings and ordered image roles', () => {
  for (const scene of scenes) {
    const prompt = scene.tabId ? tabFor('en', scene.engineId, scene.tabId).copy : scene.prompt;
    assert.ok(prompt);
    const images = scene.inputs.map(input => `https://media.example.test/${input.id}.png`);
    const payload = buildBytePlusSeedancePayload({
      modelId: scene.engineId === standard ? BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID : BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
      mode: 'i2v', prompt, imageUrl: images[0], endImageUrl: images[1],
      durationSec: scene.durationSec, resolution: scene.resolution, ratio: scene.aspectRatio, generateAudio: scene.generateAudio,
    });
    assert.deepEqual(payload.content, [
      { type: 'text', text: prompt },
      ...images.map((url, index) => ({ type: 'image_url', image_url: { url }, role: index ? 'last_frame' : 'first_frame' })),
    ]);
    assert.equal(payload.duration, scene.durationSec);
    assert.equal(payload.resolution, scene.resolution);
    assert.equal(payload.ratio, scene.engineId === standard ? 'adaptive' : scene.aspectRatio);
    assert.equal(payload.generate_audio, scene.generateAudio);
  }
});
