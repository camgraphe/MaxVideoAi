import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { NextRequest } from 'next/server';
import { locales } from '../frontend/i18n/locales';
import { toolGuideDiscovery } from '../frontend/lib/seo/tool-guide-discovery';
import { toolPathnames } from '../frontend/i18n/tool-pathnames';
import { englishPathFromLocale, localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { buildMarketingLocaleSwitchHref } from '../frontend/lib/i18n/marketing-locale-switch';
import { resolveLangParamRedirect } from '../frontend/lib/middleware/routing-locale';
import { CREATOR_TOOL_AVAILABILITY } from '../frontend/src/lib/toolbox/creator-availability';
import { publicPageDate } from '../frontend/lib/seo/public-dates';
import { ToolDecision } from '../frontend/src/components/tools/landing/ToolDecision';
import { decisionLinks, type DecisionId } from '../frontend/src/components/tools/landing/tool-decisions';
import { buildToolsCollection } from '../frontend/src/components/tools/landing/tools-collection';
import { toolDirectory, toolSections } from '../frontend/src/components/tools/tool-directory';

const origin = 'https://maxvideoai.com';
const doc = (markup: string) => new JSDOM(markup).window.document;
function assertGuideDate(page: Document, locale: (typeof locales)[number], englishPath: string) {
  const canonical = origin + localizePathFromEnglish(locale, englishPath);
  const day = publicPageDate(englishPath, locale);
  assert.ok(day);
  const dates = page.querySelectorAll('.tool-citation [data-page-update] time');
  assert.equal(dates.length, 1, canonical);
  assert.equal(dates[0].getAttribute('datetime'), day);
  const webpages = [...page.querySelectorAll('script[type="application/ld+json"]')]
    .map(node => JSON.parse(node.textContent!))
    .filter(schema => schema['@type'] === 'WebPage');
  assert.deepEqual(webpages, [{
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url: canonical,
    inLanguage: locale,
    dateModified: day,
  }], canonical);
}

const cssImports = async () => {
  const localRequire = createRequire(import.meta.url);
  const css = localRequire.extensions['.css'];
  localRequire.extensions['.css'] = module => { module.exports = {}; };
  try {
    const { generateMetadata } = await import('../frontend/app/(localized)/[locale]/(marketing)/tools/recast/page');
    const { RecastLandingPage } = await import('../frontend/src/components/tools/character-builder/landing/recast/RecastLandingPage');
    const { ToolGuideGrid } = await import('../frontend/src/components/tools/landing/ToolGuideGrid');
    const { StoryboardLandingPage } = await import('../frontend/src/components/tools/storyboard/landing/StoryboardLandingPage');
    return { generateMetadata, RecastLandingPage, ToolGuideGrid, StoryboardLandingPage };
  } finally {
    if (css) localRequire.extensions['.css'] = css; else delete localRequire.extensions['.css'];
  }
};

test('every public tool switches between all pairs of languages without carrying over the source slug', () => {
  const paths = Object.keys(toolPathnames);
  assert.ok(paths.includes('/tools/video-focus-fix') && paths.includes('/tools/video-restoration') && paths.includes('/tools/recast'));
  for (const en of paths) {
    for (const source of locales) {
      const current = localizePathFromEnglish(source, en);
      assert.equal(englishPathFromLocale(source, current), en);
      for (const target of locales) {
        const path = localizePathFromEnglish(target, en);
        const link = buildMarketingLocaleSwitchHref({ pathname: current, targetLocale: target, search: '?via=guide&nolocale=1', hash: '#section' });
        assert.equal(link, path + '?via=guide&lang=' + target + '#section');
        for (const start of [current, path]) {
          const req = new NextRequest(origin + start + '?via=guide&lang=' + target);
          const redirect = resolveLangParamRedirect(req, start);
          assert.equal(redirect?.status, 307);
          assert.equal(redirect.headers.get('location'), origin + path + '?via=guide');
        }
      }
    }
  }
});

test('the public directory describes the visible cards in the same order and the three languages in static HTML', async () => {
  const { ToolGuideGrid } = await cssImports();
  for (const locale of locales) {
    const collection = buildToolsCollection(locale, 'Test', 'Description');
    const markup = toolSections.map(section => renderToStaticMarkup(React.createElement(ToolGuideGrid, { section, locale }))).join('');
    const cards = [...doc(markup).querySelectorAll('li[data-tool] a')];
    const items = collection.mainEntity.itemListElement;
    assert.equal(items.length, toolDirectory(locale).length);
    assert.equal(cards.length, collection.mainEntity.numberOfItems);
    assert.equal(collection.url, origin + localizePathFromEnglish(locale, '/tools'));
    assert.equal(collection.inLanguage, locale);
    assert.ok(collection.dateModified);
    assert.equal(collection.dateModified, publicPageDate('/tools', locale));
    assert.equal(new Set(items.map(item => item.url)).size, items.length);
    items.forEach((item, index) => {
      assert.equal(item.position, index + 1);
      assert.equal(item.url, origin + cards[index].getAttribute('href'));
      assert.equal(item.name, cards[index].querySelector('h3')?.textContent);
      assert.doesNotMatch(item.url, /\/app\//);
    });
  }
});

test('each worked example has a stable fragment, visible text and a localized next step without JS', () => {
  for (const locale of locales) {
    for (const id of Object.keys(decisionLinks) as DecisionId[]) {
      const { fragment, englishPath, translatedPath } = decisionLinks[id];
      const page = doc(renderToStaticMarkup(React.createElement(ToolDecision, { id, locale })));
      const section = page.getElementById(fragment)!;
      assert.ok(section.querySelector('h2')?.textContent?.endsWith('?'));
      assert.ok(section.querySelector('p')!.textContent!.length > 65);
      assert.equal(section.querySelectorAll('dt').length, 3);
      assert.equal(section.querySelectorAll('dd').length, 3);
      const own = '/tools/' + id;
      const link = section.querySelector('a[href="#' + fragment + '"]');
      assert.equal(link?.getAttribute('data-answer-url'), origin + localizePathFromEnglish(locale, own) + '#' + fragment);
      assertGuideDate(page, locale, own);
      const [path, anchor] = (locale !== 'en' && translatedPath || englishPath).split('#');
      const target = localizePathFromEnglish(locale, path) + (anchor ? '#' + anchor : '');
      assert.equal(section.querySelector('a')?.getAttribute('href'), target);
    }
  }
});

test('an unpublished creator is absent from both comparison links and public directory data', () => {
  const availability = CREATOR_TOOL_AVAILABILITY['video-focus-fix'];
  const released = availability.publicReleased;
  availability.publicReleased = false;
  try {
    assert.doesNotMatch(toolGuideDiscovery(), /video-focus-fix/);
    assert.doesNotMatch(JSON.stringify(buildToolsCollection('fr', 'Test', 'Description')), /corriger-flou-video/);
    const markup = renderToStaticMarkup(React.createElement(ToolDecision, { id: 'video-restoration', locale: 'es' }));
    assert.doesNotMatch(markup, /corregir-desenfoque-video/);
  } finally { availability.publicReleased = released; }
});

test('the public Recast comparison agrees with its localized schema, app link and actual timing limits', async () => {
  const { RecastLandingPage, generateMetadata } = await cssImports();
  for (const locale of locales) {
    const path = localizePathFromEnglish(locale, '/tools/recast');
    const meta = await generateMetadata({ params: Promise.resolve({ locale }) });
    assert.equal(meta.alternates?.canonical, origin + path);
    for (const lang of locales) assert.equal(meta.alternates?.languages?.[lang], origin + localizePathFromEnglish(lang, '/tools/recast'));
    const page = doc(renderToStaticMarkup(React.createElement(RecastLandingPage, { locale })));
    assert.equal(page.querySelector('[data-answer-url]')?.getAttribute('data-answer-url'), origin + path + '#compare-methods');
    const comparison = page.querySelector('section#compare-methods');
    assert.ok(comparison);
    assert.ok(comparison.querySelector('p')?.textContent?.trim());
    assert.equal(comparison.querySelector('table')?.getAttribute('aria-labelledby'), comparison.querySelector('h2')?.id);
    assert.equal(comparison.querySelectorAll('tbody tr').length, 4);
    assert.equal(page.querySelectorAll('#compare-methods').length, 1);
    assertGuideDate(page, locale, '/tools/recast');
    assert.equal(page.querySelectorAll('h1').length, 1);
    assert.equal(page.querySelector('input:checked')?.getAttribute('value'), 'match');
    assert.equal(page.querySelector('[data-analytics-tool-name="recast"]')?.getAttribute('href'), '/app/tools/character-builder?mode=recast&take=match&lang=' + locale);
    const rows = page.querySelectorAll('tbody tr');
    assert.equal(rows.length, 4);
    assert.match(rows[1].querySelector('td')!.textContent!, /45/);
    assert.match(rows[1].querySelectorAll('td')[1].textContent!, /30.*15.*30/);
    const json = [...page.querySelectorAll('script[type="application/ld+json"]')].map(e => JSON.parse(e.textContent!));
    assert.deepEqual(json.map(item => item['@type']), ['BreadcrumbList', 'Service', 'HowTo', 'WebPage']);
    assert.equal(json[1].url, meta.alternates?.canonical);
    for (const step of json[2].step) assert.ok(page.getElementById(new URL(step.url).hash.slice(1))?.textContent?.includes(step.text));
  }
});

test('the public storyboard has six clean frames, an independent timeline and two new four-shot boards with local prompts', async () => {
  const { StoryboardLandingPage } = await cssImports();
  for (const locale of locales) {
    const page = doc(renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, {
      value: { ...imageConfigDefault, remotePatterns: [{ protocol: 'https', hostname: 'media.maxvideoai.com' }] },
    }, React.createElement(StoryboardLandingPage, { locale }))));
    assert.equal(page.querySelectorAll('h1').length, 1);
    const art = page.querySelector('figure')!;
    assert.equal(page.querySelector('h1')!.textContent, locale === 'en' ? 'AI Storyboard Maker' : 'Storyboard Maker');
    assert.match(page.querySelector('section img')!.getAttribute('src')!, /tide-01/);
    const shots = [...art.querySelectorAll('[data-storyboard-shots] button[aria-pressed]')];
    assert.equal(shots.length, 6);
    assert.equal(art.querySelectorAll('[data-cut-editor] [role=slider]').length, 5);
    assert.equal(art.querySelectorAll('[data-cut-editor] input[type=range]').length, 1);
    const prompt = page.querySelector('#video-prompt pre')?.textContent!;
    assert.ok(prompt && !prompt.includes('undefined'));
    const times = ['0–2 s', '2–3.5 s', '3.5–5 s', '5–6.5 s', '6.5–8 s', '8–10 s'];
    shots.forEach((button, i) => {
      const thumbnail = button.querySelector('img')!;
      for (const attr of ['src', 'srcset']) {
        assert.match(thumbnail.getAttribute(attr)!, /high-tide-v3-6-landscape\.webp/);
      }
      assert.equal(button.querySelector('img')!.parentElement?.textContent, '');
      assert.equal(button.textContent?.includes(times[i]), false);
      assert.ok(button.getAttribute('aria-label')?.includes(times[i]));
      const thumb = button.querySelector('img')!;
      assert.equal(thumb.getAttribute('width'), '1536');
      assert.equal(thumb.getAttribute('height'), '1296');
      assert.equal(thumb.style.left, `${-100 * (i % 2)}%`);
      assert.equal(thumb.style.top, `${-100 * Math.floor(i / 2)}%`);
      assert.ok(prompt.includes(`[${times[i]} · panel ${i + 1}, row ${1 + Math.floor(i / 2)} col ${1 + i % 2}] Shot ${i + 1}.`));
    });
    const film = page.getElementById('storyboard-45-seconds')!;
    assert.match(film.textContent!, /18/);
    const beats = [...film.querySelectorAll('li')];
    assert.deepEqual(beats.map(row => row.querySelector('strong')?.textContent), ['0–15 s','15–30 s','30–45 s']);
    assert.ok(beats.every(row => row.querySelector('img')?.getAttribute('loading') === 'lazy'));
    assert.deepEqual(beats.map(row => new URL(row.querySelector('img')!.getAttribute('src')!, 'https://maxvideoai.com').searchParams.get('url')),
      ['rescue','key','gate'].map(part => '/assets/tools/atelier-v1/high-tide-v3-6-landscape-' + part + '.webp'));
    const filmLink = '/app/tools/storyboard?example=high-tide&revision=rescue&film=45&lang=' + locale;
    assert.equal(film.querySelector('a')?.getAttribute('href'), filmLink);
    assert.deepEqual(beats.map(row => row.querySelector('a')?.getAttribute('href')),
      [1,2,3].map(n => filmLink + '&board=' + n));
    assert.doesNotMatch(page.body.textContent!, /In Shots,|Dans Plans,|En Planos,|separately generated HD|4 shots for 6 seconds/);
    const second = page.getElementById('continue-storyboard')!;
    assert.equal(page.querySelector('a[href="#continue-storyboard"]')?.getAttribute('href'), '#continue-storyboard');
    const sheets = [...second.querySelectorAll('figure')];
    assert.equal(sheets.length, 2);
    sheets.forEach((sheet, i) => {
      assert.equal(sheet.querySelector('img')?.getAttribute('loading'), 'lazy');
      assert.match(sheet.querySelector('img')!.getAttribute('src')!, i ? /draw-reveal/ : /draw-standoff/);
      const panels = [...sheet.querySelectorAll('[role=group] button')];
      assert.equal(panels.length, 4);
      assert.ok(panels.every(p => p.textContent === ''));
      assert.match(panels[0].getAttribute('aria-label')!, i ? /6–7\.5 s/ : /0–1\.5 s/);
      const boardPrompt = sheet.querySelector('pre')!.textContent!;
      assert.match(boardPrompt, /0–1\.5 s · panel 1, row 1 col 1/);
      assert.match(boardPrompt, /4\.5–6 s · panel 4, row 2 col 2/);
      if (i) assert.match(boardPrompt, /Hold still|Ne bougez plus|No te muevas/);
    });
    assert.equal(page.querySelector('#storyboard-to-video [data-answer-url]')?.getAttribute('data-answer-url'),
      origin + localizePathFromEnglish(locale, '/tools/storyboard') + '#storyboard-to-video');
    const labels = JSON.parse(readFileSync(new URL('../frontend/messages/' + locale + '.json', import.meta.url), 'utf8')).workspace.storyboard;
    const pricing = page.getElementById('storyboard-pricing')!;
    assert.equal(pricing.querySelector('[data-answer-url]')?.getAttribute('data-answer-url'),
      origin + localizePathFromEnglish(locale, '/tools/storyboard') + '#storyboard-pricing');
    assert.equal(pricing.querySelector('a[data-analytics-cta-location]')?.getAttribute('href'),
      '/app/tools/storyboard?lang=' + locale);
    assert.ok(pricing.textContent!.includes(labels.createPair));
    assert.match(pricing.textContent!, /3.*\+.*5/);
    assert.doesNotMatch(pricing.textContent!, /\$|€|USD/, 'the exact quote belongs to the editor');
    for (const key of ['miloReviewPlan', 'toCreate', 'clearSelection', 'boards', 'saveScript', 'longerStory']) {
      assert.ok(page.body.textContent!.includes(labels[key]), locale + ' guide must use the current ' + key + ' label');
    }
    assertGuideDate(page, locale, '/tools/storyboard');
    assert.equal(page.querySelectorAll('#examples article a[href^="/video/"] img[loading="lazy"]').length, 3);
    assert.ok(page.querySelector('#video-prompt a[href="/app/tools/storyboard?example=high-tide&lang=' + locale + '"]'));
    assert.match(page.body.textContent!, /Milo/);
    assert.match(page.body.textContent!, /25 se/);
    const json = [...page.querySelectorAll('script[type="application/ld+json"]')].map(e => JSON.parse(e.textContent!));
    assert.deepEqual(json.map(item => item['@type']), ['BreadcrumbList', 'Service', 'HowTo', 'WebPage']);
    assert.equal(json[1].url, origin + localizePathFromEnglish(locale, '/tools/storyboard'));
    assert.ok(page.body.textContent!.includes(json[1].description));
    assert.equal(json[2].step.length, 3);
    assert.match(json[2].step[0].name, /Milo/);
    assert.ok(json[2].step[1].text.includes(labels.miloReviewPlan));
    assert.ok(json[2].step[2].text.includes(labels.toCreate));
    for (const step of json[2].step) assert.ok(page.getElementById(new URL(step.url).hash.slice(1))?.textContent?.includes(step.text));
  }
});

test('assistant discovery lists each public English tool guide once and only canonical pages', () => {
  const links = [...toolGuideDiscovery().matchAll(/\]\(([^)]+)\)/g)].map(([, link]) => link);
  const routes = [...Object.keys(toolPathnames), '/tools/video-background-changer'];
  assert.deepEqual(links.sort(), routes.map(path => origin + path).sort());
});

test('the scene replacement tutorial exposes the steps and anchors a reader sees in the English guide', async () => {
  const localRequire = createRequire(import.meta.url);
  const css = localRequire.extensions['.css'];
  localRequire.extensions['.css'] = module => { module.exports = {}; };
  try {
    const { default: SceneGuide } = await import('../frontend/app/tools/video-background-changer/page');
    const host: { React?: typeof React } = globalThis;
    const previous = host.React;
    let page: Document;
    try {
      host.React = React;
      page = doc(renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, {
        value: { ...imageConfigDefault, remotePatterns: [{ protocol: 'https', hostname: 'media.maxvideoai.com' }] },
      }, React.createElement(SceneGuide))));
    } finally {
      if (previous) host.React = previous; else delete host.React;
    }
    const scripts = [...page.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent!));
    const steps = scripts.find(schema => schema['@type'] === 'HowTo').step;
    const crumbs = scripts.find(schema => schema['@type'] === 'BreadcrumbList').itemListElement;
    assert.equal(crumbs[2].item, origin + '/tools/video-background-changer');
    assertGuideDate(page, 'en', '/tools/video-background-changer');
    assert.equal(page.querySelector('[data-answer-url]')?.getAttribute('data-answer-url'), crumbs[2].item + '#how-it-works');
    assert.equal(steps.length, 3);
    for (const [index, item] of steps.entries()) {
      const id = 'step-' + (index + 1);
      const step = page.getElementById(id)!;
      assert.equal(item.url, crumbs[2].item + '#' + id);
      assert.equal(item.name, step.querySelector('h3')?.textContent);
      assert.equal(item.text, step.querySelector('p')?.textContent);
    }
    assert.ok(page.querySelector('a[href="/tools/background-removal"]'));
  } finally {
    if (css) localRequire.extensions['.css'] = css; else delete localRequire.extensions['.css'];
  }
});
