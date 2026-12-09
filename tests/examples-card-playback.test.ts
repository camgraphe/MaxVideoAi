import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { useExampleCardPlayback } from '../frontend/components/examples/useExampleCardPlayback';
import { mountPublicMedia } from './helpers/public-media-dom';

const ORIGINAL = 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/10186dec-e084-4141-8249-8d39331b3a23.mp4';
function Harness({ requested, src = ORIGINAL }: { requested: boolean; src?: string }) {
  const { videoRef, playbackAttempt, events, videoReady } = useExampleCardPlayback(src, requested, false);
  return React.createElement('div', {},
    React.createElement('span', {}, videoReady ? 'Playing' : 'Poster'),
    playbackAttempt ? React.createElement('video', {
      key: playbackAttempt.id, ref: videoRef, src: playbackAttempt.rendition.src, preload: 'none', ...events,
    }) : null);
}
const card = (requested: boolean, src?: string) => React.createElement(Harness, { requested, src });

test('an idle gallery card has no video request; intent starts a rendition and only playing hides the poster', async () => {
  const f = await mountPublicMedia(card(false));
  try {
    assert.equal(f.video(), null); assert.deepEqual(f.plays, []);
    await f.render(card(true));
    assert.equal(f.video().preload, 'none'); assert.notEqual(f.source(), ORIGINAL);
    assert.equal(f.plays.length, 1); assert.match(f.container.textContent!, /Poster/);
    await f.emit('playing'); assert.match(f.container.textContent!, /Playing/);
    const node = f.video();
    await f.render(card(false));
    assert.equal(node.paused, true); assert.equal(f.video(), null);
    assert.match(f.container.textContent!, /Poster/);
  } finally { await f.cleanup(); }
});

test('short previews stay exact and failure leaves the poster instead of downloading a full original', async () => {
  const preview = 'https://media.maxvideoai.com/previews/short.mp4';
  const f = await mountPublicMedia(card(true, preview));
  try {
    assert.deepEqual(f.plays, [preview]);
    await f.fail();
    assert.equal(f.video(), null); assert.deepEqual(f.plays, [preview]);
    assert.match(f.container.textContent!, /Poster/);
  } finally { await f.cleanup(); }
});

test('gallery full-video fallback happens once and cannot loop after original failure', async () => {
  const f = await mountPublicMedia(card(true));
  try {
    await f.fail(); assert.equal(f.source(), ORIGINAL);
    assert.equal(f.plays.length, 2);
    await f.fail(); assert.equal(f.video(), null); assert.equal(f.plays.length, 2);
  } finally { await f.cleanup(); }
});

test('hidden gallery playback stops and poster returns', async () => {
  const f = await mountPublicMedia(card(true));
  try {
    await f.emit('playing'); const node = f.video();
    await f.documentVisible(false);
    assert.equal(node.paused, true); assert.equal(f.video(), null);
    assert.match(f.container.textContent!, /Poster/);
  } finally { await f.cleanup(); }
});

test('Save-Data and reduced motion prevent incidental gallery playback', async () => {
  for (const options of [{ saveData: true }, { reducedMotion: true }]) {
    const f = await mountPublicMedia(card(true), options);
    try { assert.equal(f.video(), null); assert.deepEqual(f.plays, []); }
    finally { await f.cleanup(); }
  }
});

const SMALL_PREVIEW = 'https://media.maxvideoai.com/previews/short.mp4';
const WIDE_PREVIEW = 'https://media.maxvideoai.com/marketing-media/copy/hover-v1/long.mp4';

function ResponsiveCard({ requested, interested, poster }: { requested: boolean; interested: boolean; poster?: boolean }) {
  const targetRef = React.useRef<HTMLDivElement>(null);
  const { videoRef, playbackAttempt, events, videoReady } = useExampleCardPlayback(
    SMALL_PREVIEW, requested, false, { targetRef, interested, src: WIDE_PREVIEW },
  );
  return React.createElement('div', { ref: targetRef },
    poster ? React.createElement('img', { src: '/pending.jpg', alt: '' }) : null,
    React.createElement('span', {}, videoReady ? 'Playing' : 'Poster'),
    playbackAttempt ? React.createElement('video', {
      key: playbackAttempt.id, ref: videoRef, src: playbackAttempt.rendition.src, preload: 'none', ...events,
    }) : null,
  );
}

const responsiveCard = (requested: boolean, interested: boolean) =>
  React.createElement(ResponsiveCard, { requested, interested });
const hoverTime = () => React.act(async () => { await new Promise(resolve => setTimeout(resolve, 180)); });

test('entering, leaving and returning to a playing card preserves its video and time', async () => {
  const fixture = await mountPublicMedia(responsiveCard(true, false),
    { width: 1440, finePointer: true, cardSize: { width: 656, height: 369 } });
  try {
    assert.equal(fixture.source(), SMALL_PREVIEW);
    await fixture.emit('playing');
    const beforeHover = fixture.video();
    beforeHover.currentTime = 1.75;

    for (const interested of [true, false, true]) {
      await fixture.render(responsiveCard(true, interested));
      await hoverTime();
      assert.equal(fixture.source(), SMALL_PREVIEW, 'hover must keep the source already playing');
      assert.equal(fixture.video(), beforeHover);
      assert.equal(fixture.video().currentTime, 1.75);
      assert.match(fixture.container.textContent!, /Playing/);
    }

    assert.deepEqual(fixture.plays, [SMALL_PREVIEW]);
  } finally { await fixture.cleanup(); }
});

test('sustained desktop intent picks the wide clip at playback start and keeps it while the card remains active', async () => {
  const fixture = await mountPublicMedia(responsiveCard(false, false),
    { width: 1440, finePointer: true, cardSize: { width: 656, height: 369 } });
  try {
    await fixture.render(responsiveCard(true, true));
    await fixture.render(responsiveCard(false, false));
    await hoverTime();
    assert.deepEqual(fixture.plays, [], 'passing across an idle card must not download its wide clip');

    await fixture.render(responsiveCard(true, true));
    await hoverTime();
    assert.deepEqual(fixture.plays, [WIDE_PREVIEW]);
    await fixture.emit('playing');
    const wideVideo = fixture.video();
    await fixture.render(responsiveCard(true, false));
    await fixture.resizeCard(300, 169);
    await fixture.render(responsiveCard(true, true));
    await hoverTime();
    assert.equal(fixture.source(), WIDE_PREVIEW);
    assert.equal(fixture.video(), wideVideo);
    assert.match(fixture.container.textContent!, /Playing/);
    assert.deepEqual(fixture.plays, [WIDE_PREVIEW]);

    await fixture.render(responsiveCard(false, false));
    assert.equal(fixture.video(), null);
    await fixture.render(responsiveCard(true, true));
    assert.equal(fixture.source(), SMALL_PREVIEW, 'the next playback should use the current size');
  } finally { await fixture.cleanup(); }
});

test('a failed wide clip returns to the small clip once; touch and Save-Data never request the wide clip', async () => {
  const cardSize = { width: 656, height: 369 };
  const failed = await mountPublicMedia(responsiveCard(true, true), { width: 1440, finePointer: true, cardSize });
  try {
    await hoverTime();
    assert.deepEqual(failed.plays, [WIDE_PREVIEW], 'intent on an idle wide card must not start a second request');
    await failed.fail();
    assert.equal(failed.source(), SMALL_PREVIEW);
    await hoverTime();
    assert.deepEqual(failed.plays, [WIDE_PREVIEW, SMALL_PREVIEW]);
  } finally { await failed.cleanup(); }

  for (const options of [{ finePointer: false }, { finePointer: true, saveData: true }]) {
    const fixture = await mountPublicMedia(responsiveCard(true, true), { width: 1440, cardSize, ...options });
    try {
      await hoverTime();
      assert.equal(fixture.plays.includes(WIDE_PREVIEW), false);
      if (options.saveData) assert.deepEqual(fixture.plays, []);
    } finally { await fixture.cleanup(); }
  }
});

test('the wider preview waits for the poster to settle even when already hovered', async () => {
  const fixture = await mountPublicMedia(React.createElement(ResponsiveCard, { requested: true, interested: true, poster: true }),
    { width: 1440, finePointer: true, cardSize: { width: 656, height: 369 } });
  try {
    await hoverTime();
    assert.deepEqual(fixture.plays, []);
    const image = fixture.container.querySelector('img')!;
    await React.act(async () => {
      Object.defineProperty(image, 'complete', { value: true });
      image.dispatchEvent(new fixture.dom.window.Event('load'));
    });
    await hoverTime();
    assert.deepEqual(fixture.plays, [WIDE_PREVIEW]);
  } finally { await fixture.cleanup(); }
});

test('mid-size desktop and Retina cards can use the prepared clip while small standard-density cards stay light', async () => {
  for (const [width, height, density, expected] of [
    [365, 205, 1, WIDE_PREVIEW], [165, 93, 2, WIDE_PREVIEW], [210, 118, 1, SMALL_PREVIEW],
  ] as const) {
    const fixture = await mountPublicMedia(responsiveCard(true, true), {
      width: 1440, finePointer: true, cardSize: { width, height }, pixelRatio: density,
    });
    try {
      await hoverTime();
      assert.equal(fixture.source(), expected);
    } finally { await fixture.cleanup(); }
  }
});
