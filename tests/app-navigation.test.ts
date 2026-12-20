import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { HeaderWalletStatus } from '../frontend/components/header/HeaderWalletStatus';
import { CREATOR_TOOL_AVAILABILITY, CREATOR_TOOL_IDS } from '../frontend/src/lib/toolbox/creator-availability';
import {
  NAV_ITEMS,
  appNavLabel,
  canShowStudioNavigation,
  getAppNavigation,
  getAppMenuItems,
  getAppNavigationSelection,
} from '../frontend/components/app/app-navigation';

test('creation activities select Create together without selecting unrelated app pages', () => {
  for (const [path, activity] of [['/app', 'video'], ['/app/', 'video'], ['/app/image', 'image'], ['/app/audio', 'audio']]) {
    assert.deepEqual(getAppNavigationSelection(path), { primary: 'create', activity });
  }
  for (const [path, primary] of [['/app/library', 'media'], ['/app/tools/angle', 'tools'], ['/jobs', 'activity'], ['/settings', 'account'], ['/account/connections', 'account'], ['/billing', 'account']]) {
    assert.deepEqual(getAppNavigationSelection(path), { primary, activity: null });
  }
  for (const path of [null, undefined, '/', '/fr', '/login', '/admin', '/mcp', '/application', '/dashboard', '/settings-other', '/app/unknown']) {
    assert.deepEqual(getAppNavigationSelection(path), { primary: null, activity: null });
  }
});

test('every existing destination keeps a named complete-menu path and tools obey their flag', () => {
  const expected = ['/app', '/app/image', '/app/audio', '/app/library', '/jobs', '/settings', '/account/connections', '/billing', '/app/tools', '/app/tools/character-builder', '/app/tools/storyboard', '/app/tools/angle', '/app/tools/upscale', '/app/tools/background-removal', '/app/tools/restore-video', '/app/tools/denoise', '/app/tools/fix-blur', '/app/tools/smooth-motion'];
  const menu = getAppMenuItems(true, true);
  for (const href of expected) assert.ok(menu.some((item) => item.href === href && item.label.length), href);
  assert.equal(new Set(menu.map((item) => item.href)).size, menu.length);
  assert.ok(menu.every((item) => item.href !== '/dashboard'));
  assert.ok(NAV_ITEMS.every((item) => item.href !== '/dashboard'));
  assert.deepEqual(getAppNavigation(true).map((item) => item.id), ['create', 'media', 'tools', 'studio', 'activity', 'account']);
  assert.deepEqual(getAppNavigation(true, true).map((item) => item.id), ['create', 'media', 'tools', 'studio', 'activity', 'account']);
  assert.deepEqual(getAppNavigation(false, true).map((item) => item.id), ['create', 'media', 'studio', 'activity', 'account']);
  assert.equal(getAppNavigation(true, true).find((item) => item.id === 'studio')?.badge, undefined);
  assert.equal(NAV_ITEMS.find((item) => item.id === 'studio')?.badge, null);
  assert.equal(canShowStudioNavigation(), true, 'the Studio entry should be discoverable before editor access is granted');
  assert.deepEqual(getAppNavigationSelection('/app/studio/projects'), { primary: 'studio', activity: null });
  assert.deepEqual(getAppNavigationSelection('/app/studio/projects', true, true), { primary: 'studio', activity: null });
  assert.deepEqual(getAppNavigationSelection('/app/studio/workspace/project_123', true, true), { primary: 'studio', activity: null });
  assert.ok(getAppMenuItems(false, true).every((item) => !item.href.startsWith('/app/tools')));
  assert.deepEqual(getAppNavigationSelection('/app/tools/angle', false), { primary: null, activity: null });
  assert.ok(menu.some((item) => item.id === 'studio' && item.href === '/app/studio'));
  assert.ok(getAppMenuItems(true, false).every((item) => item.id !== 'studio'));
});

test('the global media destination keeps the same product name across navigation surfaces', () => {
  const primaryMedia = getAppNavigation(true, true).find((item) => item.id === 'media');
  const completeMenuMedia = getAppMenuItems(true, true).find((item) => item.href === '/app/library');
  const accountMenuMedia = NAV_ITEMS.find((item) => item.href === '/app/library');

  assert.equal(primaryMedia?.label, 'Media');
  assert.equal(completeMenuMedia?.label, 'Media');
  assert.equal(accountMenuMedia?.label, 'Media');
  assert.equal(appNavLabel(completeMenuMedia!, 'fr'), 'Médias');
  assert.equal(appNavLabel(completeMenuMedia!, 'es'), 'Medios');
});

test('the complete app menu exposes each released creator once and localizes its label', () => {
  const previous = CREATOR_TOOL_IDS.map(id => CREATOR_TOOL_AVAILABILITY[id].publicReleased);
  try {
    for (const id of CREATOR_TOOL_IDS) CREATOR_TOOL_AVAILABILITY[id].publicReleased = false;
    assert.ok(getAppMenuItems(true).every(item => !CREATOR_TOOL_IDS.includes(item.id as typeof CREATOR_TOOL_IDS[number])));
    for (const id of CREATOR_TOOL_IDS) {
      CREATOR_TOOL_AVAILABILITY[id].publicReleased = true;
      const entries = getAppMenuItems(true).filter(item => item.id === id);
      assert.equal(entries.length, 1);
      assert.equal(entries[0].href, `/app/tools/${id}`);
      assert.ok(appNavLabel(entries[0], 'fr'));
      assert.ok(appNavLabel(entries[0], 'es'));
      assert.deepEqual(getAppNavigationSelection(entries[0].href), { primary: 'tools', activity: null });
      CREATOR_TOOL_AVAILABILITY[id].publicReleased = false;
    }
    for (const id of CREATOR_TOOL_IDS) CREATOR_TOOL_AVAILABILITY[id].publicReleased = true;
    assert.ok(getAppMenuItems(false).every(item => !item.href.startsWith('/app/tools')));
  } finally {
    CREATOR_TOOL_IDS.forEach((id, index) => { CREATOR_TOOL_AVAILABILITY[id].publicReleased = previous[index]; });
  }
});

test('the jobs destination is named Activity on every app navigation surface', () => {
  const primaryActivity = getAppNavigation(true, true).find((item) => item.href === '/jobs');
  const completeMenuActivity = getAppMenuItems(true, true).find((item) => item.href === '/jobs');
  const accountMenuActivity = NAV_ITEMS.find((item) => item.href === '/jobs');

  assert.equal(primaryActivity?.label, 'Activity');
  assert.equal(completeMenuActivity?.label, 'Activity');
  assert.equal(accountMenuActivity?.label, 'Activity');
  assert.equal(appNavLabel(completeMenuActivity!, 'fr'), 'Activité');
  assert.equal(appNavLabel(completeMenuActivity!, 'es'), 'Actividad');
});

test('app shell keeps account authority, localized separate public links, and native dialog focus', async () => {
  const { readFileSync } = await import('node:fs');
  const header = readFileSync('frontend/components/HeaderBar.tsx', 'utf8');
  const menu = readFileSync('frontend/components/app/AppSiteMenu.client.tsx', 'utf8');
  const navigation = readFileSync('frontend/components/app/AppNavigation.client.tsx', 'utf8');
  const css = readFileSync('frontend/src/styles/app-shell.css', 'utf8');
  const creation = readFileSync('frontend/components/app/AppCreationContent.tsx', 'utf8');
  assert.doesNotMatch(header, /<AppNavigation variant="activities"/);
  assert.match(creation, /<AppNavigation variant="activities" \/>/);
  assert.doesNotMatch(css, /:has\(\.app-navigation-activities\) \.app-sidebar/);
  assert.equal((header.match(/useHeaderAccountState\(\)/g) ?? []).length, 1);
  assert.doesNotMatch(menu, /fetch\(|useHeaderAccountState|supabase/);
  assert.match(menu, /getPathname\(\{ locale, href: item.href \}\)/);
  assert.match(menu, /target="_blank" rel="noopener noreferrer"/);
  assert.match(menu, /\/assets\/branding\/logo-mark\.svg/);
  assert.match(menu, /showModal\(\)/);
  assert.match(menu, /addEventListener\('close', restoreFocus\)/);
  assert.match(menu, /openerRef\.current\?\.focus\(\)/);
  assert.match(menu, /event\.metaKey \|\| event\.ctrlKey \|\| event\.shiftKey \|\| event\.altKey/, 'saved Studio navigation should preserve modified-link browser behavior');
  assert.match(navigation, /getAppNavigationSelection\(pathname, undefined, studioVisible\)/);
  assert.match(css, /\.app-experience \.app-site-dialog\[open\] \{ display: flex; flex-direction: column;/);
  assert.match(css, /\.app-site-dialog-body \{ min-height: 0;[^}]*overflow-y: auto/);
  assert.match(css, /\.app-navigation-mobile \{ position: fixed; bottom: 0;/);
});

test('wallet retains its real billing destination and distinguishes zero from missing balances in each locale', async () => {
  const { readFileSync } = await import('node:fs');
  Object.assign(globalThis, { React });
  for (const [locale, loading, unavailable] of [['en', 'Loading…', 'Unavailable'], ['fr', 'Chargement…', 'Indisponible'], ['es', 'Cargando…', 'No disponible']]) {
    const dictionary = JSON.parse(readFileSync(`frontend/messages/${locale}.json`, 'utf8'));
    const t = (key: string, fallback: string) => key.split('.').reduce((obj, part) => obj?.[part], dictionary) ?? fallback;
    for (const [walletLoading, wallet, expected] of [[true, null, loading], [false, null, unavailable], [false, { balance: 0 }, '$0.00'], [false, { balance: 12.3 }, '$12.30']] as const) {
      const markup = renderToStaticMarkup(React.createElement(HeaderWalletStatus, { walletLoading, wallet, t, promptId: 'wallet', walletPromptOpen: false, onOpenPrompt() {}, onSchedulePromptClose() {} }));
      assert.ok(markup.includes(`aria-label="${locale === 'es' ? 'Billetera' : 'Wallet'}: ${expected}"`), `${locale}: ${expected}`);
      assert.match(markup, /href="\/billing"/);
      if (!wallet) assert.ok(!markup.includes('$0.00'));
    }
  }
  for (const [walletLoading, expected] of [[true, 'Loading…'], [false, 'Unavailable']] as const) {
    const markup = renderToStaticMarkup(React.createElement(HeaderWalletStatus, { walletLoading, wallet: null, t: () => undefined, promptId: 'wallet', walletPromptOpen: false, onOpenPrompt() {}, onSchedulePromptClose() {} }));
    assert.ok(markup.includes(`aria-label="Wallet: ${expected}"`));
  }
});

test('an isolated QA wallet cannot be mistaken for the signed-in account balance or a top-up prompt', () => {
  Object.assign(globalThis, { React });
  for (const wallet of [null, { balance: 0 }, { balance: 12.3 }]) {
    const markup = renderToStaticMarkup(React.createElement(HeaderWalletStatus, {
      localQa: true, walletLoading: !wallet, wallet, t: (_key, fallback) => fallback,
      promptId: 'wallet', walletPromptOpen: true, onOpenPrompt() {}, onSchedulePromptClose() {},
    }));
    const dom = new JSDOM(markup);
    try {
      const trigger = dom.window.document.querySelector('a')!;
      assert.match(trigger.textContent ?? '', /QA local/);
      assert.match(trigger.getAttribute('aria-label') ?? '', /QA local/);
      assert.doesNotMatch(trigger.textContent ?? '', /\$\d/);
      assert.equal(trigger.getAttribute('href'), 'https://maxvideoai.com/billing');
      assert.equal(trigger.getAttribute('target'), '_blank');
      assert.match(trigger.getAttribute('rel') ?? '', /noopener/);
      const prompt = dom.window.document.querySelector('[role="status"]')!;
      assert.match(prompt.textContent ?? '', /données de test/);
      assert.doesNotMatch(prompt.textContent ?? '', /Top up|Documents/);
      assert.equal(prompt.querySelectorAll('a').length, 1);
      assert.equal(prompt.querySelector('a')?.getAttribute('href'), 'https://maxvideoai.com/billing');
      assert.equal(prompt.querySelector('a')?.getAttribute('target'), '_blank');
    } finally {
      dom.window.close();
    }
  }
});
