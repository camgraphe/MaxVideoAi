import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { middleware } from '../frontend/middleware.ts';

const root = process.cwd();
const marketingLayoutPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/layout.tsx');

test('marketing layout keeps account lookup out of the cacheable public shell', () => {
  const source = readFileSync(marketingLayoutPath, 'utf8');

  assert.doesNotMatch(source, /getMarketingAuthSnapshot/);
  assert.doesNotMatch(source, /@\/server\/marketing-auth/);
  assert.match(source, /<MarketingNav navigation=\{marketingHeaderNavigation\}\s*\/>/);
});

test('canonical localized marketing pages do not set locale cookies in middleware', async () => {
  const response = await middleware(new NextRequest('https://maxvideoai.com/fr'));

  assert.equal(response.headers.get('set-cookie'), null);
});

test('canonical localized marketing pages receive cache headers on the middleware response', async () => {
  for (const url of [
    'https://maxvideoai.com/fr',
    'https://maxvideoai.com/fr/tarifs',
    'https://maxvideoai.com/fr/modeles/veo-3-1',
  ]) {
    const response = await middleware(new NextRequest(url));

    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    assert.equal(
      response.headers.get('vercel-cdn-cache-control'),
      'max-age=300, stale-while-revalidate=60'
    );
  }
});

test('default homepage receives cache headers on the middleware response', async () => {
  const response = await middleware(new NextRequest('https://maxvideoai.com/'));

  assert.equal(response.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  assert.equal(
    response.headers.get('vercel-cdn-cache-control'),
    'max-age=300, stale-while-revalidate=60'
  );
});

test('cache-safe English pricing and model pages receive the middleware CDN policy', async () => {
  for (const url of [
    'https://maxvideoai.com/pricing',
    'https://maxvideoai.com/models',
    'https://maxvideoai.com/models/veo-3-1',
    'https://maxvideoai.com/academy',
    'https://maxvideoai.com/fr/academy/choose-model',
    'https://maxvideoai.com/es/academy/text-to-video',
  ]) {
    const response = await middleware(new NextRequest(url));

    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    assert.equal(
      response.headers.get('vercel-cdn-cache-control'),
      'max-age=300, stale-while-revalidate=60'
    );
  }
});

test('logout, authorization, non-idempotent and non-approved requests do not receive middleware cache eligibility', async () => {
  for (const url of [
    'https://maxvideoai.com/pricing',
    'https://maxvideoai.com/models',
    'https://maxvideoai.com/models/veo-3-1',
    'https://maxvideoai.com/academy',
    'https://maxvideoai.com/fr/academy/choose-model',
    'https://maxvideoai.com/es/academy/text-to-video',
  ]) {
    const personalizedResponse = await middleware(
      new NextRequest(url, {
        headers: { cookie: 'mv_logout_intent=1' },
      })
    );
    const postResponse = await middleware(
      new NextRequest(url, { method: 'POST' })
    );
    const authorizedResponse = await middleware(
      new NextRequest(url, { headers: { authorization: 'Bearer test-only' } })
    );

    assert.equal(personalizedResponse.headers.get('vercel-cdn-cache-control'), 'no-store');
    assert.equal(personalizedResponse.headers.get('vary'), '*');
    assert.equal(postResponse.headers.get('vercel-cdn-cache-control'), null);
    assert.equal(authorizedResponse.headers.get('vercel-cdn-cache-control'), null);
  }

  for (const path of ['/academy/download/en.md', '/academy/a/b', '/es/academy/a/b', '/academy-other']) {
    const response = await middleware(new NextRequest('https://maxvideoai.com' + path));
    assert.equal(response.headers.get('vercel-cdn-cache-control'), null, path);
  }
  const examplesResponse = await middleware(
    new NextRequest('https://maxvideoai.com/examples/seedance')
  );

  assert.equal(examplesResponse.headers.get('vercel-cdn-cache-control'), null);
});

test('tracking URLs retain noindex while sharing the public per-URL cache policy', async () => {
  for (const path of [
    '/?utm_custom=campaign',
    '/pricing?UTM_Source=campaign',
    '/fr/tarifs?gclid=test-only',
    '/es/precios?utm_custom=campaign',
    '/fr/modeles/veo-3-1?UTM_Source=campaign',
    '/es/modelos/veo-3-1?fbclid=test-only',
    '/models/veo-3-1?fbclid=test-only',
  ]) {
    const response = await middleware(new NextRequest(`https://maxvideoai.com${path}`));
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow', path);
    assert.equal(response.headers.get('vercel-cdn-cache-control'), 'max-age=300, stale-while-revalidate=60', path);
    assert.equal(response.headers.get('set-cookie'), null, path);
  }
});

test('middleware-produced redirects and logout cookie clearing emit no-store headers', async () => {
  for (const path of ['/pricing?lang=fr', '/pricing?code=test-only']) {
    const response = await middleware(new NextRequest(`https://maxvideoai.com${path}`));
    assert.ok(response.status >= 300 && response.status < 400, path);
    assert.equal(response.headers.get('vercel-cdn-cache-control'), 'no-store', path);
    assert.equal(response.headers.get('vary'), '*', path);
  }
});
