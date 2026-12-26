import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyContactToken } from '../frontend/server/contact-protection';

test('contact accepts only single-use verification for its own action and hostname', async t => {
  const provider = globalThis.fetch;
  t.after(() => {globalThis.fetch = provider;});
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(init?.cache, 'no-store');
    const body = init?.body as URLSearchParams;
    assert.equal(body.get('remoteip'), '192.0.2.2');
    const token = body.get('response');
    if (token === 'offline') throw new Error('offline');
    return Response.json({
      success: token !== 'spent', action: token === 'wrong' ? 'checkout' : 'contact',
      hostname: token === 'foreign' ? 'foreign.example' : 'maxvideoai.com',
    });
  };
  const verify = (token: unknown) => verifyContactToken(token, 'maxvideoai.com', {secret:'fixture', ip:'192.0.2.2'});
  for (const invalid of [undefined, '', {}, 'x'.repeat(2049)]) assert.equal((await verify(invalid))?.status,403);
  assert.equal(calls,0);
  for (const invalid of ['spent','wrong','foreign']) assert.equal((await verify(invalid))?.status,403);
  assert.equal((await verify('offline'))?.status,503);
  assert.equal(await verify('fresh'),null);
});
