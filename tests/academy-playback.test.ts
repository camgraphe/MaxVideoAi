import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { act } from 'react';
import { PublicVideoPlayer } from '../frontend/components/media/PublicVideoPlayer.client';
import { Chapter } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/LessonActions.client';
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
