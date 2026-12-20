import './helpers/server-view-styles';
import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { getMiloCopy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-prompt-generator/_lib/milo-copy';
import { getComparisonCopy } from '../frontend/app/(localized)/[locale]/(marketing)/higgsfield-alternative/_content';
import { getOpenArtCopy } from '../frontend/app/(localized)/[locale]/(marketing)/openart-alternative/_content';
import { MiloModeComparison } from '../frontend/components/milo/MiloModeComparison';
import { miloModes } from '../frontend/components/milo/milo-mode-copy';
import { MiloCreditOffer } from '../frontend/components/marketing/MiloCreditOffer';
import { MiloOfferWindow } from '../frontend/components/marketing/MiloOfferWindow.client';
import { normalizeWalletTopUpAmountCents } from '../frontend/src/lib/stripe-checkout';
import { MILO_LAUNCH_VERSION, STUDIO_ASSISTANCE_POLICY_VERSION } from '../frontend/src/lib/studio/assistance-contract';

const startedAt = '2026-12-14T02:30:00Z';
const expires = '2027-01-13T02:30:00.000Z';
const locales = ['en', 'fr', 'es'] as const;
const locations = ['studio_modes', 'milo_levels', 'pricing', 'payg'] as const;
const environment = {
  STUDIO_ASSISTANCE_ENABLED: 'true',
  STUDIO_ASSISTANCE_APPROVED_POLICY: STUDIO_ASSISTANCE_POLICY_VERSION,
  MILO_LAUNCH_APPROVED: MILO_LAUNCH_VERSION,
  MILO_LAUNCH_START_UTC: startedAt,
  OPENAI_BASE_URL: '',
};

test('The four public credit panels use the approved window, never a permanent bonus', t => {
  const prior = Object.fromEntries(Object.keys(environment).map(key => [key, process.env[key]]));
  const previousReact = Object.getOwnPropertyDescriptor(globalThis, 'React');
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React });
  Object.assign(process.env, environment);
  t.after(() => {
    for (const [key, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    if (previousReact) Object.defineProperty(globalThis, 'React', previousReact);
    else Reflect.deleteProperty(globalThis, 'React');
  });
  let now = Date.parse(startedAt);
  t.mock.method(Date, 'now', () => now);
  function panel(locale: typeof locales[number], location: typeof locations[number]) {
    const markup = renderToStaticMarkup(React.createElement(MiloCreditOffer, { locale, location }));
    assert.doesNotMatch(markup, /OPENAI|MILO_LAUNCH|gpt-|Astra|milo-launch-2026/i);
    const el = JSDOM.fragment(markup).querySelector('aside')!;
    const link = el.querySelector('a')!;
    assert.equal(link.getAttribute('href'), '/api/studio/marketing-entry?lang=' + locale + '&panel=credits');
    assert.equal(link.getAttribute('data-analytics-cta-location'), location);
    assert.equal(el.querySelectorAll('li').length, 3);
    const mediaDisclosure = {
      en: /Video, image and audio generation costs extra/,
      fr: /La génération de vidéos, d’images et de son est facturée à part/,
      es: /Generar videos, imágenes y audio tiene un costo aparte/,
    };
    assert.match(el.textContent ?? '', mediaDisclosure[locale]);
    const prices = [...el.querySelectorAll('li strong')].map(e => e.textContent?.replace(/\s/g, ''));
    assert.deepEqual(prices, locale === 'fr' ? ['2$', '5$', '10$'] : ['$2', '$5', '$10']);
    const min = normalizeWalletTopUpAmountCents(1)! / 100;
    const funding = el.querySelector('ul + p')?.textContent?.replace(/\s/g, ' ') ?? '';
    const minimum = { en: 'Wallet top-ups start at $' + min, fr: 'Recharge du portefeuille dès ' + min + ' $', es: 'Puedes recargar tu billetera desde $' + min };
    assert.ok(funding.includes(minimum[locale]), 'Show the wallet top-up minimum separately from the price of a pack.');
    assert.equal(el.querySelectorAll('button, form').length, 0);
    return el;
  }
  for (const locale of locales) {
    for (const location of locations) {
      now = Date.parse(startedAt) - 1;
      const base = panel(locale, location);
      assert.equal(base.querySelector('h3 strong')?.textContent, '500');
      assert.doesNotMatch(base.textContent ?? '', /250\b|2027/);
      now++;
      const live = panel(locale, location);
      const clean = (text: string) => text.replace(/[,\s.]/g, '');
      assert.equal(clean(live.querySelector('h3 strong')!.textContent!), '3000');
      assert.match(clean(live.textContent!), /500.*2500.*250.*02:30UTC/);
      assert.equal(live.querySelector('time')?.dateTime, expires);
      assert.deepEqual([...live.querySelectorAll('li > span')].map(el => clean(el.textContent!).match(/^\d+/)?.[0]), ['2000','5000','10000']);
      now = Date.parse(expires);
      assert.equal(panel(locale, location).textContent, base.textContent);
    }
  }
  now = Date.parse(startedAt);
  delete process.env.MILO_LAUNCH_APPROVED;
  assert.equal(panel('en', 'pricing').querySelector('time'), null);
  process.env.MILO_LAUNCH_APPROVED = MILO_LAUNCH_VERSION;
  now = Date.parse('2026-03-04T02:30:00Z');
  process.env.MILO_LAUNCH_START_UTC = '2026-02-31T02:30:00Z';
  assert.equal(panel('es', 'payg').querySelector('time'), null);
  now = Date.parse(startedAt);
  process.env.MILO_LAUNCH_START_UTC = startedAt;
  process.env.STUDIO_ASSISTANCE_ENABLED = 'false';
  assert.equal(panel('fr', 'studio_modes').querySelector('time'), null);
});

test('Prompt cards and Studio show the same costs with distinct examples in each language', t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'React');
  Object.defineProperty(globalThis, 'React', { configurable: true, value: React });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'React', prior);
    else Reflect.deleteProperty(globalThis, 'React');
  });
  for (const locale of locales) {
    const { levels } = getMiloCopy(locale);
    const render = (prompt: boolean) => JSDOM.fragment(renderToStaticMarkup(
      React.createElement(MiloModeComparison, {
        locale, selected: 'Standard', promptLevels: prompt ? levels : undefined,
      }),
    ));
    const prompts = render(true);
    const studio = render(false);
    const cards = [...prompts.querySelectorAll('article')];
    const studioCards = studio.querySelectorAll('article');
    assert.equal(cards.length, 3);
    assert.equal(studioCards.length, 3);
    assert.equal(prompts.querySelector('article[data-selected] h3')?.textContent, 'Milo Standard');
    for (const [i, level] of levels.entries()) {
      assert.equal(cards[i].querySelector('h3')?.textContent, 'Milo ' + level.name);
      assert.ok(cards[i].textContent?.includes(level.body));
      assert.ok(studioCards[i].textContent?.includes(miloModes[locale].checklists[i][0]));
      for (const card of [cards[i], studioCards[i]]) {
        assert.equal(card.lastElementChild?.textContent, miloModes[locale].funding[i]);
      }
    }
  }
});

test('Comparison pages distinguish one shared Milo balance from the cost of generating media', () => {
  const shared = {
    en: /Standard and Max share (?:one|a) Milo credit balance/,
    fr: /Standard et Max partagent le même solde de crédits Milo/,
    es: /Standard y Max comparten (?:un|el mismo) saldo de créditos de Milo/,
  };
  const media = {
    en: /generation is billed separately/i,
    fr: /génération de médias est facturée à part/i,
    es: /generar contenido se cobra aparte/i,
  };
  for (const locale of locales) {
    const comparison = getComparisonCopy(locale);
    for (const note of [getOpenArtCopy(locale).rows.chat.max, comparison.workflow.note]) {
      assert.match(note, /Milo Lite/);
      assert.match(note, shared[locale]);
      assert.match(note, media[locale]);
    }
    const answer = comparison.faq.items.find(item => item.answer.includes('Milo Lite'))?.answer ?? '';
    assert.match(answer, shared[locale]);
    assert.match(answer, /10 USD|US\$10/);
  }
});

test('A restored tab drops a dated offer without waiting for the marketing cache to refresh', async t => {
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, React, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable:true, value });
  let now = Date.parse(startedAt);
  t.mock.method(Date, 'now', () => now);
  const el = dom.window.document.getElementById('root')!;
  const root = createRoot(el);
  try {
    await act(async () => root.render(React.createElement(MiloOfferWindow, { endsAt: expires, children: 'bonus', fallback: 'base' })));
    assert.equal(el.textContent, 'bonus');
    now = Date.parse(expires);
    await act(async () => { dom.window.dispatchEvent(new dom.window.Event('pageshow')); });
    assert.equal(el.textContent, 'base');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of saved) {
      if (value) Object.defineProperty(globalThis, key, value);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
