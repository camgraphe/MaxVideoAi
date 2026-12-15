import assert from 'node:assert/strict';
import test from 'node:test';
import { bundleClientFlow, createClientFlowDom } from './helpers/client-flow-dom';

const cuts = [0, 253, 453, 572, 855, 1179].map(frame => frame / 24);

function bundleHero() {
  return bundleClientFlow(`
    import { act } from 'react';
    import { createRoot } from 'react-dom/client';
    import { HeroPlayer } from './app/(localized)/[locale]/(marketing)/(home)/_components/cinema/HeroPlayer.client';
    import { heroCopy } from './app/(localized)/[locale]/(marketing)/(home)/_components/cinema/locale';
    const cuts = ${JSON.stringify(cuts)};
    const films = cuts.slice(0, -1).map((start, i) => ({
      start, end: cuts[i+1], id: String(i), family: 'Model '+i, title: 'Film '+i, duration: 60+i,
      videoSrc: '/master.mp4', watch: '/video/'+i, icon: '/icon.png', poster: '/poster.webp', alt: 'Cover',
    }));
    const root = createRoot(document.querySelector('#root'));
    window.IS_REACT_ACT_ENVIRONMENT = true;
    window.fx = { act, unmount: () => root.unmount(), render: () => root.render(
      <HeroPlayer films={films} quotes={films.map(f => 'Quote '+f.id)} copy={heroCopy('en')} />
    ) };
  `, {
    'next/image': 'export default function Image({fetchPriority, ...props}) { return <img {...props} /> }',
    '@/components/marketing/home/HomeLcpPoster': 'export const HomeLcpPoster = () => <picture><img src="/poster.webp" alt="" /></picture>;',
    '@/i18n/navigation': 'export const Link = ({prefetch,...props}) => <a {...props} />;',
    '@/lib/analytics-client': 'export const dispatchAnalyticsEvent = name => window.events.push(name);',
    '@/config/public-video-renditions.generated.json':
      'export default { renditions: { "/master.mp4": { assetId: "reel", mobile: "/mobile.mp4" } } };',
  });
}

test('the mobile cinema hero starts muted in view and keeps a one-tap play option when autoplay is denied', async t => {
  const script = await bundleHero();
  for (const mode of ['automatic', 'denied', 'reduce', 'saveData', 'latePage', 'earlyTap', 'offscreen', 'scrollAtLoad']) {
    await t.test(mode, async t => {
      const dom = createClientFlowDom('/');
      const w = dom.window as any;
      const doc = dom.window.document;
      let pageReady = !['latePage', 'earlyTap', 'offscreen', 'scrollAtLoad'].includes(mode);
      Object.defineProperty(doc, 'readyState', { get: () => pageReady ? 'complete' : 'interactive' });
      let intersect: (visible: boolean) => void;
      w.IntersectionObserver = class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          intersect = visible => callback([{ isIntersecting: visible }]);
        }
        observe() {}
        disconnect() {}
      };
      w.matchMedia = (query: string) => ({
        matches: query.includes('max-width') || (query.includes('reduced-motion') && mode === 'reduce'),
        addEventListener() {}, removeEventListener() {},
      });
      Object.defineProperty(w.navigator, 'connection', { value: { saveData: mode === 'saveData' } });
      w.events = [];
      let plays = 0;
      w.HTMLMediaElement.prototype.play = async function () {
        plays++;
        if (mode === 'denied' && plays === 1) throw new w.DOMException('Tap required', 'NotAllowedError');
        if (mode !== 'latePage') this.dispatchEvent(new w.Event('playing'));
      };
      w.HTMLMediaElement.prototype.pause = () => {};
      w.eval(script);
      const act = (run: () => void) => w.fx.act(async () => { run(); });
      t.after(async () => { await act(w.fx.unmount); dom.window.close(); });
      await act(w.fx.render);
      const toggle = doc.querySelector<HTMLButtonElement>('.mv-film-actions button')!;
      let top = 0;
      doc.querySelector<HTMLElement>('.mv-film')!.getBoundingClientRect = () => new w.DOMRect(0, top, 390, 412);
      await act(() => intersect(false));
      assert.equal(doc.querySelectorAll('video').length, 0);
      await act(() => intersect(true));
      const poster = doc.querySelector('picture img')!;
      assert.equal(doc.querySelectorAll('video').length, 0, 'the poster must load first');
      Object.defineProperty(poster, 'complete', { value: true });
      await act(() => poster.dispatchEvent(new w.Event(mode === 'denied' ? 'error' : 'load')));
      if (!pageReady) {
        assert.equal(doc.querySelectorAll('video').length, 0, 'the poster alone must not trigger a mobile request');
        if (mode === 'earlyTap') {
          await act(() => toggle.click());
          assert.equal(plays, 1, 'a tap bypasses the load gate');
        }
        if (mode === 'offscreen') await act(() => intersect(false));
        if (mode === 'scrollAtLoad') top = -500;
        pageReady = true;
        await act(() => w.dispatchEvent(new w.Event('load')));
        if (mode === 'offscreen' || mode === 'scrollAtLoad') {
          assert.equal(doc.querySelectorAll('video').length, 0, 'skip an offscreen film even before the observer updates');
          if (mode === 'scrollAtLoad') await act(() => intersect(false));
          top = 0;
          await act(() => intersect(true));
        }
      }
      if (mode === 'reduce' || mode === 'saveData') {
        assert.equal(doc.querySelectorAll('video').length, 0);
        await act(() => toggle.click());
      }
      const video = doc.querySelector('video');
      assert.ok(video?.playsInline && video.muted);
      assert.equal(video.querySelector('source')?.getAttribute('src'), '/mobile.mp4');
      assert.equal(plays, 1);
      if (mode === 'latePage') {
        await act(() => video.dispatchEvent(new w.Event('loadeddata')));
        assert.equal(video.style.opacity, '0', 'keep the poster through buffering');
        await act(() => video.dispatchEvent(new w.Event('playing')));
        assert.equal(video.style.opacity, '1');
      }
      if (mode === 'denied') {
        assert.equal(toggle.textContent, 'Play reel');
        assert.equal(toggle.getAttribute('aria-busy'), 'false');
        await act(() => intersect(false));
        await act(() => intersect(true));
        assert.equal(plays, 1);
        await act(() => toggle.click());
        assert.equal(doc.querySelector('video'), video);
        assert.equal(plays, 2);
      }
      assert.equal(toggle.textContent, 'Pause');
      await act(() => toggle.click());
      await act(() => intersect(false));
      await act(() => intersect(true));
      assert.equal(toggle.textContent, 'Play reel');
    });
  }
});

test('the cinema hero seeks and follows five chapters without replacing the video between cuts', async t => {
  const script = await bundleHero();
  const dom = createClientFlowDom('/');
  const w = dom.window as any;
  const doc = dom.window.document;
  w.matchMedia = (query: string) => ({ matches: !query.includes('min-width'), addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = class {
    constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { this.callback([{ isIntersecting: true }]); }
    disconnect() {}
  };
  w.events = [];
  let plays = 0;
  w.HTMLMediaElement.prototype.play = async () => { plays++; };
  w.HTMLMediaElement.prototype.pause = () => {};
  w.eval(script);
  const act = (run: () => void) => w.fx.act(async () => { run(); });
  t.after(async () => { await act(w.fx.unmount); dom.window.close(); });
  await act(w.fx.render);

  const video = () => doc.querySelector('video')!;
  const click = (index: number) => act(() => doc.querySelectorAll<HTMLButtonElement>('.mv-reel button')[index].click());
  const emit = (event: string) => act(() => video().dispatchEvent(new w.Event(event)));
  const checkChapter = (index: number) => {
    assert.equal(doc.querySelector('[aria-pressed=true]')?.textContent, 'Model ' + index);
    assert.equal(doc.querySelector('.mv-estimate')?.textContent, 'Quote ' + index);
    const link = doc.querySelector('.mv-film-actions a')!;
    assert.equal(link.getAttribute('href'), '/video/' + index);
    assert.ok(link.textContent?.includes('Film ' + index + ' · ' + (60 + index) + 's'));
  };
  // The target must exist before lazy playback and stay put across fallback and replay.
  const surface = doc.querySelector('.mv-film')!;
  assert.ok(surface.id);
  for (const control of doc.querySelectorAll('.mv-shelf button')) {
    assert.equal(control.getAttribute('aria-controls'), surface.id);
  }
  assert.equal(video(), null);
  await click(3);
  const originalNode = video();
  assert.equal(originalNode.querySelector('source')?.getAttribute('src'), '/mobile.mp4');
  assert.equal(originalNode.currentTime, 0);
  checkChapter(3);
  Object.defineProperty(originalNode, 'readyState', { value: 1 });
  await emit('loadedmetadata');
  assert.equal(originalNode.currentTime, cuts[3]);
  await emit('playing');

  for (const index of [4, 3, 0, 2, 1]) {
    await click(index);
    assert.equal(video(), originalNode);
    assert.equal(video().currentTime, cuts[index]);
    checkChapter(index);
  }
  assert.equal(plays, 1);
  video().currentTime = (cuts[1] + cuts[2]) / 2;
  await emit('timeupdate');
  const bar = doc.querySelector<HTMLElement>('.mv-progress')!;
  assert.ok(Math.abs(Number(bar.style.transform.slice(7, -1)) - 0.5) < 1e-6);
  video().currentTime = cuts[2];
  await emit('timeupdate');
  checkChapter(2);
  assert.deepEqual(w.events, ['public_video_startup']);

  await act(() => doc.querySelector<HTMLButtonElement>('.mv-film-actions button')!.click());
  await click(2);
  assert.equal(plays, 2, 'a paused chapter selection resumes on the same node');
  assert.equal(video(), originalNode);
  await emit('playing');
  assert.deepEqual(w.events, ['public_video_startup']);

  await emit('error');
  assert.notEqual(video(), originalNode);
  assert.equal(video().querySelector('source')?.getAttribute('src'), '/master.mp4');
  Object.defineProperty(video(), 'readyState', { value: 4 });
  Object.defineProperty(video(), 'currentTime', {
    configurable: true, set() { throw new Error('Seek unavailable until canplay'); },
  });
  await emit('loadedmetadata');
  Reflect.deleteProperty(video(), 'currentTime');
  await emit('canplay');
  assert.equal(video().currentTime, cuts[2]);
  let frame: VideoFrameRequestCallback;
  video().requestVideoFrameCallback = callback => { frame = callback; return 1; };
  await emit('playing');
  video().currentTime = cuts[3];
  await act(() => frame(0, {} as VideoFrameCallbackMetadata));
  checkChapter(3);
  await emit('ended');
  checkChapter(0);
  assert.equal(doc.querySelectorAll('video').length, 1);
  assert.equal(video().closest('.mv-film'), surface);
  await act(() => frame(0, {} as VideoFrameCallbackMetadata));
  checkChapter(0);
});
