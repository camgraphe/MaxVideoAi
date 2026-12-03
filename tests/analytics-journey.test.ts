import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAnalyticsTouch, createAnalyticsJourneyRecord, prepareJourneyEvents, projectAllowedAnalyticsPayload, resolveAnalyticsTouch } from '../frontend/lib/analytics/journey';

import { creatorReferralDestination } from '../frontend/lib/creator-referral';
import { buildTopupAttributionGa4Params, buildWalletAttributionMetadata, normalizeWalletAttribution } from '../frontend/server/wallet-attribution';

const route = { landingRouteFamily: 'marketing', landingSurface: '/pricing', locale: 'en' };
const uuid = '7df6d42a-4b70-4eca-82fe-3a320c4a6eb9';

test('resolution prioritizes campaign, organic, referral, then direct', () => {
  const campaign = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/pricing?utm_source=Google&utm_medium=CPC&utm_campaign=Launch&utm_content=Hero&utm_term=private', referrer: 'https://partner.example/post', siteOrigin: 'https://maxvideoai.com', ...route });
  assert.deepEqual(campaign, { source: 'google', medium: 'cpc', campaign: 'Launch', content: 'Hero', ...route });
  assert.equal(resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: 'https://www.google.com/search?q=x', siteOrigin: 'https://maxvideoai.com', ...route }).medium, 'organic');
  assert.equal(resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: 'https://partner.example/post', siteOrigin: 'https://maxvideoai.com', ...route }).medium, 'referral');
  assert.equal(resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route }).source, 'direct');
});

test('a Creator referral survives signup and Stripe attribution without accepting arbitrary tracking codes', () => {
  const origin = 'https://maxvideoai.com';
  const code = '44ab'.repeat(6);
  const input = {
    href: origin + creatorReferralDestination(code),
    referrer: '',
    siteOrigin: origin,
    ...route,
  };
  const touch = resolveAnalyticsTouch(input);
  assert.deepEqual(touch, { source: 'creator', medium: 'referral', campaign: 'creator-pilot', content: code, ...route });
  const now = Date.UTC(2026, 11, 3);
  const journey = createAnalyticsJourneyRecord({ journeyId: uuid, now, touch });
  const signup = prepareJourneyEvents(journey, 'sign_up_completed', { method: 'email' }, now + 500);
  assert.equal(signup.events.find(({ event }) => event === 'sign_up_completed')?.payload.first_touch_content, code);

  const funding = {
    version: 1,
    journeyId: journey.journeyId,
    cohortWeek: journey.cohortWeek,
    firstSource: journey.firstTouch.source,
    firstMedium: journey.firstTouch.medium,
    firstCampaign: journey.firstTouch.campaign,
    firstContent: journey.firstTouch.content,
    lastSource: 'direct',
    lastMedium: 'none',
  };
  const receipt = buildTopupAttributionGa4Params(buildWalletAttributionMetadata(normalizeWalletAttribution(funding, true)));
  assert.equal(receipt.first_touch_content, code);
  assert.equal(receipt.first_touch_campaign, 'creator-pilot');
  assert.equal(normalizeWalletAttribution(funding, false), null);
  const invalid = 'https://example.test/receipt';
  assert.equal(normalizeWalletAttribution({ ...funding, firstContent: invalid }, true), null);
  assert.equal(resolveAnalyticsTouch({ ...input, href: origin + creatorReferralDestination(invalid) }).source, 'direct');
});

test('payment and authentication return domains do not replace acquisition', () => {
  for (const referrer of [
    'https://checkout.stripe.com/c/pay/cs_test_123',
    'https://accounts.google.com/o/oauth2/v2/auth',
  ]) {
    assert.deepEqual(
      resolveAnalyticsTouch({
        href: 'https://maxvideoai.com/billing?status=success',
        referrer,
        siteOrigin: 'https://maxvideoai.com',
        landingRouteFamily: 'billing',
        landingSurface: 'billing',
        locale: 'en',
      }),
      {
        source: 'direct',
        medium: 'none',
        landingRouteFamily: 'billing',
        landingSurface: 'billing',
        locale: 'en',
      },
    );
  }
});

test('URL-shaped UTM values are not persisted in attribution touches', () => {
  const maliciousSource = new URL('https://maxvideoai.com/pricing');
  maliciousSource.searchParams.set('utm_source', 'https://tracker.example/private');
  maliciousSource.searchParams.set('utm_medium', 'cpc');
  assert.deepEqual(resolveAnalyticsTouch({ href: maliciousSource.href, referrer: '', siteOrigin: 'https://maxvideoai.com', ...route }), {
    source: 'direct',
    medium: 'none',
    ...route,
  });

  const maliciousOptionalFields = new URL('https://maxvideoai.com/pricing');
  maliciousOptionalFields.searchParams.set('utm_source', 'newsletter');
  maliciousOptionalFields.searchParams.set('utm_medium', 'email');
  maliciousOptionalFields.searchParams.set('utm_campaign', 'https://tracker.example/private');
  maliciousOptionalFields.searchParams.set('utm_content', 'cta#private');
  assert.deepEqual(resolveAnalyticsTouch({ href: maliciousOptionalFields.href, referrer: '', siteOrigin: 'https://maxvideoai.com', ...route }), {
    source: 'newsletter',
    medium: 'email',
    ...route,
  });
});

test('referral hostname attribution is bounded', () => {
  const hostname = `${'a'.repeat(40)}.${'b'.repeat(40)}.example`;
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${hostname}/post`, siteOrigin: 'https://maxvideoai.com', ...route });
  assert.equal(touch.source.length, 80);
  assert.equal(touch.referrerHost?.length, 80);
  assert.equal(touch.source, touch.referrerHost);
});

test('organic classification accepts verified engines and rejects lookalikes', () => {
  const organicHosts = [
    ['www.google.com', 'google'],
    ['www.bing.com', 'bing'],
    ['search.yahoo.com', 'yahoo'],
    ['duckduckgo.com', 'duckduckgo'],
    ['www.ecosia.org', 'ecosia'],
    ['www.baidu.com', 'baidu'],
    ['yandex.ru', 'yandex'],
  ] as const;
  for (const [hostname, source] of organicHosts) {
    const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${hostname}/search`, siteOrigin: 'https://maxvideoai.com', ...route });
    assert.equal(touch.medium, 'organic');
    assert.equal(touch.source, source);
  }

  for (const hostname of ['google.partner.example', 'yahoo.partner.example', 'yandex.partner.example']) {
    const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${hostname}/post`, siteOrigin: 'https://maxvideoai.com', ...route });
    assert.equal(touch.medium, 'referral');
    assert.equal(touch.source, hostname);
  }
});

test('organic classification uses the complete hostname before bounded storage', () => {
  const googleHostname = `${'a'.repeat(40)}.${'b'.repeat(40)}.google.com`;
  const googleTouch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${googleHostname}/search`, siteOrigin: 'https://maxvideoai.com', ...route });
  assert.equal(googleTouch.medium, 'organic');
  assert.equal(googleTouch.source, 'google');
  assert.equal(googleTouch.referrerHost?.length, 80);

  const lookalikeHostname = `${'a'.repeat(40)}.${'b'.repeat(20)}.google.com.partner.example`;
  const lookalikeTouch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${lookalikeHostname}/post`, siteOrigin: 'https://maxvideoai.com', ...route });
  assert.equal(lookalikeTouch.medium, 'referral');
  assert.equal(lookalikeTouch.source.length, 80);
  assert.equal(lookalikeTouch.referrerHost?.length, 80);
});

test('google country registrable domains are organic without accepting lookalikes', () => {
  for (const hostname of ['google.ch', 'images.google.co.ch', 'www.google.com.ch']) {
    const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: `https://${hostname}/search`, siteOrigin: 'https://maxvideoai.com', ...route });
    assert.equal(touch.medium, 'organic');
    assert.equal(touch.source, 'google');
  }

  const lookalike = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: 'https://google.partner.example/post', siteOrigin: 'https://maxvideoai.com', ...route });
  assert.equal(lookalike.medium, 'referral');
});

test('first touch is immutable and identical touches do not refresh time', () => {
  const first = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/?utm_source=google&utm_medium=cpc', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const record = createAnalyticsJourneyRecord({ journeyId: uuid, now: 1_000, touch: first });
  const same = applyAnalyticsTouch(record, first, 2_000);
  assert.deepEqual(same.firstTouch, first);
  assert.equal(same.lastTouchAt, 1_000);
  const next = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/?utm_source=newsletter&utm_medium=email', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const updated = applyAnalyticsTouch(same, next, 3_000);
  assert.deepEqual(updated.firstTouch, first);
  assert.deepEqual(updated.lastTouch, next);
  assert.equal(updated.lastTouchAt, 3_000);
});

test('event preparation emits one entry and first-generation sequence', () => {
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const record = createAnalyticsJourneyRecord({ journeyId: uuid, now: Date.UTC(2026, 6, 6), touch });
  const first = prepareJourneyEvents(record, 'generation_started', { local_key: 'local-1' }, Date.UTC(2026, 6, 7));
  assert.deepEqual(first.events.map((entry) => entry.event), ['funnel_entry', 'generation_started']);
  assert.equal(first.events[1]?.payload.is_first_generation, true);
  assert.equal(first.events[1]?.payload.generation_sequence, 1);
  assert.equal(first.events[1]?.payload.acquisition_cohort, '2026-W28');
  const second = prepareJourneyEvents(first.record, 'generation_started', { local_key: 'local-2' }, Date.UTC(2026, 6, 8));
  assert.deepEqual(second.events.map((entry) => entry.event), ['generation_started']);
  assert.equal(second.events[0]?.payload.is_first_generation, false);
  assert.equal(second.events[0]?.payload.generation_sequence, 2);
});

test('topup preparation increments attempts without confusing checkout-opened', () => {
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const record = createAnalyticsJourneyRecord({ journeyId: uuid, now: Date.UTC(2026, 6, 6), touch });
  const started = prepareJourneyEvents(record, 'topup_started', {}, Date.UTC(2026, 6, 7));
  assert.equal(started.events.at(-1)?.payload.topup_sequence, 1);
  assert.equal(started.events.at(-1)?.payload.is_first_topup_attempt, true);
  const opened = prepareJourneyEvents(started.record, 'topup_checkout_opened', {}, Date.UTC(2026, 6, 7));
  assert.equal(opened.record.topupStartedCount, 1);
});

test('Studio entry measures the authenticated workspace and keeps a safe public landing distinct', () => {
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/studio', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const record = createAnalyticsJourneyRecord({ journeyId: uuid, now: 1_000, touch });
  const publicPage = prepareJourneyEvents(record, 'page_view', { route_family: 'marketing', page_path: '/studio' }, 2_000);
  assert.equal(publicPage.events.some((entry) => entry.event === 'studio_entered'), false);
  const entered = prepareJourneyEvents(publicPage.record, 'page_view', { route_family: 'workspace', page_path: '/app/studio', workspace_section: 'studio' }, 3_000);
  assert.deepEqual(entered.events.map((entry) => entry.event), ['page_view', 'studio_entered']);
  assert.equal(entered.events[0]?.payload.page_path, '/app/studio');
  assert.equal(entered.events[1]?.payload.route_family, 'workspace');
});

test('first completed media in a journey is independent of failed attempts and payment order', () => {
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/studio', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  let record = createAnalyticsJourneyRecord({ journeyId: uuid, now: 1_000, touch });
  record = prepareJourneyEvents(record, 'topup_started', {}, 2_000).record;
  record = prepareJourneyEvents(record, 'generation_started', {}, 3_000).record;
  record = prepareJourneyEvents(record, 'generation_failed', {}, 4_000).record;
  const started = prepareJourneyEvents(record, 'generation_started', {}, 5_000);
  const completed = prepareJourneyEvents(started.record, 'generation_completed', {
    ...started.events.at(-1)?.payload, job_id: 'job_7df6d42a-4b70-4eca-82fe-3a320c4a6eb9',
  }, 6_000);
  assert.deepEqual(completed.events.map((entry) => entry.event), ['generation_completed', 'first_media_completed_in_journey']);
  assert.equal(completed.events[0]?.payload.is_first_generation, false);
  assert.equal(completed.events[1]?.payload.completion_source, 'generation');
  const again = prepareJourneyEvents(completed.record, 'generation_completed', completed.events[0]?.payload, 7_000);
  assert.deepEqual(again.events.map((entry) => entry.event), ['generation_completed']);
});

test('historical uncorrelated completions cannot invent a first completed media milestone', () => {
  const touch = resolveAnalyticsTouch({ href: 'https://maxvideoai.com/', referrer: '', siteOrigin: 'https://maxvideoai.com', ...route });
  const record = createAnalyticsJourneyRecord({ journeyId: uuid, now: 1_000, touch });
  const completed = prepareJourneyEvents(record, 'generation_completed', { job_id: 'job_7df6d42a-4b70-4eca-82fe-3a320c4a6eb9' }, 2_000);
  assert.equal(completed.events.some((entry) => entry.event === 'first_media_completed_in_journey'), false);
});

test('Studio and MCP primary action attributes survive the bounded click projection', () => {
  for (const [ctaName, ctaLocation, targetFamily] of [
    ['studio_open', 'studio_hero', 'studio'], ['studio_open', 'studio_closing', 'studio'],
    ['mcp_setup_guide', 'integration_hero', 'mcp'], ['mcp_choose_integration', 'mcp_hero', 'mcp'],
  ]) {
    assert.deepEqual(projectAllowedAnalyticsPayload('cta_click', { cta_name: ctaName, cta_location: ctaLocation, target_family: targetFamily }), {
      cta_name: ctaName, cta_location: ctaLocation, target_family: targetFamily,
    });
  }
});

test('new public model identities survive generation projection without admitting private strings', () => {
  for (const [engine, mode] of [
    ['kling-v4', 'ref2v'], ['nano-banana-2-1', 'i2i'], ['kling-v4-flash', 'ref2v'],
    ['gpt-image-2-6-flare', 't2i'], ['gpt-image-2-6-sunburst', 'i2i'],
  ]) {
    assert.deepEqual(projectAllowedAnalyticsPayload('generation_started', {
      engine, mode, prompt: 'private user prompt', email: 'private@example.test',
    }), { engine, mode });
  }
  assert.deepEqual(projectAllowedAnalyticsPayload('generation_started', {
    engine: 'private user prompt', prompt: 'private user prompt', email: 'private@example.test',
  }), {});
});

test('latest Seedream page, card and generation events retain their exact public model attribution', () => {
  for (const engine of ['seedream-5-5', 'seedream-5-0-flash']) {
    assert.deepEqual(projectAllowedAnalyticsPayload('page_view', {
      page_path: `/models/${engine}`, prompt: 'private prompt', email: 'private@example.test',
    }), { page_path: `/models/${engine}` });
    assert.deepEqual(projectAllowedAnalyticsPayload('model_card_click', {
      cta_name: engine, target_family: 'models', prompt: 'private prompt', email: 'private@example.test',
    }), { cta_name: engine, target_family: 'models' });
    for (const mode of ['t2i', 'i2i']) {
      assert.deepEqual(projectAllowedAnalyticsPayload('generation_started', {
        engine, mode, route: '/app/image', prompt: 'private prompt', email: 'private@example.test',
      }), { engine, mode, route: '/app/image' });
    }
  }
});

test('Seedream attribution rejects unknown identities, false prefixes and private paths', () => {
  for (const engine of [
    'unknown-model', 'seedream-5-5-private', 'prefix-seedream-5-5',
    'seedream-5-0-flash-private', 'prefix-seedream-5-0-flash', 'seedream-5-5/private',
  ]) {
    assert.deepEqual(projectAllowedAnalyticsPayload('page_view', {
      page_path: `/models/${engine}`, email: 'private@example.test',
    }), {});
    assert.deepEqual(projectAllowedAnalyticsPayload('model_card_click', {
      cta_name: engine, email: 'private@example.test',
    }), {});
    assert.deepEqual(projectAllowedAnalyticsPayload('generation_started', {
      engine, route: `/models/${engine}`, prompt: 'private prompt', email: 'private@example.test',
    }), {});
  }
  for (const engine of ['seedream-5-5', 'seedream-5-0-flash']) {
    for (const page_path of [`/models/${engine}/private`, `/models/${engine}?token=private`, `/models/${engine}#private`]) {
      assert.deepEqual(projectAllowedAnalyticsPayload('page_view', { page_path }), {});
    }
  }
});

// Editorial CTA labels must survive projection without sending prompts or image URLs.
test('model-page CTA measurement retains bounded actions and removes private content', () => {
  for (const [cta_name, cta_location] of [
    ['open_workspace', 'model_hero'], ['open_workspace', 'model_nav'],
    ['reuse_example', 'model_prompt'], ['copy_prompt', 'model_prompt'],
    ['milo_try', 'model_prompt_guide'], ['view_pricing', 'model_pricing'],
    ['choose_model', 'model_related'], ['copy_specs', 'model_specs'], ['download_specs', 'model_specs'],
  ]) {
    assert.deepEqual(projectAllowedAnalyticsPayload('cta_click', {
      cta_name, cta_location, prompt: 'private user brief', image_url: 'https://private.example/image.png',
    }), { cta_name, cta_location });
  }
});
