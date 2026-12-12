import assert from 'node:assert/strict';
import test from 'node:test';
import { readerCopy } from '../frontend/components/examples/example-reader-copy.ts';
import { formatCurrentExamplePrice } from '../frontend/lib/current-example-price-display.ts';
import { toGalleryCard } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-media.ts';
import { buildExamplesGalleryData } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-data.ts';
import type { GalleryVideo } from '../frontend/server/videos.ts';
import React from 'react';
import enMessages from '../frontend/messages/en.json' with { type: 'json' };
import { HomeHero } from '../frontend/components/marketing/home/HomeHeroSection.tsx';
import { HeroVideoShowcase, type HeroVideoShowcaseItem } from '../frontend/components/marketing/home/HeroVideoShowcase.tsx';
import { buildHeroContent } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_lib/home-route-data/hero.ts';
import type { RedesignContent } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_lib/home-route-data/types.ts';

const video = {
  id: 'old-kling', engineId: 'kling-3-pro', engineLabel: 'Kling 3 Pro',
  durationSec: 5, finalPriceCents: 288, currency: 'USD', prompt: 'A short film',
} as GalleryVideo;

test('localized current example labels distinguish exact, reference and unavailable prices', () => {
  const exact = { kind: 'exact', amountCents: 141, currency: 'USD', modelId: 'kling-3-pro', scenarioLabel: 'Text to video · 5s · 1080p' } as const;
  const reference = { ...exact, kind: 'reference' } as const;
  assert.equal(formatCurrentExamplePrice(exact, 'en'), 'Current price $1.41');
  assert.equal(formatCurrentExamplePrice(reference, 'en'), 'From $1.41 · Text to video · 5s · 1080p');
  assert.match(formatCurrentExamplePrice(reference, 'fr') ?? '', /^Dès 1,41.* · Texte vers vidéo · 5 s · 1080p$/);
  assert.match(formatCurrentExamplePrice(reference, 'es') ?? '', /^Desde USD\s*1\.41 · Texto a video · 5 s · 1080p$/);
  assert.equal(formatCurrentExamplePrice({ kind: 'unavailable', modelId: null }, 'en'), null);
});

test('the Spanish reader and reference prices use the same Latin American spelling', () => {
  const copy = readerCopy('es');
  assert.equal(copy.priceBasis, 'Texto a video · Sin referencias');
  assert.equal(copy.originalSettings, 'Ajustes del video original');
  assert.doesNotMatch(Object.values(copy).join(' '), /vídeo/i);
});

test('model example card uses the current quote and never the paid historical amount', () => {
  const current = { kind: 'reference', amountCents: 141, currency: 'USD', modelId: 'kling-3-pro', scenarioLabel: 'Text to video · 5s · 1080p' } as const;
  const card = toGalleryCard(video, undefined, undefined, undefined, undefined, undefined, undefined, current, 'en');
  assert.equal(card.priceLabel, 'From $1.41 · Text to video · 5s · 1080p');
  assert.doesNotMatch(card.priceLabel ?? '', /2\.88/);
  assert.equal(toGalleryCard(video).priceLabel, null);
});

test('paginated server galleries project current quotes into cards and omit unavailable prices', () => {
  const current = { kind: 'reference', amountCents: 141, currency: 'USD', modelId: 'kling-3-pro', scenarioLabel: 'Text to video · 5s · 1080p' } as const;
  const result = buildExamplesGalleryData({ allVideos: [video], locale: 'en', selectedEngine: null,
    currentPrices: new Map([[video.id, current]]) });
  assert.equal(result.clientVideos[0].priceLabel, 'From $1.41 · Text to video · 5s · 1080p');
  assert.equal(video.finalPriceCents, 288, 'stored payment history is unchanged');
  const unavailable = buildExamplesGalleryData({ allVideos: [video], locale: 'en', selectedEngine: null,
    currentPrices: new Map([[video.id, { kind: 'unavailable', modelId: 'kling-3-pro' }]]) });
  assert.equal(unavailable.clientVideos[0].priceLabel, null);
});

test('homepage hero replaces authored prices with current reference quotes', () => {
  (globalThis as typeof globalThis & { React: typeof React }).React = React;
  const current = { kind: 'reference', amountCents: 141, currency: 'USD', modelId: 'minimax-h3', scenarioLabel: 'Text to video · 5s · 1080p' } as const;
  const home = HomeHero({
    copy: buildHeroContent('en', enMessages.home.redesign as RedesignContent),
    previews: [],
    currentHeroPrices: new Map([['minimax-h3', current]]),
  });
  const pending: React.ReactNode[] = [home];
  let items: HeroVideoShowcaseItem[] = [];
  while (pending.length) {
    const node = pending.shift();
    if (!React.isValidElement(node)) continue;
    if (node.type === HeroVideoShowcase) {
      items = (node.props as { items: HeroVideoShowcaseItem[] }).items;
      break;
    }
    pending.push(...React.Children.toArray((node.props as { children?: React.ReactNode }).children));
  }
  assert.equal(items[4]?.engineId, 'minimax-h3');
  assert.equal(items[4]?.estimateValue, '$1.41');
  assert.equal(items[4]?.priceKind, 'reference');
  assert.equal(items[4]?.quoteScenario, 'Text to video · 5s · 1080p');
  assert.deepEqual(items.map(item => item.engineId), ['happywan', 'seedance-2-5', 'wan-3', 'kling-v4', 'minimax-h3']);
  assert.equal(items[0]?.priceKind, 'unavailable');
  assert.equal(items[0]?.estimateValue, 'Unavailable');
  assert.equal(items[1]?.priceKind, 'unavailable');
  assert.equal(items[1]?.estimateValue, 'Unavailable');
});
