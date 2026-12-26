import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { getAnalyticsRouteContext } from '../frontend/lib/analytics-route';
import { projectAnalyticsTouch, resolveAnalyticsTouch } from '../frontend/lib/analytics/journey';
import { prepareBrowserAnalyticsEvents, readAnalyticsJourney, readWalletAnalyticsJourney } from '../frontend/lib/analytics/journey-browser';
import { ANALYTICS_JOURNEY_STORAGE_KEY } from '../frontend/lib/analytics/journey-contract';
import { sendPreparedAnalyticsEvents } from '../frontend/lib/analytics/ordered-events';
import { buildTopupAttributionGa4Params, buildWalletAttributionMetadata, normalizeWalletAttribution } from '../frontend/server/wallet-attribution';

const siteOrigin = 'https://maxvideoai.com';
const clips = [
  '/video/seedance-2-6-bank-heist-dialogue?utm_source=youtube&utm_medium=organic_video&utm_campaign=seedance26&utm_content=dialogue',
  '/video/seedance-2-6-plane-to-beach-tracking-shot?utm_source=youtube&utm_medium=organic_video&utm_campaign=seedance26&utm_content=bag',
  '/models/seedance-2-6?utm_source=youtube&utm_medium=organic_video&utm_campaign=seedance26&utm_content=model',
  '/models/wan-3?utm_source=youtube&utm_medium=organic_video&utm_campaign=tut_002_photo_voice&utm_content=description_cta',
  '/mcp?utm_source=youtube&utm_medium=organic_video&utm_campaign=podcast_future_of_editing&utm_content=description',
  '/models/wan-3-prime?utm_source=youtube&utm_medium=organic_video&utm_campaign=podcast_future_of_editing&utm_content=model_details',
  '/models/minimax-h3?utm_source=youtube&utm_medium=organic_video&utm_campaign=c08_rework',
  '/mcp?utm_source=youtube&utm_medium=organic_video&utm_campaign=mcp_make_it_move&utm_content=long_description',
  '/?utm_source=youtube&utm_medium=organic_video&utm_campaign=astra_20_film&utm_content=description',
];
function resolve(href: string, referrer = '') {
  return resolveAnalyticsTouch({
    href, referrer, siteOrigin,
    landingRouteFamily: getAnalyticsRouteContext(new URL(href).pathname).family, locale: 'en',
  });
}

function visit(href: string, referrer: string, run: (dom: JSDOM) => void) {
  const dom = new JSDOM('<html lang="en"></html>', { url: href, ...(referrer ? {referrer} : {}) });
  const globals = ['window', 'document'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: dom.window });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: dom.window.document });
  (dom.window as unknown as Window).__mvaiCommercialAnalyticsPending = false;
  try { run(dom); } finally {
    dom.window.close();
    for (const [key, desc] of globals) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

for (const path of clips) {
  const href = siteOrigin + path;
  const url = new URL(href);
  const campaign = url.searchParams.get('utm_campaign')!;
  const content = url.searchParams.get('utm_content') ?? undefined;
  test(`exact film attribution from page to browser, first output and wallet: ${campaign} / ${content ?? '-'}`, () => {
    for (const referrer of ['', 'https://www.youtube.com/']) {
      const touch = resolve(href, referrer);
      assert.equal(touch.source, 'youtube');
      assert.equal(touch.medium, 'organic_video');
      assert.equal(touch.campaign, campaign);
      assert.equal(touch.content, content);
      assert.deepEqual(projectAnalyticsTouch(touch), touch);
      assert.equal(projectAnalyticsTouch({ ...touch, locale: 'fr' }), null);
      assert.equal(projectAnalyticsTouch({ ...touch, landingSurface: '/pricing' }), null);
      assert.equal(projectAnalyticsTouch({ ...touch, referrerHost: 'youtube.com' }), null);
      const privateInput = new URL(href);
      privateInput.searchParams.set('token', 'private-query');
      privateInput.hash = '#private-section';
      visit(privateInput.href, referrer, dom => {
        const { localStorage, document } = dom.window;
        assert.deepEqual(prepareBrowserAnalyticsEvents('page_view'), []);
        assert.equal(localStorage.getItem(ANALYTICS_JOURNEY_STORAGE_KEY), null);
        localStorage.setItem('mv-consent-analytics', 'granted');
        const page = prepareBrowserAnalyticsEvents('page_view', { route_family: touch.landingRouteFamily });
        const original = readAnalyticsJourney();
        assert.equal(original?.firstTouch.campaign, campaign);
        const navigate = (next: string, previous: string) => {
          dom.reconfigure({ url: siteOrigin + next });
          Object.defineProperty(document, 'referrer', {configurable: true, value: previous});
          return prepareBrowserAnalyticsEvents('page_view', {
            route_family: getAnalyticsRouteContext(next).family,
          });
        };
        document.documentElement.lang = 'fr';
        navigate('/fr', href);
        navigate('/login', siteOrigin + '/fr');
        navigate('/app', 'https://accounts.google.com/');
        const login = prepareBrowserAnalyticsEvents('login_completed', {route_family:'auth'});
        assert.equal(login.at(-1)?.payload.first_touch_campaign, campaign);
        const start = prepareBrowserAnalyticsEvents('generation_started', {route_family: 'workspace'});
        const completed = () => prepareBrowserAnalyticsEvents('generation_completed', {
          route_family: 'workspace', job_id: 'job_00000000-0000-4000-8000-000000000001',
          generation_sequence: start.at(-1)?.payload.generation_sequence, payment_status: 'paid_wallet',
        });
        const first = completed();
        assert.equal(first.filter(e => e.event === 'first_media_completed_in_journey').length, 1);
        assert.equal(completed().filter(e => e.event === 'first_media_completed_in_journey').length, 0);
        const calls: {event: string; payload: Record<string, unknown>}[] = [];
        sendPreparedAnalyticsEvents((_command, name, payload) => calls.push({
          event: String(name), payload: payload as Record<string, unknown>,
        }), [...page, ...start, ...first]);
        const pageView = calls.find(c => c.event === 'page_view')?.payload;
        assert.equal(pageView?.campaign_name, campaign);
        assert.equal(pageView?.campaign_content, content);
        if (url.pathname.startsWith('/video/')) assert.equal(pageView?.page_path, '/video/:video');
        const media = calls.find(c => c.event === 'first_media_completed_in_journey')?.payload;
        assert.equal(media?.first_touch_campaign, campaign);
        assert.equal(media?.first_touch_content, content);
        assert.equal(media?.last_touch_campaign, campaign);
        assert.equal(media?.campaign_name, undefined);
        assert.equal(readAnalyticsJourney()?.journeyId, original?.journeyId);
        const wallet = readWalletAnalyticsJourney();
        assert.equal(normalizeWalletAttribution(wallet, false), null);
        const normalized = normalizeWalletAttribution(wallet, true);
        assert.ok(normalized);
        const metadata = buildWalletAttributionMetadata(normalized);
        assert.equal(metadata.first_touch_campaign, campaign);
        assert.equal(metadata.first_touch_content, content);
        const receiptFields = buildTopupAttributionGa4Params(metadata);
        assert.equal(receiptFields.first_touch_campaign, campaign);
        assert.equal(receiptFields.first_touch_content, content);
        assert.equal(receiptFields.last_touch_campaign, campaign);
        assert.doesNotMatch(JSON.stringify([calls, metadata, readAnalyticsJourney()]), /private-query|private-section|utm_|bank-heist-dialogue|plane-to-beach/);
        localStorage.removeItem('mv-consent-analytics');
        assert.equal(readWalletAnalyticsJourney(), null);
        assert.equal(localStorage.getItem(ANALYTICS_JOURNEY_STORAGE_KEY), null);
      });
    }
  });
  test(`fall back for wrong destination or unapproved fields: ${campaign} / ${content ?? '-'}`, () => {
    for (const candidate of [
      href.replace(siteOrigin, 'https://other.example'),
      href.replace(url.pathname + '?', '/pricing?'),
      href.replace('organic_video', 'Organic_video'),
      href.replace('youtube', ' YouTube '),
      href.replace(campaign, campaign + '.other'),
      href.replace('utm_medium=', 'UTM_MEDIUM='),
      href.replace('utm_medium=', 'utm_source=youtube&utm_medium='),
      href.replace('utm_medium=', 'utm_term=private&utm_medium='),
      href.replace('utm_medium=', 'utm_content=private&utm_medium='),
      href.replace('utm_source=youtube&', ''),
      href.replace('utm_campaign=', 'utm_campaign=%20'),
      href.replace('https://', 'https://user@'),
    ]) {
      assert.equal(resolve(candidate).source, 'direct', candidate);
      assert.equal(resolve(candidate, 'https://www.youtube.com/').medium, 'referral');
    }
    assert.equal(resolve(siteOrigin + url.pathname + url.hash).campaign, undefined);
  });
}

test('untagged links and proposals absent from the published set keep their existing attribution', () => {
  for (const path of [
    '/integrations/chatgpt#edit-video',
    '/app?engine=happywan&mode=v2v&lang=en',
    '/integrations/chatgpt?utm_source=youtube&utm_medium=organic_video&utm_campaign=films_dec26&utm_content=hands_off#edit-video',
    '/integrations/chatgpt?utm_source=youtube&utm_medium=organic_video&utm_campaign=films_dec26&utm_content=by_the_shot#setup',
    '/integrations/chatgpt?utm_source=youtube&utm_medium=organic_video&utm_campaign=films_dec26&utm_content=sound_on#social-ads',
    '/models/happywan?utm_source=youtube&utm_medium=organic_video&utm_campaign=films_dec26&utm_content=low_budget#capability-references',
    '/studio?utm_source=youtube&utm_medium=organic_video&utm_campaign=films_dec26&utm_content=the_escape#change-a-shot',
  ]) {
    for (const referrer of ['', 'https://www.youtube.com/']) {
      const touch = resolve(siteOrigin + path, referrer);
      assert.equal(touch.campaign, undefined);
      assert.equal(touch.content, undefined);
      assert.equal(touch.medium, referrer ? 'referral' : 'none');
    }
  }
});

test('the two Seedance examples cannot exchange content tags or reuse the model tag', () => {
  for (const path of clips.slice(0, 3)) {
    const url = new URL(siteOrigin + path);
    for (const alternative of ['model', 'bag', 'dialogue']) {
      const changed = new URL(url);
      changed.searchParams.set('utm_content', alternative);
      if (changed.href === url.href) continue;
      assert.equal(resolve(changed.href).campaign, undefined);
      assert.equal(resolve(changed.href, 'https://www.youtube.com/').campaign, undefined);
    }
  }
});
