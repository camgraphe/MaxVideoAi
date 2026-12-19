import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from '../frontend/node_modules/next/server';
import { handleStudioMarketingEntry } from '../frontend/app/api/studio/marketing-entry/_lib/handle-studio-marketing-entry';

const request = () => new NextRequest('http://localhost/api/studio/marketing-entry?starter=product-ad');

test('Studio marketing entry sends admins to the allowlisted starter and members back to the app', async () => {
  const admin = await handleStudioMarketingEntry(request(), async () => ({ ok: true, userId: 'admin-user' }));
  const member = await handleStudioMarketingEntry(request(), async () => ({ ok: false, status: 403, error: 'FORBIDDEN' }));

  assert.equal(admin.status, 307);
  assert.equal(admin.headers.get('location'), '/app/studio?starter=product-ad');
  assert.equal(member.status, 307);
  assert.equal(member.headers.get('location'), '/app');
  assert.equal(admin.headers.get('cache-control'), 'private, no-store');
});

test('Studio marketing entry opens the anonymous demonstration and hides a disabled Studio', async () => {
  const anonymous = await handleStudioMarketingEntry(request(), async () => ({ ok: false, status: 401, error: 'UNAUTHORIZED' }));
  const disabled = await handleStudioMarketingEntry(request(), async () => ({ ok: false, status: 404, error: 'NOT_FOUND' }));

  assert.equal(anonymous.headers.get('location'), '/app/studio?starter=product-ad');
  assert.equal(disabled.headers.get('location'), '/app');
});

test('Studio public entry carries the requested language through account entry without trusting arbitrary values', async () => {
  for (const lang of ['en', 'fr', 'es']) {
    const response = await handleStudioMarketingEntry(
      new NextRequest(`http://localhost/api/studio/marketing-entry?lang=${lang}&starter=product-ad`),
      async () => ({ ok: false, status: 401, error: 'UNAUTHORIZED' }),
    );
    const destination = new URL(response.headers.get('location')!, 'https://maxvideoai.local');
    assert.equal(destination.pathname, '/app/studio');
    assert.equal(destination.searchParams.get('lang'), lang);
    assert.equal(destination.searchParams.get('starter'), 'product-ad');
  }
  const invalid = await handleStudioMarketingEntry(
    new NextRequest('http://localhost/api/studio/marketing-entry?lang=outside&starter=unknown'),
    async () => ({ ok: false, status: 401, error: 'UNAUTHORIZED' }),
  );
  const destination = new URL(invalid.headers.get('location')!, 'https://maxvideoai.local');
  assert.equal(destination.searchParams.get('lang'), null);
  assert.equal(destination.pathname, '/app/studio');
});


test('general Studio entry opens a neutral conversation in each language', async () => {
  for (const lang of ['en', 'fr', 'es']) {
    const response = await handleStudioMarketingEntry(new NextRequest(`http://localhost/api/studio/marketing-entry?lang=${lang}`), async () => ({ok:false,status:401,error:'UNAUTHORIZED'}));
    const target = new URL(response.headers.get('location')!, 'https://maxvideoai.local');
    assert.equal(target.pathname, '/app/studio');
    assert.equal(target.searchParams.get('lang'), lang);
    assert.equal(target.searchParams.get('starter'), null);
  }
});

test('idea handoffs ignore duplicate keys and separate top-up access from new conversations',async()=>{
  const entry=(query:string,loggedIn:boolean)=>handleStudioMarketingEntry(new NextRequest('http://localhost/api/studio/marketing-entry?lang=en&'+query),
    async()=>loggedIn?{ok:true,userId:'test-member'}:{ok:false,status:401,error:'UNAUTHORIZED'});
  const location=(r:Response)=>new URL(r.headers.get('location')!, 'https://example.test');
  for (const id of ['music','series','site','youtube','edit','modify']) {
    for (const loggedIn of [false,true]) {
      const route = location(await entry('starter=idea-'+id+'&message=unchecked&action=generate',loggedIn));
      assert.equal(route.pathname,'/app/studio');
      assert.equal(route.searchParams.get('starter'),'idea-'+id);
      assert.equal(route.searchParams.has('message') || route.searchParams.has('action'),false);
      assert.equal(route.searchParams.get('lang'),loggedIn ? null : 'en');
    }
  }
  assert.equal(location(await entry('starter=idea-modify',true)).search,'?starter=idea-modify');
  assert.equal(location(await entry('starter=idea-animate',false)).searchParams.get('starter'),'idea-animate');
  assert.equal(location(await entry('starter=idea-animate&starter=idea-image',true)).search,'');
  assert.equal(location(await entry('panel=credits&panel=credits',true)).search,'');
  assert.equal(location(await entry('panel=credits&starter=idea-board',true)).search,'?starter=idea-board');
  for (const suffix of ['&example=demo','&continueDraft=pending','&starter=','&panel=credits']) {
    assert.equal(location(await entry('panel=credits'+suffix,false)).pathname,'/app/studio');
  }
  const topup=await entry('panel=credits&amount=100&action=purchase_pack',true);
  assert.equal(topup.headers.get('location'),'/app/studio?panel=credits');
  assert.equal(topup.headers.get('cache-control'),'private, no-store');
  const guest=location(await entry('panel=credits',false));
  assert.equal(guest.pathname,'/login');
  assert.equal(guest.searchParams.get('mode'),'signin');
  assert.equal(guest.searchParams.get('next'),'/app/studio?panel=credits');
});
