import type { ViewerData } from './Showcase';
import type { attachMovieControls } from './movie-controls';
import type { attachWorkbench } from './workbench';

const paths = ['generate', 'edit', 'images', 'modify', 'audio', 'subtitles'];
const hubAliases: Record<string, string> = {
  help: 'faq',
  examples: 'creative-examples',
  films: 'creative-examples',
  access: 'integrations',
  'main-character': 'creative-examples',
  'the-hat-stays': 'creative-examples',
  'daylight-afterparty': 'creative-examples',
};
const pluginAliases: Record<string, string> = {
  stories: 'examples',
  campaigns: 'examples',
  faq: 'help',
  films: 'examples',
  tutorials: 'setup',
  'stories-panel': 'examples',
  'ad-gallery': 'examples',
  tools: 'first-video',
  models: 'first-video',
};

export function attachTabs(
  root: HTMLElement,
  signal: AbortSignal,
  selector: string,
  select: (i: number, focus: boolean) => void,
  verticalStep = 1,
) {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(selector));
  for (const [i, button] of buttons.entries()) {
    button.addEventListener('click', () => select(i, false), { signal });
    button.addEventListener(
      'keydown',
      (e) => {
        if (button.getAttribute('role') !== 'tab') return;
        const step = matchMedia('(max-width:740px)').matches ? verticalStep : 1;
        const indexes: Record<string, number> = {
          Home: 0,
          End: buttons.length - 1,
          ArrowLeft: i - 1,
          ArrowRight: i + 1,
          ArrowUp: i - step,
          ArrowDown: i + step,
        };
        if (!Object.hasOwn(indexes, e.key)) return;
        e.preventDefault();
        select((indexes[e.key] + buttons.length) % buttons.length, true);
      },
      { signal },
    );
  }
  return buttons;
}

export function selectTab(buttons: HTMLElement[], panels: HTMLElement[], i: number, focus = false) {
  buttons.forEach((button, j) => {
    const panel = panels[j];
    button.tabIndex = i === j ? 0 : -1;
    button.setAttribute('aria-selected', String(i === j));
    panel.inert = i !== j;
    if (i === j) panel.removeAttribute('aria-hidden');
    else panel.setAttribute('aria-hidden', 'true');
  });
  if (focus) buttons[i]?.focus({ preventScroll: true });
}

export function attachNavigation(
  root: HTMLElement,
  data: ViewerData,
  signal: AbortSignal,
  controls: ReturnType<typeof attachMovieControls>,
  bench: ReturnType<typeof attachWorkbench> | null,
) {
  const all = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
  const nav = root.querySelector<HTMLElement>('.localnav')!;
  const directory = data.hub ? root.querySelector<HTMLElement>('#integrations') : null;
  if (directory) root.classList.add('has-directory');
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('.jumplinks a'));
  const regions = links.map((a) => root.querySelector(a.hash)!);
  let frame = 0,
    previous = -1;
  const refresh = () => {
    frame = 0;
    const edge = nav.offsetHeight;
    if (directory) root.classList.toggle('nav-visible', directory.getBoundingClientRect().bottom <= edge + 2);
    let active = 0;
    for (let i = 1; i < regions.length; i++)
      if (regions[i]?.getBoundingClientRect().top <= edge + Math.min(90, innerHeight * 0.15)) active = i;
    if (previous === active) return;
    previous = active;
    links.forEach((link, i) => {
      if (i === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(refresh);
  };
  for (const name of ['scroll', 'resize', 'pageshow'])
    window.addEventListener(name, schedule, { passive: true, signal });
  const observer = new ResizeObserver(schedule);
  observer.observe(nav);
  if (directory) observer.observe(directory);
  const prompts = all('.briefpanel');
  const buttons = attachTabs(
    root,
    signal,
    '[data-choose]',
    (i, focus) => {
      selectTab(buttons, prompts, i, focus);
      history.replaceState(null, '', '#' + buttons[i].dataset.path);
    },
    2,
  );
  const answers = all('.still-answer');
  const compact = matchMedia('(max-width:740px)');
  let selected = 0;
  const questions = attachTabs(root, signal, '[data-question]', (i, focus) => {
    selected = i;
    if (compact.matches) controls.show('answer-' + i);
    else selectTab(questions, answers, i, focus);
  });
  function adaptFaq() {
    const list = root.querySelector('.qa-rows');
    if (!list) return;
    list.setAttribute('role', compact.matches ? 'group' : 'tablist');
    if (compact.matches) list.removeAttribute('aria-orientation');
    else list.setAttribute('aria-orientation', 'vertical');
    questions.forEach((button, i) => {
      button.setAttribute('aria-controls', compact.matches ? 'film' : answers[i].id);
      if (compact.matches) {
        button.removeAttribute('role');
        button.removeAttribute('aria-selected');
        button.tabIndex = 0;
        button.setAttribute('aria-haspopup', 'dialog');
        answers[i].removeAttribute('role');
      } else {
        button.setAttribute('role', 'tab');
        button.removeAttribute('aria-haspopup');
        answers[i].setAttribute('role', 'tabpanel');
      }
    });
    if (!compact.matches) selectTab(questions, answers, selected);
  }
  adaptFaq();
  compact.addEventListener('change', adaptFaq, { signal });
  function follow(id: string, instant: boolean) {
    if (!id || id.startsWith('view/')) return;
    if (id === 'advanced-setup' && !data.hub) {
      controls.show('advanced');
      return;
    }
    if (id === 'real-result' || id === 'claude-video-result') {
      controls.show(id === 'real-result' ? 'proof-chat' : 'proof-claude');
      return;
    }
    if (data.hub && (id === 'first-video' || id === 'assistant-first-request-text')) {
      controls.show('first-plan');
      return;
    }
    const choice = buttons.findIndex((b) => b.dataset.path === id);
    const tool = paths.indexOf(id);
    const aliases = data.hub ? hubAliases : pluginAliases;
    let section = Object.hasOwn(aliases, id) ? aliases[id] : id;
    if (choice >= 0) {
      selectTab(buttons, prompts, choice);
      section = 'first-video';
    } else if (tool >= 0 && bench) {
      bench.pick(tool);
      section = 'tools';
    } else if (tool >= 0 || id === 'reel-title') {
      const key = id === 'reel-title' ? 3 : [0, 3, 1, 2, 2, 2][tool];
      selectTab(
        buttons,
        prompts,
        buttons.findIndex((el) => el.dataset.choose === String(key)),
      );
      section = 'first-video';
    }
    const target = document.getElementById(section);
    if (!target || !root.contains(target)) return;
    target.scrollIntoView({
      block: 'start',
      behavior: instant || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
    });
    schedule();
  }
  root.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        !(event.target instanceof Element)
      )
        return;
      const anchor = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor || !anchor.hash) return;
      event.preventDefault();
      if (controls.open()) {
        controls.dismiss(anchor.hash);
        return;
      }
      if (location.hash !== anchor.hash) history.pushState(null, '', anchor.hash);
      follow(anchor.hash.slice(1), false);
    },
    { signal },
  );
  let lastHash: string | null = null;
  function change() {
    lastHash = location.hash;
    if (!controls.restore()) follow(location.hash.slice(1), true);
  }
  window.addEventListener('popstate', change, { signal });
  window.addEventListener(
    'hashchange',
    () => {
      if (lastHash !== location.hash) change();
      lastHash = null;
    },
    { signal },
  );
  refresh();
  const start = requestAnimationFrame(() => {
    change();
    schedule();
  });
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(start);
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
    { once: true },
  );
}
