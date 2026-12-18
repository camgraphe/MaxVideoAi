import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { getDb } from '../frontend/src/lib/db';
import { hasReferenceRights } from '../frontend/server/reference-rights';
import directory from '../frontend/config/mcp-openai-directory.json';
import { REFERENCE_RIGHTS_VERSION } from '../frontend/src/lib/reference-rights';
import { REFERENCE_RIGHTS_CARD } from '../frontend/src/server/mcp/reference-rights-card';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { connect, createServices, principal, addTopup, ProviderHarness, errorCode } from './helpers/mcp-paid-e2e-harness';

test('ChatGPT reference card requires a personal click and shares one account receipt across channels', async t => {
  const pg = await startDisposablePostgres('chat-reference-rights');
  const previous = { db: process.env.DATABASE_URL, signer: process.env.MCP_ACQUISITION_SIGNING_SECRET };
  process.env.DATABASE_URL = pg.databaseUrl;
  process.env.MCP_ACQUISITION_SIGNING_SECRET = randomUUID() + randomUUID();
  t.after(async () => {
    await getDb().end();
    if (previous.db === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous.db;
    if (previous.signer === undefined) delete process.env.MCP_ACQUISITION_SIGNING_SECRET; else process.env.MCP_ACQUISITION_SIGNING_SECRET = previous.signer;
    await pg.cleanup();
  });
  assert.equal(directory.oauthClientId, JSON.parse(readFileSync('plugins/maxvideoai/openai-directory.json','utf8')).oauthClient.clientId);
  await createPaidGenerationTestSchema(pg.pool);
  const a = principal(randomUUID(), directory.oauthClientId);
  const b = principal(randomUUID(), directory.oauthClientId);
  const provider = new ProviderHarness(pg.pool);
  const services = createServices({submitPaidGeneration:provider.submit});
  const session = async (identity: typeof a, profile: 'direct'|'openai-directory') => {
    const connection = await connect(identity,services,true,profile);
    t.after(() => connection.close());
    await connection.client.listTools();
    return connection.client;
  };
  const chat = await session(a,'openai-directory');
  const other = await session(b,'openai-directory');
  const differentClient = await session({...a,clientId:randomUUID()},'openai-directory');
  const direct = await session(a,'direct');
  const tools = (await chat.listTools()).tools;
  assert.deepEqual((tools.find(item => item.name === 'record_reference_choice')?._meta?.ui as {visibility:string[]}).visibility,['app']);
  assert.ok(!(await direct.listTools()).tools.some(tool => tool.name === 'record_reference_choice'));
  await addTopup(pg.pool,a.userId,10000);
  const read = async (client = chat) => await client.callTool({name:'review_reference_rights',arguments:{}}) as CallToolResult;
  const textRequest = {surface:'image',engineId:'gpt-image-2',mode:'t2i',prompt:'A green glass bottle',
    settings:{resolution:'1024x1024',quality:'high',aspectRatio:'1:1'},references:[],outputCount:1};
  const referenceRequest = {...textRequest,mode:'i2i',references:[{kind:'https',url:'https://cdn.maxvideoai.com/p11/source.png',role:'source',mediaKind:'image'}]};
  const prepare = async (client: typeof chat, input: object) => await client.callTool({name:'prepare_generation',arguments:{...input}}) as CallToolResult;
  assert.ok((await prepare(chat,textRequest)).structuredContent?.quoteId);
  const denied = await prepare(chat,referenceRequest);
  assert.equal(errorCode(denied),'CONFIRMATION_REQUIRED');
  const handoff = denied.structuredContent?.error as { nextAction: { type: string; url: string; reason: string } };
  assert.equal(handoff.nextAction.type, 'open_url');
  assert.equal(handoff.nextAction.reason, 'REFERENCE_RIGHTS_REQUIRED');
  assert.deepEqual(JSON.parse((denied.content[0] as { text: string }).text), denied.structuredContent);
  assert.equal(errorCode(await prepare(direct,referenceRequest)), 'REFERENCE_RIGHTS_REQUIRED');
  assert.match(JSON.stringify(denied.content),/review_reference_rights/);
  const card = await read();
  assert.equal(handoff.nextAction.url, card.structuredContent?.accountUrl);
  const token = card._meta?.challenge;
  assert.equal(typeof token,'string');
  assert.ok(!JSON.stringify([card.structuredContent,card.content]).includes(String(token)));
  const args = {accepted:true,version:REFERENCE_RIGHTS_VERSION,locale:'fr',challenge:token};
  const save = async (client: typeof chat, values: object) => await client.callTool({name:'record_reference_choice',arguments:{...values}}) as CallToolResult;
  assert.equal((await save(other,args)).structuredContent?.status,'open_account');
  assert.equal((await save(differentClient,args)).structuredContent?.status,'open_account');
  assert.equal((await read(differentClient)).structuredContent?.status,'open_account');
  assert.equal((await save(chat,{...args,challenge:'missing'})).structuredContent?.status,'open_account');
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 601000;
    assert.equal((await save(chat,args)).structuredContent?.status,'open_account');
  } finally { Date.now = originalNow; }
  const wallet = async () => (await pg.pool.query("select type,amount_cents from app_receipts order by type")).rows;
  const initialWallet = await wallet();
  const resource = await chat.readResource({uri:REFERENCE_RIGHTS_CARD});
  const html = resource.contents[0].text;
  assert.equal(typeof html,'string');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({locale:'fr-FR'});
  const calls: string[] = [];
  let followup = '';
  await page.exposeFunction('deliver',async (method: string, params: Record<string,any>) => {
    if (method === 'ui/initialize') return {hostContext:{locale:'fr-FR'},hostCapabilities:{message:{}}};
    if (method === 'ui/message') {followup = params.content[0].text;return {};}
    assert.equal(method,'tools/call');
    assert.equal(params.name,'record_reference_choice');calls.push(params.name);
    return save(chat,params.arguments);
  });
  await page.route('https://host.test/card',route => route.fulfill({contentType:'text/html',body:String(html)}));
  await page.route('https://host.test/',route => route.fulfill({contentType:'text/html',body:`<iframe title="Reference rights" src="/card"></iframe><script>
    window.addEventListener('message',async event=>{
      if(event.source!==document.querySelector('iframe').contentWindow)return;
      const m=event.data;
      if(m.method==='ui/notifications/initialized'){event.source.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:${JSON.stringify(card)}},event.origin);return;}
      if(m.id){const result=await window.deliver(m.method,m.params);event.source.postMessage({id:m.id,jsonrpc:'2.0',result},event.origin);}
    });</script>`}));
  await page.goto('https://host.test/');
  const frame = page.frameLocator('iframe');
  const accept = frame.getByRole('button',{name:'Accepter et continuer'});
  await expect(accept).toBeVisible();
  await expect(frame.getByRole('link',{name:'Lire les règles sur les références'})).toHaveAttribute('href','https://maxvideoai.com/fr/legal/terms#reference-rights');
  await frame.getByRole('button',{name:'Annuler'}).click();
  assert.equal(calls.length,0);
  assert.equal(await hasReferenceRights(a.userId),false);
  assert.deepEqual(await wallet(),initialWallet);
  await page.reload();
  await accept.focus();
  await page.keyboard.press('Enter');
  await expect(frame.getByRole('status')).toContainText('Accord enregistré');
  await expect.poll(()=>followup).toContain('devis');
  assert.deepEqual(calls,['record_reference_choice']);
  assert.equal(provider.captures.length,0);
  const receipts = async () => (await pg.pool.query("select accepted_at,locale,source from user_consents where user_id=$1 and doc_key='reference_rights'",[a.userId])).rows;
  const first = await receipts();
  assert.equal(first.length,1);assert.equal(first[0].locale,'fr');assert.equal(first[0].source,'chatgpt_reference_confirmation');
  assert.equal((await save(chat,args)).structuredContent?.status,'accepted');
  assert.deepEqual(await receipts(),first);
  assert.equal((await read())._meta?.challenge,undefined);
  assert.equal((await read()).structuredContent?.status,'accepted');
  assert.equal(await hasReferenceRights(b.userId),false);
  assert.equal(errorCode(await prepare(other,referenceRequest)),'CONFIRMATION_REQUIRED');

  // Exercise the ChatGPT-specific bridge as well as the standard MCP Apps bridge.
  const secondCard = await read(other);
  let privateToolLive = false;
  const chatPage = await browser.newPage({locale:'fr-FR'});
  await chatPage.exposeFunction('chatCall',async (name:string, input: object) => {
    assert.equal(name,'record_reference_choice');
    if (!privateToolLive) throw new Error('Tool unavailable');
    return save(other,input);
  });
  assert.equal(secondCard.structuredContent?.status,'awaiting_user');
  const pageErrors: string[] = [];
  chatPage.on('pageerror',error => pageErrors.push(error.message));
  await chatPage.addInitScript({content:`const initialReview = ${JSON.stringify(secondCard)};
    window.openai = {locale:'fr-FR', toolOutput:initialReview.structuredContent,
      toolResponseMetadata:{mcp_tool_result:initialReview}, callTool:(name,values)=>window.chatCall(name,values)};`});
  await chatPage.route('https://host.test/chat',route => route.fulfill({contentType:'text/html',body:String(html)}));
  await chatPage.goto('https://host.test/chat');
  assert.deepEqual(pageErrors,[]);
  await expect(chatPage.getByRole('button',{name:'Accepter et continuer'})).toBeVisible();
  await chatPage.getByRole('button',{name:'Accepter et continuer'}).click();
  await expect(chatPage.getByRole('status')).toContainText('Veuillez réessayer');
  await expect(chatPage.getByRole('link',{name:'Ouvrir mon compte MaxVideoAI'})).toHaveAttribute('href',String(secondCard.structuredContent?.accountUrl));
  assert.equal(await hasReferenceRights(b.userId),false);
  privateToolLive = true;
  await chatPage.getByRole('button',{name:'Accepter et continuer'}).click();
  await expect(chatPage.getByRole('status')).toContainText('Accord enregistré');
  assert.equal(await hasReferenceRights(b.userId),true);
  assert.ok((await prepare(chat,referenceRequest)).structuredContent?.quoteId);
  assert.ok((await prepare(direct,referenceRequest)).structuredContent?.quoteId);
  assert.deepEqual(await wallet(),initialWallet);
  assert.equal(provider.captures.length,0);
  // A separate English conversation receives its own challenge and account.
  const englishOwner = principal(randomUUID(), directory.oauthClientId);
  const english = await session(englishOwner, 'openai-directory');
  const englishCard = await read(english);
  const englishPage = await browser.newPage({ locale:'fr-FR', viewport:{width:375,height:720} });
  const englishFollowups: string[] = [];
  let choices = 0;
  await englishPage.exposeFunction('recordChoice', async (name:string, input:Record<string,unknown>) => {
    assert.equal(name, 'record_reference_choice');
    assert.equal(input.locale, 'en');
    choices++;
    return save(english, input);
  });
  await englishPage.exposeFunction('resume', (message:{prompt:string}) => { englishFollowups.push(message.prompt); });
  await englishPage.addInitScript({ content:`const card = ${JSON.stringify(englishCard)};
    window.openai = { locale:'en-GB', toolOutput:card.structuredContent,
      toolResponseMetadata:{mcp_tool_result:card}, callTool:window.recordChoice, sendFollowUpMessage:window.resume };` });
  await englishPage.route('https://host.test/english', route => route.fulfill({ contentType:'text/html', body:String(html) }));
  await englishPage.goto('https://host.test/english');
  await expect(englishPage.getByRole('link',{name:'Read the reference rules'})).toHaveAttribute('href','https://maxvideoai.com/legal/terms#reference-rights');
  await englishPage.getByRole('button',{name:'Cancel'}).click();
  await expect(englishPage.getByRole('status')).toContainText('Canceled');
  assert.equal(choices, 0);
  assert.equal(await hasReferenceRights(englishOwner.userId), false);
  await englishPage.reload();
  await englishPage.getByRole('button',{name:'Agree and continue'}).click();
  await expect(englishPage.getByRole('status')).toContainText('Reference permissions saved');
  await expect.poll(() => englishFollowups.length).toBe(1);
  assert.match(englishFollowups[0], /quote before any paid action/);
  assert.equal(choices, 1);
  assert.equal((await read(english)).structuredContent?.status, 'accepted');
  assert.deepEqual(await wallet(), initialWallet);
  assert.equal(provider.captures.length, 0);
  await pg.pool.query('alter table user_consents rename to temporarily_unavailable');
  try {
    assert.equal((await read()).structuredContent?.status,'open_account');
    const failed = await save(chat,args);
    assert.equal(errorCode(failed),'INTERNAL_ERROR');
    assert.doesNotMatch(JSON.stringify(failed.content),/user_consents|relation does not exist/i);
  } finally { await pg.pool.query('alter table temporarily_unavailable rename to user_consents'); }
});
