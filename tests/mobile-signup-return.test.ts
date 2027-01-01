import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { middleware } from '../frontend/middleware';
import { GET } from '../frontend/app/auth/callback/route';

const start = 'http://127.0.0.1:3210/auth/callback?flow=mobile-signup';
const code = 'qa-join-20270101';

test('email signup returns to the device that owns the verifier after locale cleanup', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected network request'); });
  for (const locale of ['en', 'fr', 'es']) {
    const localized = await middleware(new NextRequest(start + '&code=' + code + '&lang=' + locale));
    const cleaned = localized.headers.get('location');
    assert.ok(cleaned);
    const cookie = localized.cookies.get('mvid_locale');
    assert.equal(cookie?.value, locale);
    const response = await GET(new NextRequest(cleaned, { headers: { cookie: 'mvid_locale=' + locale } }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/);
    const html = await response.text();
    assert.ok(html.includes('lang="' + locale + '"'));
    assert.ok(html.includes('href="maxvideoai://auth/confirm?code=' + code + '"'));
    assert.ok(html.includes('href="/login?mode=signin&amp;lang=' + locale + '"'));
  }
  assert.equal(calls.mock.callCount(), 0);
});

test('missing, ambiguous and expired mobile confirmations still offer sign-in without forwarding codes', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected network request'); });
  for (const q of ['', 'code=short', 'code=' + code + '&error=expired', 'code=' + code + '&error_code=expired',
    'code=' + code + '&code=second-token', 'code=' + code + '&flow=signup', 'code=' + code + '&error_description=expired']) {
    const response = await GET(new NextRequest(start + '&lang=es&' + q));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes('/login?mode=signin&amp;lang=es'));
    assert.ok(!html.includes('maxvideoai://') && !html.includes(code));
    assert.equal(response.headers.get('set-cookie'), null);
  }
  assert.equal(calls.mock.callCount(), 0);
});
