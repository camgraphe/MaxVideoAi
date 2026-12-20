import { whenNear } from './when-near';
import type { ViewerData } from './Showcase';
import type { Show } from './movie-controls';
import { locales } from './media';
import { attachTabs, selectTab } from './navigation';
import { blenderTimeline, previewTimeline, markPlay } from './timelines';

export function attachWorkbench(root: HTMLElement, data: ViewerData, signal: AbortSignal, show: Show) {
  const get = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
  const video = (id: string) => get<HTMLVideoElement>('#' + id);
  const t = data.tools!;
  const lab = data.film;
  const editing = [video('jumpcut'), video('sipcut')];
  const voices = [video('brian'), video('chris')];
  const pair = [video('cotton'), video('silk')];
  const cc = video('gala');
  const panels = all('.pane'),
    notes = all('[data-text]');
  const action = get('#actioncopy'),
    extra = get('#tool-action');
  const startCut = get('#cutstart'),
    swing = get('#swing');
  const strip = get('.editline'),
    pin = get('#pin');
  const narrow = matchMedia('(max-width:740px)');
  let index = 1,
    order = 0,
    art = 0,
    voice = 0;
  const choose = (type: string, handler: (i: number, el: HTMLElement) => void) => {
    all('[data-' + type + ']').forEach((el, i) => el.addEventListener('click', () => handler(i, el), { signal }));
  };
  const press = (type: string, selected: number) =>
    all('[data-' + type + ']').forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)));
  // Keep the first cut visible without JS. Warm just the other previews
  // on approach so switching tabs or reversing the cut doesn't flash blank.
  const deck = get('.deck');
  whenNear(deck, signal, () => {
    deck.classList.add('near');
    for (const media of deck.querySelectorAll<HTMLVideoElement>('video[data-poster]')) {
      media.poster = media.dataset.poster!;
    }
  });
  function play(el: HTMLVideoElement) {
    void el.play().catch((error) => {
      if (error.name !== 'AbortError' && !pair.includes(el)) el.controls = true;
    });
  }
  const pause = () => panels.forEach((panel) => panel.querySelectorAll('video').forEach((v) => v.pause()));
  const offscreen = new IntersectionObserver((events) =>
    events.forEach((e) => {
      if (!e.isIntersecting) (e.target as HTMLVideoElement).pause();
    }),
  );
  for (const el of root.querySelectorAll('video')) offscreen.observe(el);
  root.addEventListener(
    'play',
    (ev) => {
      const media = ev.target;
      if (!(media instanceof HTMLVideoElement)) return;
      if (media.closest('[inert]') || media.hidden) {
        media.pause();
        return;
      }
      for (const other of root.querySelectorAll('video')) {
        if (other !== media && !other.paused && !(pair.includes(media) && pair.includes(other))) other.pause();
      }
    },
    { capture: true, signal },
  );
  signal.addEventListener('abort', () => offscreen.disconnect(), { once: true });
  function update() {
    let text = t.requests[index];
    if (index === 1 && order) text = t.alt;
    if (index === 2) text = t.stills[art];
    if (index === 4) text = t.voiceWho + ' ' + (voice ? 'Chris' : 'Brian') + ' (Eleven v4). ' + text;
    action.dataset.copy = text;
    extra.textContent = t.extras[index];
  }
  function pick(i: number, focus = false) {
    if (!tabs[i]) return;
    if (index !== i) pause();
    index = i;
    selectTab(tabs, panels, i, focus);
    notes.forEach((note, j) => {
      if (j === i) note.removeAttribute('aria-hidden');
      else note.setAttribute('aria-hidden', 'true');
    });
    update();
  }
  const tabs = attachTabs(root, signal, '[data-pick]', pick, 2);
  const orient = () => get('.picks').setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical');
  narrow.addEventListener('change', orient, { signal });
  orient();
  get('#preview').addEventListener('click', () => show('request-' + index), { signal });
  extra.addEventListener(
    'click',
    () => {
      if (index === 5) {
        startCaption(29.08);
        return;
      }
      if (index === 3) {
        swing.click();
        return;
      }
      show(['dress', 'fizz', 'one', '', 'shot'][index], index === 2 ? [4.2, 12.6, 17.4, 22.7, 32.2][art] : 0);
    },
    { signal },
  );
  choose('wind', (i) => {
    const cloth = video('cloth');
    cloth.pause();
    press('wind', i);
    get('#roof').hidden = i !== 0;
    cloth.hidden = i === 0;
    if (i === 1) {
      cloth.currentTime = 0;
      play(cloth);
    }
  });

  function progress(time: number) {
    pin.style.left = Math.max(0, Math.min(100, (time * 100) / 6)) + '%';
  }
  function playEdit(at = 0) {
    const cut = editing[order];
    cut.currentTime = at;
    cut.controls = true;
    startCut.hidden = true;
    progress(at);
    play(cut);
  }
  for (const v of editing) {
    v.controls = false;
    v.addEventListener(
      'play',
      () => {
        startCut.hidden = true;
        v.controls = true;
      },
      { signal },
    );
    v.addEventListener(
      'timeupdate',
      () => {
        if (!v.hidden) progress(v.ended ? 6 : v.currentTime);
      },
      { signal },
    );
    v.addEventListener(
      'ended',
      () => {
        if (!v.hidden) {
          v.controls = false;
          startCut.hidden = false;
          startCut.setAttribute('aria-label', lab.playAgain);
        }
      },
      { signal },
    );
  }
  startCut.addEventListener('click', () => playEdit(), { signal });
  choose('piece', (_, el) => playEdit(2 * all('[data-piece]').indexOf(el)));
  choose('order', (i) => {
    const pieces = all('[data-piece]');
    const starts = pieces.map((p) => p.getBoundingClientRect().left);
    editing[order].pause();
    order = i;
    press('order', i);
    editing.forEach((v, j) => (v.hidden = j !== i));
    for (const name of i ? ['sip', 'jump', 'crew'] : ['jump', 'sip', 'crew'])
      strip.insertBefore(get('[data-piece="' + name + '"]'), pin);
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
      pieces.forEach((el, j) => {
        const delta = starts[j] - el.getBoundingClientRect().left;
        if (delta)
          el.animate(
            [
              { transform: 'translateX(' + delta + 'px)', opacity: 0.43 },
              { transform: 'translateX(0)', opacity: 1 },
            ],
            { duration: 285, easing: 'ease-out' },
          );
      });
    update();
    playEdit();
  });
  choose('still', (i, el) => {
    press('still', i);
    art = i;
    const image = get<HTMLImageElement>('#art');
    image.src = '/media/mcp/showcase/still-' + el.dataset.still + '.jpg';
    image.alt = t.examples[i];
    update();
  });
  choose('voice', (i) => {
    const prior = voices[voice],
      at = prior.currentTime;
    prior.pause();
    voice = i;
    press('voice', i);
    update();
    voices.forEach((v, j) => (v.hidden = j !== i));
    const el = voices[voice];
    el.currentTime = at < 10.5 && prior !== el ? at : 0;
    play(el);
  });
  const compare = get('#compare'),
    gauge = get<HTMLInputElement>('#shutter');
  function wipe(n: number) {
    gauge.valueAsNumber = n;
    compare.style.setProperty('--w', n + '%');
    compare.classList.toggle('edge', n === 0 || n === 100);
    press('cloth', n === 100 ? 0 : n === 0 ? 2 : 1);
    gauge.setAttribute('aria-valuetext', n + '% ' + lab.labels[2] + ', ' + (100 - n) + '% ' + lab.labels[3]);
  }
  choose('cloth', (i) => wipe([100, 50, 0][i]));
  gauge.addEventListener('input', () => wipe(gauge.valueAsNumber), { signal });
  wipe(50);
  function mark() {
    const playing = !pair[0].paused && !pair[0].ended;
    if (index === 3) extra.textContent = playing ? lab.pause : t.extras[3];
    markPlay(swing, playing, playing ? lab.pause : pair[0].ended ? lab.playAgain : lab.play);
  }
  for (const event of ['play', 'pause']) pair[0].addEventListener(event, mark, { signal });
  pair[0].addEventListener(
    'timeupdate',
    () => {
      const [a, b] = pair;
      if (!a.paused && b.readyState >= 2 && Math.abs(a.currentTime - b.currentTime) > 0.085)
        b.currentTime = a.currentTime;
    },
    { signal },
  );
  pair[0].addEventListener('ended', () => pair[1].pause(), { signal });
  swing.addEventListener(
    'click',
    () => {
      if (!pair[0].paused) {
        pair.forEach((v) => v.pause());
        return;
      }
      const at = pair[0].ended || pair[0].currentTime > 1.935 ? 0 : pair[0].currentTime;
      for (const el of pair) {
        el.currentTime = at;
        el.muted = true;
        play(el);
      }
    },
    { signal },
  );
  const divider = get<HTMLInputElement>('#choose-model'),
    photos = get('#model-compare');
  function slide() {
    const n = divider.valueAsNumber;
    photos.style.setProperty('--pos', n + '%');
    photos.classList.toggle('near-left', n < 29);
    photos.classList.toggle('near-right', n > 75);
    divider.setAttribute('aria-valuetext', 'HappyWan ' + n + '%, MAGI-2 ' + (100 - n) + '%');
  }
  divider.addEventListener('input', slide, { signal });
  divider.addEventListener(
    'dblclick',
    () => {
      divider.value = '50';
      slide();
    },
    { signal },
  );
  slide();

  let selected: string = data.locale;
  const ccStart = get('#ccstart'),
    line = get('#ccsample');
  function paint() {
    const track = Array.from(cc.textTracks).find((v) => v.language === selected);
    const cue = track?.activeCues?.[0] as VTTCue | undefined;
    line.textContent = (cc.controls ? cue?.text : t.lines[locales.findIndex((k) => k === selected)]) || '';
  }
  function setCaption(code: string) {
    selected = code;
    const native =
      document.fullscreenElement ||
      document.pictureInPictureElement ||
      (cc as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }).webkitDisplayingFullscreen;
    for (const track of Array.from(cc.textTracks))
      track.mode = track.language === code ? (native ? 'showing' : 'hidden') : 'disabled';
    all('[data-cc]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.cc === code)));
    line.lang = code === 'off' ? data.locale : code;
    paint();
  }
  function startCaption(at: number) {
    cc.currentTime = at;
    play(cc);
  }
  function syncCaption() {
    setCaption(selected);
  }
  for (const track of Array.from(cc.textTracks)) track.addEventListener('cuechange', paint, { signal });
  for (const name of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(name, syncCaption, { signal });
  for (const name of [
    'loadedmetadata',
    'webkitbeginfullscreen',
    'webkitendfullscreen',
    'enterpictureinpicture',
    'leavepictureinpicture',
  ])
    cc.addEventListener(name, syncCaption, { signal });
  cc.addEventListener(
    'play',
    () => {
      cc.controls = true;
      ccStart.hidden = true;
      syncCaption();
    },
    { signal },
  );
  cc.addEventListener(
    'ended',
    () => {
      cc.controls = false;
      ccStart.hidden = false;
      paint();
    },
    { signal },
  );
  ccStart.addEventListener('click', () => startCaption(0), { signal });
  choose('cc', (_, el) => setCaption(el.dataset.cc || 'off'));
  setCaption(selected);
  update();
  blenderTimeline(root, signal, lab);
  previewTimeline(root, signal, lab);
  return { pick };
}
