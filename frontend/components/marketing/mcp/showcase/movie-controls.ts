import type { ViewerData } from './Showcase';
import type { Panel } from './GuidePanels';
import { chapterTimes } from './FilmNotes';

export type Show = (id: string, time?: number, play?: boolean, fromHistory?: boolean) => void;
export function attachMovieControls(
  root: HTMLElement,
  dialog: HTMLDialogElement,
  data: ViewerData,
  signal: AbortSignal,
  panel: (id: string) => Panel | null,
  render: (next: Panel | null) => void,
) {
  let current = '';
  let origin: HTMLElement | null = null;
  let y = 0;
  let waiting = false;
  let afterClose: string | null = null;
  let toastTimer = 0;
  const stage = () => dialog.querySelector<HTMLVideoElement>('video');
  const box = dialog.querySelector<HTMLElement>('#scrollbox')!;
  const close = dialog.querySelector<HTMLButtonElement>('.close')!;
  const stop = () =>
    root.querySelectorAll('video').forEach((el) => {
      if (!el.paused) el.pause();
    });
  function clear() {
    if (!dialog.open) return;
    stage()?.pause();
    dialog.close();
    render(null);
    current = '';
    origin?.focus({ preventScroll: true });
    window.scrollTo({ top: y, behavior: 'instant' });
    origin = null;
  }
  // Only one history entry per modal, even across films, chapters and variants.
  function show(id: string, time = 0, play = true, fromHistory = false) {
    if (waiting || signal.aborted || (fromHistory && id === current)) return;
    const next = panel(id);
    if (!next) return;
    const previous = stage();
    const switching = id.startsWith('rose') && current.startsWith('rose');
    const volume = previous?.volume;
    const muted = previous?.muted;
    if (!dialog.open) {
      origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      y = window.scrollY;
    }
    if (!fromHistory) {
      const hash = '#view/' + id;
      if (!dialog.open && !location.hash.startsWith('#view/')) history.pushState({ guidePanel: true }, '', hash);
      else history.replaceState(history.state?.guidePanel ? { guidePanel: true } : null, '', hash);
    }
    stop();
    current = id;
    render(next);
    if (!dialog.open) dialog.showModal();
    box.scrollTop = 0;
    close.focus({ preventScroll: true });
    const movie = stage();
    if (!movie) return;
    if (switching) {
      if (volume !== undefined) movie.volume = volume;
      if (muted !== undefined) movie.muted = muted;
      dialog
        .querySelector<HTMLButtonElement>('[data-screenformat][aria-pressed=true]')
        ?.focus({ preventScroll: true });
    }
    if (!play && switching) {
      movie.preload = 'auto';
      movie.load();
    }
    if (Number.isFinite(time) && time >= 0 && (!fromHistory || time)) movie.currentTime = time;
    if (play)
      void movie.play().catch(() => {
        movie.controls = true;
      });
  }
  function dismiss(target: string | null = null) {
    if (!dialog.open || waiting) return;
    if (history.state?.guidePanel) {
      waiting = true;
      afterClose = target;
      history.back();
      return;
    }
    clear();
    if (location.hash.startsWith('#view/')) history.replaceState(null, '', location.pathname + location.search);
    if (target) location.hash = target;
  }
  function restore() {
    const target = afterClose;
    afterClose = null;
    waiting = false;
    if (location.hash.startsWith('#view/')) {
      show(location.hash.slice(6), 0, false, true);
      return true;
    }
    if (dialog.open) {
      clear();
      if (target) location.hash = target;
      return true;
    }
    return false;
  }
  async function copy(button: HTMLElement) {
    const value = button.dataset.copy;
    if (!value) return;
    const host = dialog.open ? dialog : root;
    const status = host.querySelector<HTMLElement>(':scope > .toast')!;
    try {
      await navigator.clipboard.writeText(value);
      if (signal.aborted) return;
      status.textContent = button.dataset.done || data.film.done;
      button.classList.add('copied-state');
    } catch {
      if (signal.aborted) return;
      status.textContent = data.film.failure;
      host.querySelector('.fallbackcopy')?.remove();
      const field = document.createElement('textarea');
      field.className = 'fallbackcopy';
      field.readOnly = true;
      field.setAttribute('aria-label', data.film.copy);
      field.value = value;
      host.append(field);
      field.focus({ preventScroll: true });
      field.select();
      field.addEventListener('blur', () => field.remove(), { once: true, signal });
    }
    root.querySelectorAll('.toast.show').forEach((el) => el.classList.remove('show'));
    status.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      status.classList.remove('show');
      root.querySelectorAll('.copied-state').forEach((el) => el.classList.remove('copied-state'));
    }, 2200);
  }
  function chooseChapter() {
    const movie = stage();
    if (current !== 'fizz' || !movie) return;
    const at = movie.currentTime;
    const index = chapterTimes.filter((t) => at + 0.03 >= t).length - 1;
    dialog.querySelectorAll('[data-chapter]').forEach((el, i) => {
      if (i === index) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
  }
  dialog.addEventListener('timeupdate', chooseChapter, { signal, capture: true });
  close.addEventListener('click', () => dismiss(), { signal });
  dialog.addEventListener(
    'cancel',
    (e) => {
      e.preventDefault();
      dismiss();
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        dismiss();
    },
    { signal },
  );
  root.addEventListener(
    'click',
    (ev) => {
      if (!(ev.target instanceof Element) || ev.button || ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey)
        return;
      const el = ev.target.closest<HTMLElement>('button,a,summary');
      if (!el) return;
      const d = el.dataset;
      if (d.copy) {
        void copy(el);
        return;
      }
      if (d.screenformat) {
        if (d.screenformat !== current) {
          const video = stage();
          show(d.screenformat, video?.ended ? 0 : video?.currentTime, !video?.paused);
        }
        return;
      }
      if (d.chapter) {
        const video = stage();
        if (!video) return;
        video.currentTime = chapterTimes[Number(d.chapter)];
        void video.play().catch(() => {});
        chooseChapter();
        return;
      }
      if (d.proof) {
        ev.preventDefault();
        show('proof-' + d.proof);
        return;
      }
      if (d.film) {
        show(d.film, Number(d.time || 0));
        return;
      }
      if (d.read) {
        ev.preventDefault();
        show(d.read);
        return;
      }
      if (d.reply) show('answer-' + d.reply);
      else if (d.advert) show('social-' + d.advert);
      else if (d.recipe) show('red-' + d.recipe);
      else if ('starter' in d) {
        ev.preventDefault();
        show('first-plan');
      } else if ('estimate' in d) show('extra-take');
      else if ('prompt' in d || el.id === 'scriptLink') show('prompt');
      else if ('single' in d) show('wind');
      else if ('help' in d) show(d.help === 'advanced' ? 'advanced' : 'help');
      else if ('long' in d) show('youtube');
      else if ('reel' in d) show('reel');
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(toastTimer);
      stop();
    },
    { once: true },
  );
  return { show, dismiss, restore, open: () => dialog.open };
}
