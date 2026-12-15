import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { bundleClientFlow } from './helpers/client-flow-dom';

const home = 'app/(localized)/[locale]/(marketing)/(home)/_components/cinema';

// Keep the actual client owners, links and responsive styles. Resolve the two
// media clocks independently so a cold request can finish in either order.
const fixture = `
  import React, { useEffect } from 'react';
  import { createRoot } from 'react-dom/client';
  import { ModelOrbit } from './${home}/ModelOrbit.client';
  import { MotionPair } from './${home}/MotionPair.client';
  import { motionClips } from './${home}/motion-clips';
  import { ToolGuides } from './src/components/tools/landing/ToolGuides.client';

  window.addEventListener('hold-video', event => {
    const slow = event.detail;
    const items = document.querySelectorAll('#bring-your-video video');
    items.forEach((v, index) => {
      const video = v as HTMLVideoElement;
      let ready = index !== slow;
      let release = () => {};
      const loading = new Promise<void>(resolve => { release = resolve; });
      video.setAttribute('data-playing', 'no');
      video.addEventListener('decoded', () => { ready = true; release(); }, { once: true });
      Object.defineProperties(video, {
        paused: { configurable: true, get: () => video.dataset.playing !== 'yes' },
        readyState: { configurable: true, get: () => ready ? 4 : 0 },
        currentTime: { configurable: true, writable: true, value: 0 },
        play: { configurable: true, value: () => {
          video.dataset.playing = 'yes';
          return ready ? Promise.resolve() : loading;
        }},
        pause: { configurable: true, value: () => { video.dataset.playing = 'no'; }},
      });
    });
  });

  function Example() {
    useEffect(() => { document.body.dataset.mounted = 'yes'; }, []);
    return <>
      <div style={{width:460}}>
        <ModelOrbit label="Models">
          {[30, 47, 86].map(left => (
            <a key={left} href={'#model-' + left} className="mv-satellite" style={{left:left+'%',top:'50%','--tilt':'0deg'}}>
              <span className="mv-logo-face">{left}</span>
              <span className="mv-logo-name">{'Model ' + left}</span>
            </a>
          ))}
        </ModelOrbit>
      </div>
      <ToolGuides label="Tool guides" close="Close" all="All" allHref="/tools" inPage={false}
        entries={[{href:'/tools/angle', title:'Camera angle', current:false, source:'/angle.webp'}]} />
      <MotionPair locale="en" clips={motionClips} />
    </>;
  }
  createRoot(document.getElementById('root')).render(<Example />);
`;

const clientStubs = {
  '@/i18n/navigation': 'export const Link = ({prefetch,...props}) => <a {...props} />;',
  'next/image': 'export default function Image(props) { return <img {...props} /> }',
};

test('Home keeps the hover targets, guide dialog and both Motion Transfer clocks usable', async t => {
  const script = await bundleClientFlow(fixture, clientStubs);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(5000);
    await page.route('**/*', route => route.abort());
    await page.setContent('<main id="root" class="marketing-site"></main>');
    await page.addStyleTag({ content: await readFile('frontend/' + home + '/comparison.css', 'utf8') });
    await page.addStyleTag({ content: '#bring-your-video video, #bring-your-video img {width:48px;height:48px}' });
    await page.addScriptTag({ content: script });
    await page.waitForSelector('body[data-mounted]');

    await t.test('neighbouring marks grow and settle without moving the links, including when motion preferences change', async () => {
      const first = page.locator('.mv-satellite').first();
      const bounds = await first.boundingBox();
      assert.ok(bounds);
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.waitForFunction(() => {
        const a = document.querySelector<HTMLElement>('.mv-satellite')!;
        return a.querySelector('span')!.getBoundingClientRect().width > a.offsetWidth * 1.56;
      });
      const scales = await page.locator('.mv-satellite').evaluateAll(items =>
        items.map(a => Number((a as HTMLElement).style.getPropertyValue('--zoom'))));
      assert.ok(scales[0] > scales[1] && scales[1] > 1 && scales[2] === 1);
      assert.deepEqual(await first.boundingBox(), bounds);
      assert.equal(await first.getAttribute('href'), '#model-30');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => !document.querySelector<HTMLElement>('.mv-satellite')!.style.getPropertyValue('--zoom'));
      const face = await first.locator('.mv-logo-face').boundingBox();
      assert.ok(face && Math.abs(face.width - bounds.width) < 1);
      await page.mouse.move(800, 200);
      await page.keyboard.press('Tab');
      assert.ok(await first.evaluate(el => el === document.activeElement));
      assert.equal(await first.locator('.mv-logo-name').evaluate(el => getComputedStyle(el).opacity), '1');
    });

    await t.test('the menu exposes links before opening, then loads its pictures and returns focus on Escape', async () => {
      const trigger = page.getByRole('button', { name: 'Tool guides' });
      const dialog = page.locator('#tool-guides');
      assert.equal(await dialog.locator('nav a').getAttribute('href'), '/tools/angle');
      assert.equal(await dialog.locator('img').count(), 0);
      await trigger.press('Enter');
      await dialog.waitFor({ state: 'visible' });
      await dialog.locator('img').waitFor({ state: 'attached' });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(await trigger.evaluate(el => el === document.activeElement));
    });

    await t.test('play holds both posters, starts together and cannot resume after a cancelled attempt', async () => {
      const pair = page.locator('#bring-your-video');
      assert.equal(await pair.locator('details').count(), 0);
      assert.equal(await pair.locator('a[href="/app/tools/motion-transfer"]').count(), 1);
      const button = pair.locator('button');
      const videos = pair.locator('video');
      for (const clip of await videos.evaluateAll(items => items.map(el => el.getAttribute('src')))) {
        assert.match(clip ?? '', /^\/assets\/model-examples\/seedance-2-5-flash\/[a-f0-9]{64}\.mp4$/);
      }
      assert.deepEqual(await videos.evaluateAll(items => items.map(el => (el as HTMLVideoElement).preload)), ['none', 'none']);
      for (const slow of [1, 0]) {
        await page.evaluate(index => window.dispatchEvent(new CustomEvent('hold-video', { detail: index })), slow);
        await button.click();
        await pair.locator('video[data-playing="yes"]').waitFor({ state: 'attached' });
        assert.equal(await pair.locator('img').count(), 2);
        assert.equal(await videos.nth(1 - slow).getAttribute('data-playing'), 'no');
        if (slow === 1) await button.click();
        await videos.nth(slow).evaluate(media => media.dispatchEvent(new Event('decoded')));
        if (slow === 1) {
          assert.equal(await pair.locator('video[data-playing="yes"]').count(), 0);
          assert.equal(await pair.locator('img').count(), 2);
        } else {
          await pair.locator('img').first().waitFor({ state: 'detached' });
          assert.equal(await pair.locator('video[data-playing="yes"]').count(), 2);
          await button.click();
          assert.equal(await pair.locator('video[data-playing="yes"]').count(), 0);
        }
      }
    });
  } finally {
    await browser.close();
  }
});

test('the mobile film sits behind the full hero copy without swallowing the action or chapter links', async t => {
  const script = await bundleClientFlow(`
    import { renderToStaticMarkup } from 'react-dom/server';
    import { CinemaHero } from './${home}/CinemaHero';
    const pending = new Promise(() => {});
    window.showHero = (locale, playing) => {
      window.playing = playing;
      document.documentElement.lang = locale;
      document.querySelector('main').innerHTML = renderToStaticMarkup(
        <CinemaHero locale={locale} preview={null} prices={() => pending} />
      );
    };
  `, {
    ...clientStubs,
    '@/components/marketing/home/useHeroVideoPlayback':
      `export const useHeroVideoPlayback = films => ({
        selected: films[0], isPlaying: window.playing, isFrameReady: window.playing,
        shouldLoadVideo: window.playing, playbackAttempt: window.playing && { id: 1, rendition: { src: '/mobile.mp4' } },
      });`,
  });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  await page.route('**/*', route => route.abort());
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
    <style>*{box-sizing:border-box}body{margin:0;font:16px system-ui}button{font:inherit;border:0;padding:0}</style>
    <div class="marketing-site"><header style="height:65px"></header><main class="mv-home"></main></div>`);
  await page.addStyleTag({ content: await readFile('frontend/' + home + '/cinema.css', 'utf8') });
  await page.addScriptTag({ content: script });
  for (const width of [320, 390, 767]) {
    await page.setViewportSize({ width, height: 844 });
    for (const language of ['en', 'fr', 'es']) {
      const layout = await page.evaluate(locale => {
        (window as any).showHero(locale, false);
        const initialVideo = !!document.querySelector('.mv-film video');
        const text = document.querySelector<HTMLElement>('.mv-intro')!.innerText;
        const left = document.querySelector('.mv-film-actions a')!.getBoundingClientRect().x;
        (window as any).showHero(locale, true);
        const intro = document.querySelector<HTMLElement>('.mv-intro')!;
        const watch = document.querySelector('.mv-film-actions a')!.getBoundingClientRect();
        const film = document.querySelector('.mv-film')!.getBoundingClientRect();
        const kicker = document.querySelector('.mv-kicker')!.getBoundingClientRect();
        const links = document.querySelector('.mv-actions')!.getBoundingClientRect();
        const actions = document.querySelectorAll('.mv-hero a, .mv-hero button');
        return {
          overImage: film.top <= kicker.top && film.bottom >= links.bottom,
          plays: document.elementFromPoint(innerWidth - 8, 150)?.matches('.mv-film-actions button'),
          chapters: document.querySelectorAll('.mv-reel button').length,
          reachable: [...actions].every(el => {
            const b = el.getBoundingClientRect();
            const target = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            return b.left >= 0 && b.right <= innerWidth && el.contains(target);
          }),
          initialVideo,
          stable: left === watch.x && intro.innerText === text,
          visible: !!document.querySelector('.mv-film video') && [...intro.querySelectorAll('p, h1, a')].every(el =>
            el.checkVisibility({ opacityProperty: true, visibilityProperty: true })),
          aboveFilm: Number(getComputedStyle(intro).zIndex) > Number(getComputedStyle(document.querySelector('.mv-film')!).zIndex),
        };
      }, language);
      assert.deepEqual(layout, {
        overImage: true, plays: true, chapters: 5, reachable: true,
        initialVideo: false, stable: true, visible: true, aboveFilm: true,
      },
        `${language} at ${width}px`);
    }
  }
});

test('the hero reserves the same place for a pending, exact or unavailable five-second estimate', async () => {
  const script = await bundleClientFlow(`
    import { createRoot } from 'react-dom/client';
    import { flushSync } from 'react-dom';
    import { HeroQuote } from './${home}/CinemaHero';
    import { HeroPlayer } from './${home}/HeroPlayer.client';
    import { buildReel } from './${home}/reel';
    import { heroCopy } from './${home}/locale';
    const root = createRoot(document.querySelector('main'));
    window.showEstimate = (locale, amount) => {
      document.documentElement.lang = locale;
      const films = buildReel(locale, null);
      const price = amount === undefined ? undefined : { amount, sample: false };
      const quotes = films.map(film => <HeroQuote key={film.id} film={film} locale={locale} price={price} />);
      flushSync(() => root.render(<HeroPlayer films={films} quotes={quotes} copy={heroCopy(locale)} />));
    };
  `, {
    ...clientStubs,
    '@/components/marketing/home/useHeroVideoPlayback':
      'export const useHeroVideoPlayback = films => ({ selected: films[0], selectedIndex: 0 });',
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.route('**/*', route => route.abort());
    await page.setContent('<main class="mv-home"></main>');
    await page.addStyleTag({ content: '*{box-sizing:border-box}body{margin:0;font:16px system-ui}button{font:inherit;border:0;padding:0}' });
    await page.addStyleTag({ content: await readFile('frontend/' + home + '/cinema.css', 'utf8') });
    await page.addScriptTag({ content: script });
    // Exercise both the UI font and a wide fallback, especially at the tablet boundary.
    for (const width of [320, 390, 767, 768, 780, 899, 900, 1079, 1080, 1240]) {
      await page.setViewportSize({ width, height: 850 });
      for (const font of ['system-ui', 'Verdana, "DejaVu Sans", sans-serif']) {
        await page.evaluate(family => { document.body.style.fontFamily = family; }, font);
        for (const [locale, amount] of [['en', '$0.64'], ['fr', '0,64 $US'], ['es', 'USD 0.64']]) {
          const [pending, priced, unavailable] = await page.evaluate(({ locale, amount }) =>
            [undefined, amount, null].map(value => {
              (window as any).showEstimate(locale, value);
              const box = document.querySelector('.mv-estimate')!.getBoundingClientRect();
              const link = document.querySelector('.mv-quote')!;
              return {
                left: box.left, height: box.height,
                label: link.querySelector('strong')!.textContent,
                lines: link.querySelector('strong')!.getClientRects().length,
                overflow: link.scrollWidth - link.clientWidth,
                fallback: link.hasAttribute('data-unavailable'),
              };
            }), { locale, amount });
          assert.equal(pending.label, '…');
          assert.equal(priced.label, amount);
          assert.equal(priced.fallback, false);
          assert.equal(unavailable.fallback, true);
          for (const shown of [priced, unavailable]) {
            assert.ok(Math.abs(shown.left - pending.left) < 1, `${locale} at ${width}px shifted horizontally`);
            assert.ok(Math.abs(shown.height - pending.height) < 1, `${locale} at ${width}px, ${font} changed height`);
            assert.equal(shown.lines, 1, `${locale} at ${width}px, ${font} wrapped the quote`);
            assert.ok(shown.overflow <= 1, `${locale} at ${width}px, ${font} overflowed`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
});

test('The expanded film keeps its neighbours reachable and each task exposes its actual input', async () => {
  const script = await bundleClientFlow(`
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { Triptych } from './${home}/Triptych.client';
    import { Gallery } from './${home}/Gallery.client';
    import { buildStories } from './${home}/stories';
    const stories = buildStories('fr','http://127.0.0.1:42000');
    createRoot(document.getElementById('root')).render(<main className="mv-home">
      <Triptych locale="fr" />
      <Gallery locale="fr" stories={stories} featured={null} families={null} />
    </main>);
  `, { ...clientStubs, '@/lib/i18n/marketing-locale-switch': 'export const localizeMarketingHref = url => url;' });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1039, height: 930 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    const media: string[] = [];
    await page.route('**/*', route => {
      if (route.request().resourceType() === 'media') media.push(route.request().url());
      return route.abort();
    });
    await page.setContent('<div id="root" class="marketing-site"></div>');
    for (const file of ['scenes', 'gallery']) {
      await page.addStyleTag({ content: await readFile('frontend/' + home + '/' + file + '.css', 'utf8') });
    }
    await page.addScriptTag({ content: script });
    const cuts = page.locator('.mv-cut h3 button');
    const orientation = () => cuts.evaluateAll(buttons => buttons.map(btn => getComputedStyle(btn.querySelector('span')!).writingMode));
    for (const index of [0, 1, 2]) {
      await cuts.nth(index).click();
      assert.deepEqual(await orientation(), [0, 1, 2].map(i => i === index ? 'horizontal-tb' : 'vertical-rl'));
      assert.equal(await page.locator('.mv-cut video').count(), 1);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual(await orientation(), Array(3).fill('horizontal-tb'));
    await cuts.nth(2).click();
    assert.equal(await page.locator('.mv-cut video').count(), 0);

    const tabs = page.locator('.mv-tasks button');
    for (const [index, key] of ['references', 'image'].entries()) {
      await tabs.nth(index).click();
      const stage = page.locator('#start-' + key + ' .mv-scene');
      const openers = stage.locator('.mv-inputs button');
      assert.equal(await openers.count(), 2);
      const dialog = stage.locator('dialog');
      const src = (index: number) => openers.nth(index).locator('img').getAttribute('src');
      assert.notEqual(await src(0), await src(1));
      await openers.first().click();
      assert.equal(await dialog.locator('figure img').getAttribute('src'), await src(0));
      await page.keyboard.press('ArrowRight');
      assert.equal(await dialog.locator('figure img').getAttribute('src'), await src(1));
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.waitForFunction(button => button === document.activeElement, await openers.first().elementHandle());
    }
    await tabs.nth(2).click();
    const prompt = page.locator('#start-text .mv-scene .mv-prompt');
    assert.match(await prompt.innerText(), /A mischievous giant/);
    assert.ok((await prompt.getAttribute('href'))?.endsWith('/video/seedance-2-5-california-pop-cursor-ad#example-reader-prompt-title'));
    await tabs.nth(3).click();
    const stage = page.locator('#start-video');
    assert.equal(await stage.locator('video').count(), 1);
    assert.equal(await stage.locator('video').getAttribute('preload'), 'none');
    assert.ok((await stage.locator('h3 a').getAttribute('href'))?.endsWith('/video/magi-2-boutonniere-vesper'));
    assert.equal(await stage.locator('.mv-character button').count(), 1);
    const split = stage.locator('.mv-wipe input');
    for (const [key, expected] of [['Home', '0'], ['End', '100']]) {
      await split.press(key);
      assert.equal(await split.inputValue(), expected);
      assert.equal(await stage.locator('.mv-scene').evaluate(e => getComputedStyle(e).getPropertyValue('--cut').trim()), expected + '%');
    }
    assert.deepEqual(media, [], 'inspecting the posters and prompt must not request the video');
  } finally { await browser.close(); }
});
