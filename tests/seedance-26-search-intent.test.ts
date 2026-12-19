import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { getLocalizedModelData } from '../frontend/lib/examples/modelLandingData';

import { getRuntimeModelById, isRuntimeModelPagePublished, resolveRuntimePublicSlug } from '../frontend/config/model-runtime';
import { mergeEngineLocalizedContent } from '../frontend/lib/models/i18n-normalization';
import { buildSeoMetadata } from '../frontend/lib/seo/metadata';
import { getFalEngineBySlug } from '../frontend/src/config/falEngines';
import { ModelCinematicAlternatives } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicAlternatives';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { buildCinematicAlternatives } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-discovery';
import { buildModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-data';
import { buildDetailSlugMap } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-links';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';

const frontend = createRequire(new URL('../frontend/package.json', import.meta.url));
const React = frontend('react');
const { renderToStaticMarkup } = frontend('react-dom/server');
const { NextIntlClientProvider } = frontend('next-intl');
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const locales = ['en', 'fr', 'es'] as const;
type Locale = typeof locales[number];
const standard = 'seedance-2-6';
const flash = 'seedance-2-6-flash';
const older = ['seedance-2-5', 'seedance-2-5-flash'];
const base = { en: '/models/', fr: '/fr/modeles/', es: '/es/modelos/' };
const pricing = { en: '/pricing', fr: '/fr/tarifs', es: '/es/precios' };
const gallery = { en: '/examples/seedance', fr: '/fr/galerie/seedance', es: '/es/galeria/seedance' };
const multiShot = { en: /multi-shot/i, fr: /plusieurs plans/i, es: /varios planos/i };
const draft = { en: /draft/i, fr: /brouillon|draft/i, es: /borrador|draft/i };

function page(slug: string, locale: Locale) {
  const read = (language: Locale) => JSON.parse(readFileSync(`content/models/${language}/${slug}.json`, 'utf8'));
  const overlay = read(locale);
  const local = mergeEngineLocalizedContent(read('en'), overlay);
  const engine = getFalEngineBySlug(slug)!;
  const decision = buildModelDecisionData({ engine, locale, decisionContent: local.decision })!;
  const cinematic = parseModelCinematicContent(local.cinematic, slug)!;
  const prompting = parseModelPromptingContent(local.prompting, slug, locale);
  return { local, overlay, engine, decision, cinematic, prompting };
}

for (const locale of locales) {
  test(`${locale} preserves the 2.5 Draft link and the 4K option on the family page`, () => {
    const card = page('seedance-2-0', locale).decision.decisionCards[0];
    assert.match(card.title, /Draft/);
    assert.match(card.title, /Seedance 2\.5/);
    assert.ok(card.cta.href.endsWith('/seedance-2-5'));
    const family = getLocalizedModelData(locale).seedance!;
    assert.match(family.summary!, /Seedance 2\.5 [^.]+4K/);
    assert.doesNotMatch(family.summary!, /(?:up to|jusqu’en|hasta) 1080p/i);
  });
  test(`${locale} preserves each Seedance version's identity, localized URL, pricing and original prompts`, () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const prompts = new Set<string>();
    for (const slug of [...older, standard, flash]) {
      const { engine, local, decision, cinematic, prompting } = page(slug, locale);
      const entry = getRuntimeModelById(slug)!;
      const name = engine.marketingName;
      assert.equal(resolveRuntimePublicSlug(slug)?.id, slug);
      assert.equal(cinematic.titleLines.join(' '), name);
      assert.equal(local.marketingName, name);
      assert.ok(decision.meta.title.includes(name));
      assert.ok(decision.meta.description.includes(name));
      assert.equal(local.seo.title, decision.meta.title);
      assert.equal(local.seo.description, decision.meta.description);
      assert.equal(decision.hero.primaryCta.href, '/app?engine=' + slug);
      assert.equal(decision.pricing.cta.href, pricing[locale] + '#' + slug + '-pricing');
      if (older.includes(slug)) {
        assert.ok(entry.publication.model.indexable && isRuntimeModelPagePublished(entry));
        assert.ok(entry.publication.sitemap.published && entry.publication.app.published);
        assert.equal(entry.publicTargetId, undefined);
      }

      // Check the prospective localized URLs even while a stage is still closed.
      const metadata = buildSeoMetadata({
        locale, ...decision.meta, slugMap: buildDetailSlugMap(slug),
        englishPath: '/models/' + slug, availableLocales: [...locales],
        titleBranding: slug === 'seedance-2-5' && locale === 'en' ? 'none' : 'auto',
      });
      const url = (lang: Locale) => 'https://maxvideoai.com' + base[lang] + slug;
      assert.equal(metadata.alternates?.canonical, url(locale));
      assert.deepEqual(metadata.alternates?.languages, {
        en: url('en'), fr: url('fr'), es: url('es'), 'x-default': url('en'),
      });
      assert.equal(metadata.description, decision.meta.description);
      titles.add(decision.meta.title);
      descriptions.add(decision.meta.description);
      prompts.add(prompting.demo!.prompt);
    }
    assert.equal(titles.size, 4);
    assert.equal(descriptions.size, 4);
    assert.equal(prompts.size, 4);
    const previous = page(older[0], locale);
    assert.match(previous.decision.meta.description, draft[locale]);
    assert.match(previous.prompting.demo!.prompt, /HARD BOUNCE/);
    const previousFlash = page(older[1], locale);
    for (const related of [previous, previousFlash]) {
      const current = getRuntimeModelById(standard)!;
      const links = related.decision.hero.quickLinks.filter(link => link.href === base[locale] + standard);
      assert.equal(links.length, current.publication.model.published && current.publication.model.indexable ? 1 : 0);
      assert.ok(links.every(link => link.label.includes('Seedance 2.6')));
      assert.doesNotMatch(related.decision.meta.title + related.decision.meta.description, /2\.6/);
    }
    assert.match(previousFlash.decision.meta.description, /480p.*720p/);
    assert.match(previousFlash.prompting.demo!.prompt, /late-night diner/);
    assert.ok(previousFlash.decision.hero.secondaryCta.href.endsWith('/seedance-2-5-vs-seedance-2-5-flash'));
  });

  test(`${locale} separates multi-shot direction from vertical opening tests on the new pages`, () => {
    const main = page(standard, locale);
    const variant = page(flash, locale);
    assert.doesNotMatch(JSON.stringify(main.overlay), /seedance-2-6-flash|2\.6 Flash/i);
    assert.doesNotMatch(JSON.stringify(variant.overlay), /(?:\/|engine=)seedance-2-6["?&#]/);
    for (const text of [main.decision.meta.title, main.decision.meta.description, main.cinematic.subtitle]) {
      assert.match(text, multiShot[locale]);
    }
    for (const text of [main.decision.meta.title, main.decision.meta.description, main.cinematic.intro]) {
      assert.match(text, /4K/);
    }
    assert.match(main.cinematic.intro, /reference|référence|referencia/i);
    assert.equal(main.decision.hero.paragraph, main.cinematic.intro);
    assert.equal(main.decision.hero.subtitle, main.cinematic.subtitle);
    assert.ok(main.prompting.tabs.every(tab => tab.triggerLabel && tab.triggerLabel !== tab.title));
    for (const text of [variant.decision.meta.title, variant.decision.meta.description, variant.cinematic.intro]) {
      assert.match(text, /vertical/i);
      assert.match(text, /1080p/);
      assert.doesNotMatch(text, /4K/i);
    }
    for (const { local, decision, cinematic, prompting } of [main, variant]) {
      const launch = [decision.meta.title, decision.meta.description, cinematic.intro, decision.hero.paragraph].join(' ');
      assert.doesNotMatch(launch, /480p|draft|brouillon|borrador|\$\s*\d/i);
      assert.equal(decision.hero.secondaryCta.href, gallery[locale]);
      assert.ok(decision.hero.quickLinks.some(link => link.href === '#prompting'));
      assert.ok(decision.hero.quickLinks.some(link => link.href === '#specs'));
      assert.ok(local.faqs.some(entry => entry.question.includes('2.5')));
      assert.equal(prompting.section.showPromptLibrary, true);
      assert.equal(new Set(prompting.tabs.map(tab => tab.copy)).size, 3);
      assert.ok(prompting.tabs.every(tab => tab.language === locale));
    }
    assert.match(main.prompting.tabs[0].copy, /puddle|flaque|charco/i);
    const line = main.prompting.tabs.find(tab => tab.id === 'downbeat')!;
    assert.match(line.copy, /Mom, I’m working\./);
    assert.match(line.description!, /anglais|English|inglés/i);
    // The existing sailing film is a French-language exception. Preserve its actual prompt.
    assert.match(main.prompting.tabs.find(tab => tab.id === 'two-frames')!.copy, /Tu me filmes encore/);
    assert.match(variant.prompting.tabs[0].copy, /umbrella|parapluie|paraguas/i);
    assert.match(variant.prompting.tabs[1].copy, /2[.,]8 (?:seconds|secondes|segundos)/i);
  });

  test(`${locale} serves illustrated, localized alternatives for Draft, editing and longer shots`, () => {
    for (const slug of [standard, flash]) {
      const { cinematic } = page(slug, locale);
      const content = cinematic.alternatives;
      assert.ok(content);
      const links = buildCinematicAlternatives(slug, locale, content.models);
      assert.deepEqual(links.map(item => item.slug).sort(), [...older, 'happywan'].sort());
      assert.match(links.find(item => item.slug === older[0])!.reason, draft[locale]);
      assert.match(links.find(item => item.slug === older[1])!.reason, /720p/);
      assert.match(links.find(item => item.slug === 'happywan')!.reason, /45/);
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
        React.createElement(ModelCinematicAlternatives, { slug, locale, content, family: [], quickLinks: [] })));
      const doc = new JSDOM(html).window.document;
      for (const link of links) {
        assert.ok(isRuntimeModelPagePublished(link.slug));
        assert.ok(link.poster && statSync('frontend/public' + link.poster).size);
        const card = doc.querySelector(`a[href="${base[locale]}${link.slug}"]`);
        assert.equal(card?.querySelector('strong')?.textContent, link.label);
        assert.ok(card && card.textContent?.includes(link.reason));
        const image = card.querySelector('img')!;
        assert.equal(image.getAttribute('loading'), 'lazy');
        assert.ok(decodeURIComponent(image.getAttribute('src')!).includes(link.poster));
      }
    }
  });
}

for (const locale of locales) test(locale + ' links the 2.6 documentation, estimate and the exact workshop prompt', () => {
  const { cinematic, decision, prompting } = page(standard, locale);
  const review = prompting.reviewedFilm!;
  assert.equal(review.prompt, page(standard, 'en').prompting.reviewedFilm?.prompt);
  assert.match(review.prompt, /Image 3 gives the arena/);
  assert.equal(review.recipe.factors.length, 4);
  assert.match(review.metadataLabel, /30 s.*720p/);
  assert.equal(cinematic.specsReviewedAt, '2026-12-18');
  assert.match(cinematic.providerCapabilities!.source.href, /\/docs\/seedance-2-5-and-2-6$/);
  assert.match(cinematic.benchmarkSource!.href, /model\/detail\?Id=dreamina-seedance-2-6$/);
  assert.ok(decision.hero.quickLinks.some(link => link.href === (locale === 'en' ? '' : '/' + locale) + '/benchmarks#review-seedance-2-6'));
  assert.ok(decision.hero.quickLinks.some(link => link.href.endsWith('/seedance-2-5')));
  assert.equal(page(flash, locale).prompting.reviewedFilm, undefined);
});
