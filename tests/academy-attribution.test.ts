import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import publication from '../frontend/config/mcp-publication.json';
import en from '../frontend/content/academy/en.json';
import fr from '../frontend/content/academy/fr.json';
import es from '../frontend/content/academy/es.json';
import { getMcpPublicationState } from '../frontend/lib/mcp-publication';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { getLocalizedUrl } from '../frontend/lib/metadataUrls';
import { academySeasonOne, academyPublicEntries } from '../frontend/lib/analytics/academy';
import { buildAnalyticsPageContext, withSafeAnalyticsPageContext } from '../frontend/lib/analytics/page-context';
import { projectAnalyticsLandingSurface, projectAnalyticsTouch, resolveAnalyticsTouch } from '../frontend/lib/analytics/journey';
import { sanitizeVercelAnalyticsEvent } from '../frontend/lib/analytics/vercel-context';

const siteOrigin = 'https://maxvideoai.com';
const query = 'utm_source=youtube&utm_medium=organic_video&utm_campaign=academy_s01&utm_content=';
const page = siteOrigin + '/fr/academy/reference-image';
const link = page + '?' + query + 'film_12_fr';
const input = { href: link, referrer: '', siteOrigin, landingRouteFamily: 'marketing' };
const valid = {
  source: 'youtube', medium: 'organic_video', campaign: 'academy_s01', content: 'film_12_fr',
  landingRouteFamily: 'marketing', landingSurface: '/academy/reference-image', locale: 'fr',
};

test('the browser allowlist mirrors the three editorial catalogs and effective release gates', () => {
  const paths = academyPublicEntries();
  const expected = new Set<string>();
  for (const locale of locales) {
    const source = { en, fr, es }[locale];
    assert.deepEqual(academySeasonOne, source.map(({ id, slug, group, href }) => {
      if (group === 'connect') return [id, slug, href];
      if (href.startsWith('/app/tools/')) return [id, slug, href.slice(4).split(/[?#]/)[0]];
      return [id, slug];
    }));
    for (const lesson of [undefined, ...academyLessons(locale)]) {
      const surface = academyPath(lesson);
      const path = new URL(getLocalizedUrl(locale, surface)).pathname;
      expected.add(path);
      assert.equal(paths.get(path)?.surface, surface);
      assert.equal(paths.get(path)?.locale, locale);
      assert.equal(paths.get(path)?.content, lesson ? 'film_' + lesson.id + '_' + locale : undefined);
      assert.equal(projectAnalyticsLandingSurface('marketing', surface), surface);
      assert.equal(buildAnalyticsPageContext(siteOrigin + path)?.page_path, path);
    }
  }
  assert.deepEqual(new Set(paths.keys()), expected);
  const state = getMcpPublicationState(publication);
  for (const stop of [{ renderPublicPage: false }, { indexable: false }]) {
    const blocked = academyPublicEntries({ ...state, ...stop });
    for (const item of en.filter(lesson => lesson.group === 'connect')) {
      for (const locale of locales) assert.equal(blocked.has(new URL(getLocalizedUrl(locale, academyPath(item))).pathname), false);
    }
    assert.ok(blocked.has('/fr/academy/reference-image'));
  }
  const muted = academyPublicEntries({ ...state, renderPublicPage: true, indexable: true },
    path => path !== '/tools/subtitles', path => path !== '/integrations/chatgpt');
  for (const prefix of ['', '/fr', '/es']) {
    for (const slug of ['subtitles', 'chatgpt', 'chatgpt-photo']) assert.equal(muted.has(prefix + '/academy/' + slug), false);
    for (const slug of ['video-focus', 'codex']) assert.ok(muted.has(prefix + '/academy/' + slug));
  }
});

test('each released video belongs to one localized page and one normalized journey surface', () => {
  for (const locale of locales) {
    for (const lesson of academyLessons(locale)) {
      const landingSurface = academyPath(lesson);
      const url = getLocalizedUrl(locale, landingSurface);
      const content = 'film_' + lesson.id + '_' + locale;
      const href = url + '?' + query + content + '&token=private-value#private-anchor';
      const expected = { ...valid, content, locale, landingSurface };
      const context = buildAnalyticsPageContext(href, 'https://www.youtube.com/watch?v=private-id');
      assert.deepEqual(context, {
        page_location: url, page_path: new URL(url).pathname, page_title: 'MaxVideoAI',
        page_referrer: 'https://www.youtube.com/', campaign_source: 'youtube', campaign_medium: 'organic_video',
        campaign_name: 'academy_s01', campaign_content: content,
      });
      assert.deepEqual(withSafeAnalyticsPageContext(context!), context);
      assert.deepEqual(projectAnalyticsTouch(expected), expected);
      for (const referrer of ['', 'https://www.youtube.com/']) {
        assert.deepEqual(resolveAnalyticsTouch({ ...input, href, referrer, landingSurface, locale }), expected);
      }
      assert.equal(sanitizeVercelAnalyticsEvent({ type: 'pageview', url: href })?.url, url + '?' + query + content);
    }
  }
});

test('unknown paths, downloads and noncanonical site origins cannot identify a campaign', () => {
  for (const path of [
    '/fr/academy/private-note', '/fr/academy/download/fr.md', '/academy/download/fr.md',
    '/en/academy/reference-image', '/de/academy/reference-image', '/fr/academy/reference-image/other',
    '/fr/academy/Reference-image', '/fr/academy/%72eference-image', '/fr/academy/reference-image/',
  ]) {
    const href = siteOrigin + path + '?' + query + 'film_12_fr';
    assert.equal(buildAnalyticsPageContext(href)?.page_path, '/other', path);
    assert.equal(projectAnalyticsLandingSurface('marketing', path), undefined, path);
    assert.equal(resolveAnalyticsTouch({ ...input, href }).source, 'direct', path);
  }
  for (const prefix of [
    'https://www.maxvideoai.com', 'https://maxvideoai.com:8443', 'http://maxvideoai.com',
    'https://maxvideoai.com.example', 'https://guest@maxvideoai.com', 'http://localhost:4789',
  ]) {
    const href = link.replace(siteOrigin, prefix);
    assert.equal(buildAnalyticsPageContext(href)?.campaign_name, undefined, prefix);
    assert.equal(resolveAnalyticsTouch({ ...input, href, siteOrigin: new URL(href).origin }).source, 'direct', prefix);
  }
  for (const mismatch of [{ siteOrigin: 'https://elsewhere.test' }, { locale: 'en' },
    { landingRouteFamily: 'workspace' }, { landingSurface: '/academy/text-to-video' }]) {
    assert.equal(resolveAnalyticsTouch({ ...input, ...mismatch }).source, 'direct');
  }
});

test('only exact UTM values match, other traffic keeps its real referrer or direct classification', () => {
  const rejected = [
    link.replace('/reference-image', ''), link.replace('/reference-image', '/text-to-video'),
    link.replace('/fr/', '/es/'), link.replace('/fr/', '/'), link.replace('/fr/academy/reference-image', '/pricing'),
    link.replace('youtube', 'YouTube'), link.replace('youtube', 'youtub%21e'),
    link.replace('organic_video', 'Organic_video'), link.replace('academy_s01', 'Academy_s01'),
    link.replace('academy_s01', 'academy_s02'), link.replace('utm_campaign', 'UTM_CAMPAIGN'),
    link.replace('utm_content=', 'utm_term='), link.replace('&utm_content=film_12_fr', ''),
    link + '&utm_source=youtube', link + '&UTM_CONTENT=private', link + '&utm_term=private',
    ...['film_12_es', 'film_12_FR', 'FILM_12_fr', 'film_11_fr', 'film_012_fr', 'film_00_fr', 'film_41_fr',
      'film_12_fr%21', '+film_12_fr', 'film_12_fr%20', 'film_12_ｆｒ'].map(id => link.replace('film_12_fr', id)),
  ];
  for (const href of rejected) {
    assert.equal(buildAnalyticsPageContext(href)?.campaign_source, undefined, href);
    assert.equal(resolveAnalyticsTouch({ ...input, href }).source, 'direct', href);
    for (const [referrer, source, medium] of [
      ['https://www.youtube.com/', 'youtube.com', 'referral'], ['https://www.google.es/', 'google', 'organic'],
    ]) {
      const result = resolveAnalyticsTouch({ ...input, href, referrer });
      assert.deepEqual([result.source, result.medium, result.campaign, result.content], [source, medium, undefined, undefined], href);
    }
  }
});

test('tampered first and last touches fail closed without changing unrelated acquisition sources', () => {
  for (const bad of [
    { source: 'YouTube' }, { medium: 'Organic_video' }, { campaign: 'Academy_s01' },
    { locale: 'es' }, { locale: undefined }, { landingSurface: '/academy' }, { landingSurface: '/fr/academy/reference-image' },
    { landingSurface: '/academy/text-to-video' }, { landingRouteFamily: 'workspace' },
    { content: 'film_12_FR' }, { content: 'film_12_fr!' }, { content: 'film_13_fr' },
    { referrerHost: 'youtube.com' }, { token: 'private' },
    { source: 'youtube.com', medium: 'referral', referrerHost: 'youtube.com' },
  ]) assert.equal(projectAnalyticsTouch({ ...valid, ...bad }), null, JSON.stringify(bad));
  const referral = { source: 'youtube.com', medium: 'referral', referrerHost: 'youtube.com', landingRouteFamily: 'marketing' };
  assert.deepEqual(projectAnalyticsTouch(referral), referral);
  assert.equal(projectAnalyticsTouch({ ...referral, content: 'film_12_fr' }), null);
  assert.equal(projectAnalyticsTouch({ ...referral, campaign: 'Academy_s01' }), null);
  for (const [source, medium, campaign, content] of [
    ['youtube', 'paid_video', 'claude_desktop_clip_20261005', 'result_horizontal48'],
    ['github', 'repository', 'maxvideoai_product', 'hero_try'],
    ['reddit', 'organic_social', 'community_pilot', 'mcp_quote'],
  ]) {
    const href = page + '?' + new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: campaign, utm_content: content });
    const touch = resolveAnalyticsTouch({ ...input, href });
    assert.deepEqual(touch, { source, medium, campaign, content, landingRouteFamily: 'marketing' });
    assert.deepEqual(projectAnalyticsTouch(touch), touch);
    assert.equal(buildAnalyticsPageContext(href)?.campaign_name, campaign);
  }
  const href = page + '?utm_source=chatgpt.com';
  assert.equal(buildAnalyticsPageContext(href)?.campaign_source, 'chatgpt.com');
  assert.equal(resolveAnalyticsTouch({ ...input, href }).source, 'direct');
});
