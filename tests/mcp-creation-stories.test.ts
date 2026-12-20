import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import filmSources from '../frontend/components/marketing/mcp/showcase/film-sources.json';
import { McpPageView } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_components/McpPageView';
import { getMcpPageCopy } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-page-copy';
import { getMcpCompatibilityEvidence } from '../frontend/app/(localized)/[locale]/(marketing)/mcp/_lib/mcp-compatibility';
import { IntegrationPageView } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_components/IntegrationPageView';
import { getIntegrationCopy } from '../frontend/app/(localized)/[locale]/(marketing)/integrations/_lib/integration-copy';

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const live = { renderPublicPage: true, connectionAvailable: true, indexable: true, showTrialClaim: false, showPaidGenerationClaim: true, showReferenceClaim: true };
const compatibility = getMcpCompatibilityEvidence();

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`${locale}: hub renders a single player with two explicit edits and three linked sources`, () => {
    const html = renderToStaticMarkup(React.createElement(McpPageView, { locale, compatibility, copy: getMcpPageCopy(locale), publication: live }));
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const videos = [...dom.window.document.querySelectorAll('video')];
    assert.equal(videos.length, 1);
    const section = dom.window.document.querySelector('#creative-examples')!;
    assert.equal(section.querySelectorAll('[data-creation-film="follow-the-red"]').length, 1);
    assert.equal(videos[0].getAttribute('src'), filmSources['red-10']);
    assert.match(filmSources['red-10'], /^https:\/\/media\.maxvideoai\.com\/marketing\/assistant-films\/[a-f0-9]{64}\.mp4$/);
    const choices = [...section.querySelectorAll('button[aria-pressed]')];
    assert.deepEqual(choices.map(el => el.getAttribute('aria-pressed')), ['true', 'false']);
    assert.deepEqual(choices.map(el => el.querySelector('time')?.getAttribute('datetime')), ['PT10S', 'PT8S']);
    assert.deepEqual([...section.querySelectorAll('.mcp-edit-clips a')].map(el => el.getAttribute('href')), [
      '/video/wan-3-passing-lane', '/video/kling-4-0-above-the-bowl', '/video/magi-2-ink-escape',
    ]);
    const prefix = locale === 'en' ? '' : '/' + locale;
    assert.equal(section.querySelector('.mcp-edit-links a')?.getAttribute('href'),
      prefix + (locale === 'es' ? '/integraciones/codex' : '/integrations/codex'));
    assert.match(section.querySelector('dialog')?.textContent || '', /FFmpeg/);
    assert.doesNotMatch(html, /the-hat-stays|main-character|daylight-afterparty|The Hat Stays|Main Character|Daylight Afterparty/i);
    for (const tag of videos) {
      assert.equal(tag.preload, 'none');
      assert.equal(tag.controls, true);
      assert.equal(tag.getAttribute('poster'), null);
      assert.equal(tag.hasAttribute('data-deferred-poster'), true);
      assert.equal(tag.autoplay, false);
    }
    dom.window.close();
    assert.match(html, /id="creative-examples"/);
    assert.match(html, /Codex/);
  });
  test(`${locale}: host pages keep local editing evidence distinct from ChatGPT and Claude validation`, () => {
    for (const client of ['codex', 'chatgpt', 'claude'] as const) {
      const html = renderToStaticMarkup(React.createElement(IntegrationPageView, { locale, compatibility: compatibility.clients[client]!, copy: getIntegrationCopy(locale, client), publication: live }));
      assert.doesNotMatch(html, /the-hat-stays|main-character|daylight-afterparty|The Hat Stays|Main Character|Daylight Afterparty/i);
      if (client === 'codex') {
        assert.equal((html.match(/data-creation-film/g) ?? []).length, 1);
        assert.match(html, /id="setup"/);
        assert.match(html, /class="mcp-edit-links"[^]*?href="#setup"/);
      } else {
        assert.doesNotMatch(html, /data-creation-film/);
        assert.match(html, new RegExp(`href="${locale === 'en' ? '' : `/${locale}`}/mcp#creative-examples"`));
        assert.match(html, /data-creation-host-scope/);
      }
    }
  });
}

test('disabled paid workflow never exposes the creation examples or their host bridge', () => {
  const publication = { ...live, connectionAvailable: false, showPaidGenerationClaim: false };
  const hub = renderToStaticMarkup(React.createElement(McpPageView, { locale: 'en', compatibility, copy: getMcpPageCopy('en'), publication }));
  assert.doesNotMatch(hub, /data-creation-film|data-creation-host-scope/);
  for (const client of ['codex', 'chatgpt', 'claude'] as const) {
    const html = renderToStaticMarkup(React.createElement(IntegrationPageView, { locale: 'en', compatibility: compatibility.clients[client]!, copy: getIntegrationCopy('en', client), publication }));
    assert.doesNotMatch(html, /data-creation-film|data-creation-host-scope/);
  }
});

for (const locale of ['en', 'fr', 'es'] as const) {
 test(`${locale}: ChatGPT production checkpoint and untested paid-generation limit stay visible outside setup disclosures`, () => {
  const html = renderToStaticMarkup(React.createElement(IntegrationPageView, { locale, compatibility: compatibility.clients.chatgpt!, copy: getIntegrationCopy(locale, 'chatgpt'), publication: live }));
  assert.match(html, /data-mcp-connection-scope/);
  const scope = html.match(/<aside data-mcp-connection-scope[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? '';
  const checkpoint = {
    en: { date: /19 October 2026/, limit: /New paid generation, inline playback, token refresh and revocation\/reconnect were not tested/ },
    fr: { date: /19 octobre 2026/, limit: /Nouvelle génération payante, lecture intégrée, rafraîchissement du jeton et révocation\/reconnexion non testés/ },
    es: { date: /19 de octubre de 2026/, limit: /No se probaron nueva generación de pago, reproducción integrada, renovación del token ni revocación\/reconexión/ },
  }[locale];
  assert.match(scope, checkpoint.date);
  assert.match(scope, /Pro/);
  assert.match(scope, /OAuth/);
  assert.match(scope, checkpoint.limit);
  assert.doesNotMatch(scope, /<details/);
 });
}
