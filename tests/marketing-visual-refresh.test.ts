import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { NextIntlClientProvider } from 'next-intl';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BestForCreatePaths } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_components/BestForCreatePaths';
import { CreatorLandingView } from '../frontend/src/components/tools/creator-marketing/CreatorLandingView';
import { RelatedGuidesCard, CompareCard } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_components/BestForSidebarCards';
import { DETAIL_COPY } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-config';
import { chapters } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/_components/guide-chapters';
import { MiloPromptStudy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-prompt-generator/_components/MiloPromptStudy';
import { magiWatchExample } from '../frontend/config/magi-watch-example';
import { ExtensionControls } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/ExtensionControls';
import { PublicScenes } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/PublicScenes';
import { motionClips } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/motion-clips';
import { IntegrationPageView } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_components/IntegrationPageView';
import { getIntegrationCopy } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_lib/integration-copy';
import { getMcpCompatibilityEvidence } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-compatibility';
import { PricingQuickStart } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_components/PricingQuickStart';
import { buildPricingHubData, buildVideoHighlights } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/pricingHubData';
import { StudioMarketingPage } from '../frontend/app/(localized)/[locale]/(marketing)/studio/_components/StudioMarketingPage';
import { getStudioMarketingCopy } from '../frontend/app/(localized)/[locale]/(marketing)/studio/_lib/studio-marketing-copy';
import { modelCover } from '../frontend/components/marketing/model-cover';
import { CINEMA_EXAMPLE_FAMILIES } from '../frontend/lib/examples/familyOrder';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { getMcpClientActionConfig } from '../frontend/lib/mcp-integration-registry';
import { toolProof } from '../frontend/src/components/tools/landing/tool-proof';
import { ToolProof } from '../frontend/src/components/tools/landing/ToolProof.client';
import { ToolGuideMenu } from '../frontend/src/components/tools/landing/ToolGuideMenu';
import { buildCreatorToolMetadata } from '../frontend/src/components/tools/creator-marketing/creator-marketing-routing';
import { getCreatorGuideCopy } from '../frontend/src/components/tools/creator-marketing/creator-guide-intros';
import { getToolArtwork } from '../frontend/src/components/tools/toolbox-art';
import { getReleasedCreatorToolIds } from '../frontend/src/lib/toolbox/creator-availability';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const languages = ['en', 'fr', 'es'] as const;
const element = React.createElement;
const documentFor = (el: React.ReactElement) => JSDOM.fragment(renderToStaticMarkup(el));

function assertPublicCover(src: string | undefined) {
  assert.ok(src);
  assert.match(src, /^\/(?:assets|hero|images|media)\//);
  assert.ok(existsSync(join('frontend/public', src)), src);
}

function withPublicPages(version: string, run: () => void) {
  const name = 'MAXVIDEOAI_PUBLIC_PAGES';
  const previous = process.env[name];
  process.env[name] = version;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
}

test('Tool guides are linked on first render, honor the local route and defer all menu thumbnails', () => {
  const tools = ['storyboard', 'character-builder', 'recast', 'angle', 'video-restoration', 'upscale', 'background-removal', ...getReleasedCreatorToolIds()];
  for (const id of tools) assertPublicCover(getToolArtwork(id));
  for (const locale of languages) {
    const destination = (id: string) => localizePathFromEnglish(locale, `/tools/${id}`);
    const menu = documentFor(element(ToolGuideMenu, { locale }));
    assert.equal(menu.querySelector('[aria-current]'), null);
    assert.ok(menu.querySelector('.mv-guide-launch[aria-haspopup="dialog"][aria-controls="tool-guides"]'));
    assert.equal(menu.querySelector('dialog img'), null);
    assert.deepEqual(
      Array.from(menu.querySelectorAll('dialog nav a'), a => a.getAttribute('href')).sort(),
      tools.map(destination).sort()
    );
    assert.equal(menu.querySelector('.mv-guide-more')?.getAttribute('href'), localizePathFromEnglish(locale, '/tools'));
    const active = 'video-focus-fix';
    const guide = documentFor(element(ToolGuideMenu, { locale, active }));
    assert.equal(guide.querySelectorAll('[aria-current="page"]').length, 1);
    assert.equal(guide.querySelector('[aria-current="page"]')?.getAttribute('href'), destination(active));
    assert.ok(guide.querySelector('button.tool-guide-picker'));
  }
});

test('The public tool picker starts with one comparison and links to the matching guide in each language', () => {
  for (const locale of languages) {
    const proof = toolProof(locale);
    const doc = documentFor(element(ToolProof, { proof }));
    assert.deepEqual(proof.pairs.map(row => row.id), ['angle', 'product-photo-editor', 'product-video-editor']);
    assert.equal(doc.querySelectorAll('button[aria-pressed]').length, proof.pairs.length);
    assert.equal(doc.querySelectorAll('button[aria-pressed=true]').length, 1);
    assert.equal(doc.querySelectorAll('img').length, 2);
    assert.equal(doc.querySelector('figcaption a')?.getAttribute('href'), proof.pairs[0].href);
    assert.equal(doc.querySelector('video, audio'), null);
    for (const row of proof.pairs) {
      assertPublicCover(row.before);
      assertPublicCover(row.after);
      assert.notEqual(row.before, row.after);
      assert.equal(row.href, localizePathFromEnglish(locale, '/tools/' + row.id));
      assert.ok(row.altBefore && row.altAfter && row.action);
    }
    const hub = documentFor(element(ToolGuideMenu, { locale, onHub: true }));
    assert.ok(hub.querySelector('button.tool-guide-picker'));
    assert.equal(hub.querySelector('.mv-guide-more')?.getAttribute('href'), '#workshops');
  }
});

test('The featured creator guides keep their canonical, localized descriptions and full-resolution artwork', () => {
  withPublicPages('v3', () => {
    for (const id of getReleasedCreatorToolIds()) {
      const titles = new Set<string>();
      for (const locale of languages) {
        const meta = buildCreatorToolMetadata(id, locale);
        const copy = getCreatorGuideCopy(locale, id, true);
        const canonical = new URL(String(meta.alternates?.canonical));
        const social = meta.openGraph?.images;
        assert.equal(canonical.pathname, localizePathFromEnglish(locale, `/tools/${id}`));
        assert.ok(copy.title && copy.intro && copy.description);
        assert.ok(Array.isArray(social) && social.length > 0);
        const image = social[0];
        const src = new URL(image.url).pathname;
        assert.equal(src, `/assets/tools/creator-art/${id}-1536.webp`);
        assert.deepEqual([image.width, image.height], [1536, 1024]);
        assert.ok(image.alt);
        assertPublicCover(src);
        titles.add(copy.searchTitle);
      }
      assert.equal(titles.size, 3, id);
    }
  });
});

test('The extension has two selectable chapters and a persistent cut before, at and after the edit', () => {
  const extension = { join: 86 / 24, added: 7 };
  const total = extension.join + extension.added;
  const noop = () => {};
  for (const locale of languages) {
    for (const [time, active, value] of [[0, 0, 0], [extension.join, 1, extension.join], [total + .2, 1, total]]) {
      const doc = documentFor(element(ExtensionControls, {
        locale, time, extension, playing: false, muted: true, label: 'Play', audio: 'Audio',
        toggle: noop, toggleMute: noop, seek: noop,
      }));
      const chapters = doc.querySelectorAll('.mv-chapters button');
      assert.equal(chapters.length, 2);
      assert.equal(doc.querySelectorAll('[aria-current="step"]').length, 1);
      assert.equal(chapters[active].getAttribute('aria-current'), 'step');
      assert.ok(chapters[1].textContent?.includes('+7 s'));
      const range = doc.querySelector('input[type="range"]')!;
      assert.equal(Number(range.getAttribute('max')), total);
      assert.equal(Number(range.getAttribute('value')), value);
      assert.ok(range.getAttribute('aria-valuetext')?.includes(chapters[active].textContent!));
      assert.equal(doc.querySelector('.mv-timeline small')?.textContent, locale === 'en' ? '3.6 s' : '3,6 s');
      assert.ok(doc.querySelector('.mv-extension')?.getAttribute('style')?.includes(String(extension.join / total)));
    }
  }
});

test('The promoted model families have real public covers, and unsupported engines have no borrowed film', () => {
  assert.deepEqual(CINEMA_EXAMPLE_FAMILIES.slice(0, 5), ['magi', 'seedance', 'happywan', 'wan', 'kling']);
  const sources = ['magi-2', 'seedance-2-5', 'happywan', 'wan-3', 'kling-v4'].map(modelCover);
  for (const src of sources) assertPublicCover(src);
  assert.equal(new Set(sources).size, sources.length);
  assert.equal(modelCover('unknown'), undefined);
});

test('The dark listing, ready-to-use prompts and ads are scoped to active ChatGPT creation', () => {
  const evidence = getMcpCompatibilityEvidence();
  const link = getMcpClientActionConfig('chatgpt').deepLink;
  const publication = {
    renderPublicPage: true, indexable: true, connectionAvailable: true, showTrialClaim: false,
    showPaidGenerationClaim: true, showReferenceClaim: true,
  };
  for (const locale of languages) {
    const guide = (client: 'chatgpt' | 'codex', show = true) => documentFor(element(IntegrationPageView, {
      locale, copy: getIntegrationCopy(locale, client), compatibility: evidence.clients[client]!,
      publication: { ...publication, showPaidGenerationClaim: show },
    }));
    withPublicPages('v3', () => {
      const doc = guide('chatgpt');
      assert.equal(doc.querySelectorAll('h1').length, 1);
      assert.equal(doc.querySelectorAll('.plugin-listing').length, 1);
      assert.equal(doc.querySelector('.plugin-listing a')?.getAttribute('href'), link);
      const prompts = doc.querySelectorAll('.starter-prompts button');
      assert.equal(prompts.length, 3);
      assert.equal(new Set(Array.from(prompts, btn => btn.getAttribute('aria-label'))).size, 3);
      assert.equal(doc.querySelector('.plugin-listing video, .film-grid video'), null);
      assert.equal(doc.querySelectorAll('.film-grid article img[loading="lazy"]').length, 8);
      assert.equal(doc.querySelectorAll('.film-grid article button[data-film]').length, 8);
      for (const other of [guide('codex'), guide('chatgpt', false)]) {
        assert.equal(other.querySelector('.plugin-listing, .film-grid'), null);
      }
    });
    withPublicPages('legacy', () => assert.equal(guide('chatgpt').querySelector('.plugin-listing, .film-grid'), null));
  }
});

test('Multi-shot and product editing guides lead to the localized editing example without launching a job', () => {
  for (const locale of languages) {
    const expected = localizePathFromEnglish(locale, '/studio') + '#change-a-shot';
    const paths = (usecase: string) => documentFor(element(NextIntlClientProvider, {
      locale, messages: {}, timeZone: 'UTC', children: element(BestForCreatePaths, { locale, usecase }),
    }));
    const multi = paths('multi-shot-video');
    const product = documentFor(element(CreatorLandingView, { locale, id: 'product-video-editor', illustrated: true }));
    for (const page of [multi, product]) {
      const links = page.querySelectorAll('a[href="' + expected + '"]');
      assert.equal(links.length, 1, expected);
      assert.match(links[0].textContent ?? '', /Studio/);
    }
    const general = paths('image-to-video');
    assert.equal(general.querySelectorAll('a[href$="#change-a-shot"]').length, 0);
    assert.ok(general.querySelector('a[href="' + localizePathFromEnglish(locale, '/studio') + '"]'));
  }
});

test('Studio keeps editable handoffs and presents its references, storyboard, comparison and credit controls', () => {
  for (const locale of languages) {
    const copy = getStudioMarketingCopy(locale);
    const render = () => documentFor(element(NextIntlClientProvider, {
      locale, messages: {}, children: element(StudioMarketingPage, { copy, locale }),
    }));
    withPublicPages('v3', () => {
      const doc = render();
      assert.equal(doc.querySelectorAll('h1').length, 1);
      const entry = doc.querySelectorAll('a[data-analytics-cta-name="studio_open"]');
      assert.equal(entry.length, 2);
      for (const link of entry) assert.equal(link.getAttribute('href'), `/api/studio/marketing-entry?lang=${locale}`);
      const base = `/api/studio/marketing-entry?lang=${locale}`;
      const ideas = Array.from(doc.querySelectorAll<HTMLAnchorElement>('#ideas a[data-studio-idea]'));
      assert.equal(ideas.length, 15);
      assert.equal(doc.querySelectorAll('#ideas details a').length, 9);
      assert.equal(new Set(ideas.map(a => a.href)).size, 15);
      for (const idea of ideas) {
        const id = idea.getAttribute('data-studio-idea')!;
        assert.equal(idea.getAttribute('href'), base + '&starter=idea-' + id);
        assert.equal(idea.getAttribute('data-analytics-cta-name'), 'studio_idea_' + id);
      }
      const references = doc.querySelector('figure [role=group]');
      assert.equal(references?.querySelectorAll('button img').length, 4);
      const hero = doc.querySelector('button[aria-label*="Every Floor"]');
      assert.match(hero?.textContent ?? '', /0:17/);
      const film = doc.querySelector('#workflow video');
      assert.equal(film?.getAttribute('src'), '/assets/studio/directing/forty.mp4');
      assert.equal(doc.querySelectorAll('#workflow figure button[aria-label]').length, 4);
      assert.match(doc.querySelector('#workflow')?.textContent ?? '', /Forty/);
      assert.doesNotMatch(doc.querySelector('#workflow')?.textContent ?? '', /ChatGPT|Blender/);
      assert.equal(doc.querySelector('#workflow a[data-analytics-cta-name="studio_idea_board"]')?.getAttribute('href'), base + '&starter=idea-board');
      assert.deepEqual(Array.from(doc.querySelectorAll('#change-a-shot a'),a=>a.getAttribute('href')),
        [base + '&starter=idea-edit', base + '&starter=idea-modify', localizePathFromEnglish(locale, '/academy/timeline')]);
      assert.equal(doc.querySelector('#change-a-shot [data-academy-guides="studio"] a')?.hasAttribute('data-analytics-event'), false);
      const comparison = doc.querySelector('#change-a-shot');
      assert.ok(comparison?.querySelector('input[type="range"]'));
      assert.ok(comparison?.querySelector('button[aria-label*="original"]'));
      assert.equal(comparison?.querySelector('video')?.hasAttribute('muted'),false);
      for (const [section, file, starter, time] of [
        ['website-to-video', 'let-them-hear-it', 'site', '0:10'],
        ['music-video', 'keep-it-down-live', 'music', '0:30'],
      ]) {
        const card = doc.querySelector('#' + section);
        const cover = card?.querySelector('button[aria-haspopup="dialog"]');
        assert.equal(cover?.querySelector('img')?.getAttribute('loading'), 'lazy');
        assert.ok(cover?.textContent?.includes(time));
        assert.equal(card?.querySelector('dialog video[controls]')?.getAttribute('src'), '/assets/studio/directing/' + file + '.mp4');
        assert.equal(card?.querySelector('a')?.getAttribute('href'), base + '&starter=idea-' + starter);
      }
      for (const video of doc.querySelectorAll('video')) {
        assert.equal(video.getAttribute('preload'), 'none');
        if (video.getAttribute('src')) {
          const track = video.querySelector('track[kind="captions"]');
          assert.equal(track?.getAttribute('srcLang'),locale);
          assert.ok(track?.getAttribute('src')?.endsWith('.' + locale + '.vtt'));
        }
      }
      for (const el of doc.querySelectorAll('video[src],video source[src],video track[src],#films img[src]')) {
        const src = el.getAttribute('src')!;
        assert.ok(src.startsWith('/assets/studio/directing/'));
        assert.ok(existsSync(join('frontend/public',src)),src);
      }
      assert.equal(doc.querySelector('#modes table'),null);
      const costSplit = doc.querySelector('#modes [data-milo-costs]');
      assert.equal(costSplit?.querySelectorAll('dt').length,2);
      assert.ok(costSplit?.nextElementSibling?.querySelector('article'));
      const [help, generation] = Array.from(costSplit!.querySelectorAll('dd'),n=>n.textContent??'');
      assert.match(help, /Milo.*Standard.*Max|Standard.*Max.*Lite/);
      assert.match(generation, /MaxVideoAI/);
      assert.match(generation, /all three modes|les trois modes|los tres modos/);
      assert.match(doc.querySelector('#studio-title')?.parentElement?.textContent??'',/costs extra|est payant|costo aparte/);
      const modes = doc.querySelectorAll('#modes article');
      assert.equal(modes.length,3);
      if (locale === 'en') {
        assert.equal(hero?.getAttribute('aria-label'), 'Play Every Floor with sound');
        assert.equal(doc.querySelectorAll('#workflow figure button[aria-label^="Play scene"]').length,4);
        assert.ok(comparison?.querySelector('button[aria-label="Mute original audio"]'));
        assert.match(modes[0].textContent??'',/Choose a video, image or audio tool.*Lite replies use no Milo credits/);
        assert.match(modes[1].textContent??'',/Everything in Lite.*YouTube.*video and audio references/);
        assert.match(modes[2].textContent??'',/Everything in Standard.*deeper analysis.*across chapters/);
        assert.match(doc.querySelector('aside[aria-label="Milo credits and prices"]')?.textContent??'',/500 Milo credits.*\$2.*2,000 credits.*\$5.*5,000 credits.*\$10.*10,000 credits/);
      }
      assert.doesNotMatch(doc.textContent??'',/GPT[- ]?6|Astra|Luna|Terra|made by Milo|Turn a script into a YouTube video/i);
      assert.equal(doc.querySelector('[data-analytics-cta-name="studio_credit_packs"]')?.getAttribute('href'), base + '&panel=credits');
      assert.equal(doc.querySelectorAll('#modes aside ul li').length, 3);
      assert.deepEqual(Array.from(doc.querySelectorAll('#faq summary'), node => node.textContent), copy.faq.items.map(item => item.question));
      for (const route of ['/ai-video-prompt-generator','/mcp','/pricing','/ai-video-engines/best-for/multi-shot-video','/blog/how-to-create-consistent-ai-characters']) {
        assert.ok(doc.querySelector(`#faq a[href="${localizePathFromEnglish(locale,route)}"]`));
      }
    });
    withPublicPages('legacy', () => {
      const doc = render();
      assert.equal(doc.querySelector('h1')?.textContent, copy.title);
      assert.equal(doc.querySelector('figure figcaption')?.textContent, copy.imageCaption);
      assert.equal(doc.querySelector('button[aria-pressed]'), null);
    });
  }
});

test('The three V3 pricing examples reserve space and attribute clicks only for actual matrix quotes', () => {
  for (const locale of languages) {
    const unavailable = buildVideoHighlights([], locale);
    const render = (highlights = unavailable) => documentFor(element(NextIntlClientProvider, {
      locale, messages: {}, children: element(PricingQuickStart, { highlights, title: 'Examples', note: 'USD' }),
    }));
    withPublicPages('v3', () => {
      const doc = render();
      const slots = doc.querySelectorAll('[data-unquoted-scenario]');
      assert.equal(slots.length, 3);
      assert.match(slots[0].textContent ?? '', /5 s · 720p/);
      assert.match(slots[1].textContent ?? '', /10 s · 1080p/);
      assert.match(slots[2].textContent ?? '', /10 s · 1080p \+ audio/);
      assert.doesNotMatch(doc.textContent ?? '', /\$/);
      assert.equal(doc.querySelectorAll('a, [data-analytics-cta-name="pricing_scenario"]').length, 0);

      const current = buildPricingHubData(locale).video.highlights;
      const quoted = current.find(item => item.featured);
      assert.ok(quoted?.featured && quoted.href);
      const mixed = render(unavailable.map(item => item.label === quoted.label ? quoted : item));
      assert.equal(mixed.querySelectorAll('[data-unquoted-scenario]').length, 2);
      assert.equal(mixed.querySelectorAll('a').length, 1);
      const link = mixed.querySelector('a[data-analytics-cta-name="pricing_scenario"]');
      assert.equal(link?.getAttribute('href'), quoted.href);
      assert.ok(link?.textContent?.includes(quoted.featured.price));
      assert.ok(link?.textContent?.includes(quoted.featured.engineName));
      assert.equal(render(current).querySelectorAll('a[data-analytics-cta-name="pricing_scenario"]').length, 3);
    });
    withPublicPages('legacy', () => assert.equal(render().childNodes.length, 0));
  }
});

function renderWithImages(child: React.ReactElement) {
  const requireFrontend = createRequire(join(process.cwd(), 'frontend/package.json'));
  const { ImageConfigContext } = requireFrontend('next/dist/shared/lib/image-config-context.shared-runtime');
  const { imageConfigDefault } = requireFrontend('next/dist/shared/lib/image-config');
  const value = { ...imageConfigDefault, ...requireFrontend('./next.config.js').images };
  return documentFor(element(ImageConfigContext.Provider, { value }, child));
}

test('Public creation panels link to reviewed model tabs and keep the motion example off the review server', () => {
  for (const locale of languages) {
    const doc = renderWithImages(element(PublicScenes, { locale }));
    assert.equal(doc.querySelectorAll('video').length, 0);
    assert.deepEqual(Array.from(doc.querySelectorAll('a'), link => link.getAttribute('href')), [
      localizePathFromEnglish(locale, '/models/happywan-prime') + '#capability-create',
      localizePathFromEnglish(locale, '/models/happywan-prime') + '#capability-modify',
      localizePathFromEnglish(locale, '/models/happywan') + '#capability-extend',
    ]);
    assert.ok(doc.querySelector('#create'));
    assert.equal(doc.querySelectorAll('img').length, 4);
    for (const img of doc.querySelectorAll('img')) {
      const url = decodeURIComponent(img.getAttribute('src') ?? '');
      assert.match(url, /https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/happywan-modes\/[a-f0-9]{64}\.webp/);
      assert.equal(img.loading || img.getAttribute('loading'), 'lazy');
    }
    assert.match(doc.querySelector('article:last-child em')?.textContent ?? '', /18/);
  }
  assert.notEqual(motionClips.source.src, motionClips.result.src);
  for (const clip of Object.values(motionClips)) {
    assert.match(clip.src, /^\/assets\/model-examples\/seedance-2-5-flash\/[a-f0-9]{64}\.mp4$/);
    for (const file of [clip.src, clip.poster]) assert.ok(existsSync(join('frontend/public', file)), file);
  }
});

test('The guide illustrations cover the published chapters without changing a localized destination', () => {
  for (const locale of languages) {
    const slugs = readdirSync(join('content', locale, 'best-for'))
      .filter(name => name.endsWith('.mdx')).map(name => name.slice(0, -4)).sort();
    assert.deepEqual(Object.keys(chapters).sort(), slugs);
    const guides = slugs.map(slug => {
      const { cover, label } = chapters[slug];
      assertPublicCover(cover);
      assert.ok(label[locale]);
      return { slug, title: label[locale], displayTitle: label[locale], tier: 1 };
    });
    const copy = DETAIL_COPY[locale];
    const render = () => documentFor(element(NextIntlClientProvider, {
      locale, messages: {}, children: element(React.Fragment, {},
        element(RelatedGuidesCard, { guides, copy }),
        element(CompareCard, { comparisons: ['seedance-2-5-vs-seedance-2-5-flash'], copy }),
      ),
    }));
    const links = (doc: DocumentFragment) => Array.from(doc.querySelectorAll('a'), a => a.getAttribute('href'));
    const destinations = [
      ...slugs.map(slug => '/ai-video-engines/best-for/' + slug),
      '/ai-video-engines/best-for', '/ai-video-engines/seedance-2-5-vs-seedance-2-5-flash',
    ].map(path => localizePathFromEnglish(locale, path));
    withPublicPages('classic', () => {
      const doc = render();
      assert.equal(doc.querySelector('img'), null);
      assert.deepEqual(links(doc), destinations);
    });
    withPublicPages('v3', () => {
      const doc = render();
      assert.deepEqual(links(doc), destinations);
      assert.equal(doc.querySelectorAll('section:first-child a img[loading="lazy"][fetchpriority="low"][width="80"]').length, slugs.length);
    });
  }
});

test('Milo illustrates an editable sample with two reviewed inputs and links to the original film', () => {
  const film = magiWatchExample;
  assert.equal(film.watch, '/video/magi-2-desert-watch');
  assert.equal(film.references.length, 2);
  const prompts = new Set<string>();
  for (const locale of languages) {
    const doc = renderWithImages(element(MiloPromptStudy, { locale }));
    assert.equal(doc.querySelectorAll('figure figcaption').length, 2);
    assert.equal(doc.querySelector('a')?.getAttribute('href'), film.watch);
    assert.equal(doc.querySelector('button')?.disabled, false);
    assert.equal(doc.querySelector('video,link[rel="preload"]'), null);
    const sample = doc.querySelector('blockquote')?.textContent ?? '';
    assert.ok(sample.includes('1') && sample.includes('2'));
    prompts.add(sample);
    const imgs = doc.querySelectorAll('img[loading="lazy"][fetchpriority="low"][width][height]');
    assert.equal(imgs.length, 3);
    const urls = [...film.references.map(item => item.src), film.poster];
    urls.forEach((url, i) => {
      assert.match(url, /^https:\/\/media\.maxvideoai\.com\/marketing-media\/[^/]+\/[a-f0-9]{64}\.\w+$/);
      assert.ok(decodeURIComponent(imgs[i].getAttribute('src') ?? '').includes(url));
    });
  }
  assert.equal(prompts.size, languages.length);
});
