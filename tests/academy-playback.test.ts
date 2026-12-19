import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { act } from 'react';
import { PublicVideoPlayer } from '../frontend/components/media/PublicVideoPlayer.client';
import { Chapter, LinkedMoment } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/LessonActions.client';
import { mountPublicMedia } from './helpers/public-media-dom';

test('a chapter can return an offscreen player to view and start in the same gesture', async () => {
  const film = React.createElement(PublicVideoPlayer, { src: '/film.mp4', title: 'Lesson' });
  const button = React.createElement(Chapter, { time: 11.33, title: 'Add a photo', locale: 'en' });
  const f = await mountPublicMedia(React.createElement('div', { id: 'watch' }, film, button));
  try {
    const player = f.video();
    const jump = f.container.querySelector<HTMLAnchorElement>('.academy-chapter')!;
    await f.visible(false);
    assert.deepEqual(f.plays, []);
    // The browser reports the new intersection after its native play event.
    player.scrollIntoView = () => {
      player.getBoundingClientRect = () => new f.dom.window.DOMRect(20, 200, 350, 197);
    };
    await act(async () => jump.click());
    await f.emit('playing');
    assert.equal(player.currentTime, 11.33);
    assert.equal(player.paused, false);
    assert.deepEqual(f.plays, ['/film.mp4']);
    await f.visible(true);
    await f.visible(false);
    assert.equal(player.paused, true);
    const reveal = player.scrollIntoView;
    player.scrollIntoView = () => {
      player.getBoundingClientRect = () => new f.dom.window.DOMRect(20, -300, 350, 197);
    };
    await act(async () => jump.click());
    assert.equal(player.paused, true, 'A player that stays offscreen must stay paused');
    player.scrollIntoView = reveal;
    await f.documentVisible(false);
    await act(async () => jump.click());
    assert.equal(player.paused, true, 'Hidden tabs stay paused');
    await f.documentVisible(true);
    assert.equal(player.paused, true, 'Returning to the tab must not resume a film');
  } finally { await f.cleanup(); }
});

test('a shared timestamp waits for media metadata and never autoplays', async () => {
  const f = await mountPublicMedia(React.createElement('div'));
  const win = f.dom.window;
  try {
    win.history.replaceState(null, '', '/fr/academy/timeline?t=11#watch');
    await f.render(React.createElement('div', { id: 'watch' },
      React.createElement(PublicVideoPlayer, { src: '/film.mp4', title: 'Lesson' }),
      React.createElement(LinkedMoment, { duration: 15 })));
    assert.equal(f.video().preload, 'metadata');
    await f.emit('loadedmetadata');
    assert.equal(f.video().currentTime, 11);
    assert.deepEqual(f.plays, []);
    win.history.replaceState(null, '', '?t=3#watch');
    await act(async () => win.dispatchEvent(new win.Event('popstate')));
    assert.equal(f.video().currentTime, 3);
    assert.deepEqual(f.plays, []);
  } finally { await f.cleanup(); }
});

test('guide playback selects a smaller source without playing it and keeps Original available', async () => {
  const { resolvePublicVideoRendition } = await import('../frontend/lib/public-video-renditions');
  const src = 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/10186dec-e084-4141-8249-8d39331b3a23.mp4';
  for (const [width, saveData, profile] of [[390, false, 'mobile'], [1280, true, 'mobile'], [1280, false, 'desktop']] as const) {
    const f = await mountPublicMedia(React.createElement(PublicVideoPlayer, {
      src, title: 'Guide', locale: 'fr', surface: 'academy', crossOrigin: 'anonymous',
    }), { width, saveData });
    try {
      assert.equal(f.source(), resolvePublicVideoRendition(src, profile).src);
      assert.equal(f.video().preload, 'none');
      assert.equal(f.video().crossOrigin, 'anonymous');
      assert.equal(f.container.querySelector('select')?.value, 'auto');
      await f.selectQuality('original');
      assert.equal(f.source(), src);
      assert.deepEqual(f.plays, []);
    } finally { await f.cleanup(); }
  }
});
