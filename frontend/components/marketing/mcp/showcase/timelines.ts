import { whenNear } from './when-near';
import type { ViewerData } from './Showcase';
import films from './film-sources.json';

// All timelines are paused on entry. Only load a source after interaction.
export function markPlay(button: HTMLElement, running: boolean, label: string) {
  button.setAttribute('aria-label', label);
  button.toggleAttribute('data-playing', running);
}

export function previewTimeline(root: HTMLElement, signal: AbortSignal, t: ViewerData['film']) {
  const video = root.querySelector<HTMLVideoElement>('#backfilm')!;
  const toggle = root.querySelector<HTMLElement>('#toggle')!;
  const slider = root.querySelector<HTMLInputElement>('#seek')!;
  const clock = root.querySelector<HTMLElement>('#clock')!;
  const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cue]'));
  const low = matchMedia('(prefers-reduced-motion:reduce)');
  let frame = 0;
  let at = 17.1;
  let chapter = -1;
  function paint(time: number) {
    const n = time < 4 ? (3.32 - time) / 0.83 : (time - 35.64) / 0.81;
    const x = Math.max(0, Math.min(1, n));
    video.style.setProperty('--offset', String(x * x * (3 - 2 * x)));
    video.classList.toggle('reframe', x > 0);
    slider.valueAsNumber = time;
    slider.style.setProperty('--played', (100 * time) / 42 + '%');
    clock.textContent = '0:' + String(Math.floor(time)).padStart(2, '0') + ' / 0:42';
    const index =
      time >= 36.5
        ? 0
        : time >= 31.5
          ? 5
          : time >= 20.75
            ? 4
            : time >= 15.85
              ? 3
              : time >= 10.1
                ? 2
                : time >= 3.9
                  ? 1
                  : 0;
    if (index === chapter) return;
    chapter = index;
    cards.forEach((card, i) => {
      card.classList.toggle('active', i === index);
      card.setAttribute('aria-pressed', String(i === index));
    });
  }
  function seek(time: number) {
    at = time;
    if (!video.hasAttribute('src')) {
      video.src = films.mini;
      video.preload = 'auto';
      video.load();
    }
    video.currentTime = time;
    paint(time);
  }
  function start() {
    if (!video.hasAttribute('src')) seek(at);
    video.muted = true;
    void video.play().catch(() => {
      markPlay(toggle, false, t.resume);
    });
  }
  function tick() {
    if (video.paused) return;
    paint(video.currentTime);
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    video.pause();
  }
  video.addEventListener(
    'play',
    () => {
      cancelAnimationFrame(frame);
      markPlay(toggle, true, t.pause);
      tick();
    },
    { signal },
  );
  video.addEventListener(
    'pause',
    () => {
      cancelAnimationFrame(frame);
      markPlay(toggle, false, t.resume);
    },
    { signal },
  );
  video.addEventListener(
    'ended',
    () => {
      seek(0);
      if (!low.matches) start();
    },
    { signal },
  );
  video.addEventListener(
    'error',
    () => {
      markPlay(toggle, false, t.playAgain);
      video.removeAttribute('src');
      video.load();
    },
    { signal },
  );
  toggle.addEventListener('click', () => (video.paused ? start() : pause()), { signal });
  slider.addEventListener('input', () => seek(slider.valueAsNumber), { signal });
  for (const card of cards)
    card.addEventListener(
      'click',
      () => {
        seek(Number(card.dataset.cue));
        if (!low.matches) start();
      },
      { signal },
    );
  low.addEventListener(
    'change',
    () => {
      if (low.matches) pause();
    },
    { signal },
  );
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  paint(at);
}

// This is one synchronized 72-frame edit. Its vertical and horizontal encodes
// share the exact same timebase, including on orientation changes mid-scrub.
export function blenderTimeline(root: HTMLElement, signal: AbortSignal, t: ViewerData['film']) {
  const video = root.querySelector<HTMLVideoElement>('#frame-comparison')!;
  const controls = root.querySelector<HTMLElement>('.comparison-timeline')!;
  const slider = controls.querySelector('input')!;
  const output = controls.querySelector('output')!;
  const play = controls.querySelector<HTMLElement>('.comparison-play')!;
  const reset = controls.querySelector<HTMLElement>('.comparison-reset')!;
  const mobile = matchMedia('(max-width:680px)');
  let animation = 0;
  let desired: number | null = null;
  const poster = () => {
    video.poster = mobile.matches ? video.dataset.mobilePoster! : video.dataset.poster!;
  };
  const show = (n: number) => {
    const frame = Math.max(0, Math.min(71, Math.floor(n)));
    slider.valueAsNumber = frame;
    output.value = t.techFrame + ' ' + String(frame).padStart(2, '0');
    slider.setAttribute('aria-valuetext', output.value);
  };
  const stop = () => cancelAnimationFrame(animation);
  const tick = () => {
    stop();
    if (desired === null) show(video.currentTime * 24 + 0.005);
    if (!video.paused && !video.ended) animation = requestAnimationFrame(tick);
  };
  const state = () =>
    markPlay(play, !video.paused, video.ended ? t.techRestart : video.paused ? t.techResume : t.techPause);
  const seek = () => {
    if (desired !== null && video.readyState) {
      video.currentTime = (desired + 0.3) / 24;
      desired = null;
    }
  };
  function jump(n: number) {
    video.pause();
    stop();
    desired = n;
    show(n);
    if (video.readyState) seek();
    else if (video.preload === 'none') {
      video.preload = 'auto';
      video.load();
    }
  }
  function fallback() {
    video.controls = true;
    controls.hidden = true;
  }
  function toggle() {
    if (!video.paused) {
      video.pause();
      return;
    }
    desired = null;
    if (video.ended || slider.valueAsNumber === 71) video.currentTime = 0;
    void video.play().catch((error) => {
      if (error.name !== 'AbortError') fallback();
    });
  }
  video.addEventListener('loadedmetadata', seek, { signal });
  video.addEventListener(
    'play',
    () => {
      state();
      tick();
    },
    { signal },
  );
  video.addEventListener(
    'pause',
    () => {
      stop();
      state();
    },
    { signal },
  );
  video.addEventListener(
    'ended',
    () => {
      show(71);
      state();
    },
    { signal },
  );
  video.addEventListener(
    'seeked',
    () => {
      if (!video.seeking && desired === null) show(video.currentTime * 24 + 0.005);
    },
    { signal },
  );
  video.addEventListener('error', fallback, { signal });
  mobile.addEventListener(
    'change',
    () => {
      video.pause();
      if (video.hasAttribute('poster')) poster();
      if (video.readyState || desired !== null) {
        desired = slider.valueAsNumber;
        video.preload = 'auto';
        video.load();
      }
    },
    { signal },
  );
  play.addEventListener('click', toggle, { signal });
  video.addEventListener(
    'click',
    () => {
      if (!video.controls) toggle();
    },
    { signal },
  );
  reset.addEventListener('click', () => jump(36), { signal });
  slider.addEventListener('input', () => jump(slider.valueAsNumber), { signal });
  signal.addEventListener('abort', stop, { once: true });
  whenNear(video, signal, poster);
  show(36);
  video.controls = false;
  controls.hidden = false;
}
