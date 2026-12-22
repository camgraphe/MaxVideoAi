import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium, webkit, expect, type Page} from '@playwright/test';
import {listFalEngines} from '../frontend/src/config/falEngines';
import {startWorkspaceReferenceFixture} from './helpers/workspace-reference-browser-fixture';
import {imageRatioReviewBrowserSource as source, imageReviewHostModules as hostModules} from './helpers/image-ratio-review-browser-source';
import {initialStatus} from './helpers/milo-status-fixture';
import {installSpeechFixture, finalWords, speechResults} from './helpers/browser-speech-recognition';

const engine = (id:string) => listFalEngines().find(entry => entry.id === id)!.engine;
const config = {engine:engine('nano-banana-2-1'),otherEngine:engine('gpt-image-2'),autoModeFromReferences:true};
const image = (id:string) => ({id,kind:'image',status:'ready',name:id+'.png',url:'/'+id+'.svg',assetId:'ma_'+id.repeat(32)});
const change = (page:Page,patch:Record<string,unknown>) => page.evaluate(patch => (globalThis as any).changeImage(patch),patch);
const idea = 'Un phare sur la côte.\nAu coucher du soleil.';
const revised = 'Un voilier sous la pluie.\nLumière du matin 🌧️';
const manual = 'Original synthetic manual image prompt.';

async function setup(page:Page,url:string) {
  const posts:string[] = [], errors:string[] = [];
  page.on('pageerror',error => errors.push(error.message));
  await installSpeechFixture(page);
  await page.route('**/api/prompt-assistance*',async route=>{
    const url = new URL(route.request().url());
    if (route.request().method()==='GET') {
      if (url.searchParams.has('sessionId')) return route.fulfill({status:404,json:{ok:false,error:'SESSION_NOT_FOUND'}});
      return route.fulfill({json:{ok:true,result:initialStatus}});
    }
    const {request} = route.request().postDataJSON();
    assert.equal(route.request().postData()?.includes('"draftId"'),false);
    posts.push(request.message);
    return route.fulfill({json:{ok:true,result:{
      sessionId:request.sessionId,requestId:request.requestId,draftRevision:request.draftRevision,target:'prompt',
      message:request.message,state:'complete',reply:{text:null,reply:'Message received.'},assistance:initialStatus,
    }}});
  });
  await page.goto(url);
  const tab = (name:string) => page.getByRole('tab',{name,exact:true}).click();
  await tab('AI assistant');
  const message = page.locator('[data-assistance-message]');
  const check = async (text:string) => {
    await expect(message).toBeEditable();
    await expect(message).toHaveValue(text);
    await expect(page.locator('[data-workspace-prompt]')).toHaveValue(manual);
  };
  const references = async (...ids:string[]) => {
    await change(page,{assets:ids.length ? {image_urls:ids.map(image)} : {}});
    await expect.poll(()=>page.evaluate(()=>(globalThis as any).imageProbe.mode)).toBe(ids.length?'i2i':'t2i');
    await expect(message).toBeEditable();
  };
  const verify = async (sent:string[]=[]) => {
    assert.deepEqual(posts,sent);
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>(globalThis as any).formRuns),[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  };
  return {tab,message,check,references,verify};
}

for (const browserType of [webkit,chromium]) {
  test('latest Milo text follows repeated changes of mind on mobile ('+browserType.name()+')',{timeout:90_000},async()=>{
    const fixture = await startWorkspaceReferenceFixture({source,hostModules,config,assistanceLive:true});
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      const {tab,message,references,check,verify} = await setup(page,fixture.url);
      await message.fill(idea);
      await references('a');
      await check(idea);
      await message.fill(revised);
      await references('b','c');
      await change(page,{engineId:config.otherEngine.id,ratio:'9:16',resolution:'1k'});
      await check(revised);
      await tab('Prompt');
      await tab('AI assistant');
      await page.reload();
      await check(revised);
      await references();
      await check(revised);
      await page.getByRole('button',{name:'Dictate',exact:true}).tap();
      await finalWords(page,'Un seul plan.');
      const final = revised+' Un seul plan.';
      await check(final);
      await change(page,{engineId:config.engine.id,ratio:'1:1'});
      await references('a');
      await check(final);
      await references();
      await check(final);
      await verify();
      await page.getByRole('button',{name:'Send message to Milo',exact:true}).tap();
      await expect(page.getByText('Message received.',{exact:true})).toBeVisible();
      await references('c');
      await check('');
      await verify([final]);
    } finally {await browser.close();await fixture.close();}
  });
  test('clearing an idea stays intentional after removing, restoring and reloading references ('+browserType.name()+')',{timeout:60_000},async()=>{
    const fixture = await startWorkspaceReferenceFixture({source,hostModules,config,assistanceLive:true});
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
      const {message,references,check,verify} = await setup(page,fixture.url);
      await message.fill(idea);
      await references('a');
      await check(idea);
      await message.fill('');
      await page.reload();
      await check('');
      await references();
      await check('');
      await message.fill(revised);
      await references('b');
      await check(revised);
      await verify();
    } finally {await browser.close();await fixture.close();}
  });
}

test('a saved independent idea is never overwritten by a reference switch, another account or a late restore', {timeout:60_000}, async()=>{
  const fixture = await startWorkspaceReferenceFixture({source,hostModules,config,assistanceLive:true});
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const {message,references,check,tab,verify} = await setup(page,fixture.url);
    const key = 'milo-composer:v2:["owner","image","edit"]';
    const old = 'Earlier, unrelated idea for this editor.';
    await page.evaluate(({key,old})=>sessionStorage.setItem(key,JSON.stringify({
      sessionId:crypto.randomUUID(), pending:null, local:{message:old,proposal:null,latestRequestId:''},
    })),{key,old});
    await message.fill(idea);
    await references('a');
    await check(old);
    await page.locator('summary',{hasText:'Previous draft'}).click();
    await expect(page.getByRole('textbox',{name:'Previous draft'})).toHaveValue(idea);
    await references();
    await check(idea);
    const wait = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    await page.route('**/api/prompt-assistance?sessionId=*',async route=>{
      started.resolve();
      await wait.promise;
      await route.fulfill({status:404,json:{ok:false,error:'SESSION_NOT_FOUND'}}).catch(()=>{});
    },{times:1});
    await change(page,{assets:{image_urls:[image('b')]}});
    await started.promise;
    await expect(message).not.toBeEditable();
    await change(page,{owner:'other'});
    await tab('AI assistant');
    await check('');
    await expect(page.locator('details')).toHaveCount(0);
    await message.fill(revised);
    wait.resolve();
    await references();
    await check(revised);
    await change(page,{owner:'owner'});
    await expect(page.getByRole('tab',{name:'AI assistant'})).toHaveAttribute('aria-selected','true');
    await check(idea);
    await references('a');
    await check(old);
    await verify();
  } finally {await browser.close();await fixture.close();}
});

test('interrupted mobile dictation, failed restore and retry preserve the last visible idea', {timeout:60_000},async()=>{
  const fixture = await startWorkspaceReferenceFixture({source,hostModules,config,assistanceLive:true});
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const {message,references,check,verify} = await setup(page,fixture.url);
    await message.fill(idea);
    await page.getByRole('button',{name:'Dictate',exact:true}).tap();
    await speechResults(page,[['Silhouette au loin.',false]]);
    const visible = idea+' Silhouette au loin.';
    await check(visible);
    await page.evaluate(()=>{(window as any).lateResult=(window as any).speech.onresult;});
    await references('a');
    await check(visible);
    await message.fill(revised);
    await page.evaluate(()=>(window as any).lateResult({results:[{isFinal:true,0:{transcript:'late speech'}}]}));
    await check(revised);
    await page.route('**/api/prompt-assistance?sessionId=*',route=>
      route.fulfill({status:503,json:{ok:false,error:'UNAVAILABLE'}}),{times:1});
    await change(page,{assets:{}});
    const retry = page.getByRole('button',{name:'Retry loading chat',exact:true});
    await expect(retry).toBeVisible();
    await expect(message).toHaveValue(revised);
    await expect(message).not.toBeEditable();
    await expect(page.getByRole('button',{name:'Send message to Milo',exact:true})).toBeDisabled();
    await retry.tap();
    await check(revised);
    await page.reload();
    await check(revised);
    await verify();
  } finally {await browser.close();await fixture.close();}
});
