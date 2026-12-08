import { expect } from '@playwright/test';
import { STUDIO_CONVERSATION_MAX_ATTACHMENTS } from '../frontend/lib/studio/conversation-creation-contract';
import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import * as React from 'react';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {useConversationMediaShelf} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_hooks/useConversationMediaShelf';
import {imageTurnInputSchema,type ImageConversationTurn,type ImageTurnInput} from '../frontend/src/lib/studio/image-conversation-contract';
import {chunkedVideoUploadFixture} from './helpers/chunked-video-upload-fixture';
import {uploadSessionFixture} from './helpers/upload-session-fixture';

const asset=(number:number,kind:'image'|'video'|'audio'='image')=>({assetId:'ma_'+number.toString(16).padStart(32,'0'),kind,url:'https://example.com/media'});
const requestId='a2899f64-2203-4771-9836-ec6abb8f9bdd';
function turn(referenceMentions:NonNullable<ImageTurnInput['referenceMentions']>):ImageConversationTurn {
  return {requestId,message:'Use these references',references:referenceMentions.map(item=>item.assetId),referenceMentions,
    reply:'Ready',state:'ready',retryable:false,quote:null,generation:null,createdAt:'2026-10-03T10:00:00.000Z'};
}
function deferred<T>() {
  let resolve!:(value:T)=>void;
  const promise=new Promise<T>(done=>{resolve=done;});
  return {promise,resolve};
}
type UploadResponse={ok:boolean;payload:unknown};
async function mount(initialTurns:ImageConversationTurn[]=[],mediaEnabled=true,desktop=true,uploadRequest?:typeof fetch,persist=false) {
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
  const mediaListeners=new Set<()=>void>();
  Object.defineProperty(dom.window,'matchMedia',{value:()=>({get matches(){return desktop;},
    addEventListener:(_event:string,listener:()=>void)=>mediaListeners.add(listener),
    removeEventListener:(_event:string,listener:()=>void)=>mediaListeners.delete(listener)})});
  const old=new Map<string,PropertyDescriptor|undefined>();
  const responses:Array<()=>Promise<UploadResponse>>=[];
  const requests:Array<{url:string;options:RequestInit|undefined}>=[];
  for(const [key,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,
    File:dom.window.File,FormData:dom.window.FormData,IS_REACT_ACT_ENVIRONMENT:true,
    fetch:async(url:string,options?:RequestInit)=>{
      if (String(url) === '/api/legal/reference-rights') return Response.json({ accepted: true, userId: 'account-A', version: '2026-11-30' });
      requests.push({url,options});
      if(uploadRequest)return uploadRequest(url,options);
      const response=await responses.shift()?.();
      if(!response)throw new Error('Unexpected upload');
      return {ok:response.ok,json:async()=>response.payload};
    }})) {
    old.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  }
  const session=await uploadSessionFixture();
  let turns=initialTurns;
  let state!:ReturnType<typeof useConversationMediaShelf>;
  function Fixture(){state=useConversationMediaShelf(turns,'en',mediaEnabled,'account-A',persist?{scopeKey:'account-A/project-A',ready:true}:undefined);return null;}
  const root=createRoot(dom.window.document.getElementById('root')!);
  const render=()=>root.render(React.createElement(React.StrictMode,null,React.createElement(Fixture)));
  await act(async()=>render());
  let unmounted=false;
  return {
    get state(){return state;},requests,session,dom,
    file:(name='image.png',type='image/png')=>new dom.window.File(['fixture'],name,{type}),
    queue(response:UploadResponse|(()=>Promise<UploadResponse>)){responses.push(typeof response==='function'?response:async()=>response);},
    async rerender(next:ImageConversationTurn[]){turns=next;await act(async()=>render());},
    async viewport(isDesktop:boolean){desktop=isDesktop;await act(async()=>{for(const listener of mediaListeners)listener();});},
    async unmount(){if(!unmounted){await act(async()=>root.unmount());unmounted=true;}},
    async close(){if(!unmounted)await act(async()=>root.unmount());session.restore();dom.window.close();for(const [key,value] of old){if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key);}},
  };
}
function currentInput(view:Awaited<ReturnType<typeof mount>>):ImageTurnInput {
  const refs=view.state.references;
  return {requestId,message:refs.map(item=>'@'+item.label).join(' '),references:refs.filter(item=>item.kind==='image'||!item.kind).map(item=>item.assetId),
    attachments:refs.flatMap(item=>item.kind==='video'||item.kind==='audio'?[{type:'asset' as const,assetId:item.assetId,kind:item.kind}]:[]),
    referenceMentions:refs.map(({assetId,label})=>({assetId,label}))};
}

test('duplicate media stays one exact attachment; the shared attachment ceiling is enforced and detach/reattach retains its label',async()=>{
  const view=await mount();
  try {
    await act(async()=>{await view.state.attachWithRights(asset(1));await view.state.attachWithRights({...asset(1),name:'renamed.png'});});
    assert.equal(view.state.references.length,1);
    assert.equal(view.state.items.length,1);
    assert.equal(view.state.references[0].label,'Image 1');
    await act(async()=>{for(let index=2;index<=STUDIO_CONVERSATION_MAX_ATTACHMENTS;index++)await view.state.attachWithRights(asset(index));});
    await act(async()=>{assert.equal(await view.state.attachWithRights(asset(STUDIO_CONVERSATION_MAX_ATTACHMENTS+1)),null);});
    assert.equal(view.state.references.length,STUDIO_CONVERSATION_MAX_ATTACHMENTS);
    assert.equal(view.state.items.length,STUDIO_CONVERSATION_MAX_ATTACHMENTS);
    assert.ok(view.state.error?.includes(String(STUDIO_CONVERSATION_MAX_ATTACHMENTS)));
    await act(async()=>{view.state.detach(asset(1).assetId);await view.state.attachWithRights(asset(1));});
    assert.equal(view.state.references.at(-1)?.label,'Image 1');
    assert.equal(view.state.items.length,STUDIO_CONVERSATION_MAX_ATTACHMENTS);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
  }finally{await view.close();}
});

test('mobile attachments keep the conversation visible and resizing narrower collapses the shelf',async()=>{
  const view=await mount([],true,false);
  try {
    assert.equal(view.state.expanded,false);
    await act(async()=>await view.state.attachWithRights(asset(1)));
    assert.equal(view.state.expanded,false);
    await view.viewport(true);
    await act(async()=>await view.state.attachWithRights(asset(2)));
    assert.equal(view.state.expanded,true);
    await view.viewport(false);
    assert.equal(view.state.expanded,false);
    assert.equal(view.state.references.length,2);
  }finally{await view.close();}
});

test('late history with a reused label cannot create two current targets for the same mention',async()=>{
  const view=await mount();
  try {
    await act(async()=>{await view.state.attachWithRights(asset(1));});
    await view.rerender([turn([{assetId:asset(2).assetId,label:'Image 1'}])]);
    await act(async()=>{await view.state.attachWithRights(asset(2));});
    assert.deepEqual(view.state.references.map(item=>[item.assetId,item.label]),[[asset(1).assetId,'Image 1'],[asset(2).assetId,'Image 2']]);
    assert.equal(new Set(view.state.items.map(item=>item.label)).size,view.state.items.length);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
  }finally{await view.close();}
});

test('restoring a pending draft preserves its exact aliases and safely relabels other shelf media',async()=>{
  const view=await mount([turn([{assetId:asset(1).assetId,label:'Image 1'},{assetId:asset(2).assetId,label:'Image 7'}])]);
  try {
    const saved:ImageTurnInput={requestId,message:'Brighten @Image 7',references:[asset(1).assetId],referenceMentions:[{assetId:asset(1).assetId,label:'Image 7'}]};
    await act(async()=>view.state.restore(saved));
    assert.deepEqual(view.state.references.map(({assetId,label})=>({assetId,label})),saved.referenceMentions);
    assert.equal(view.state.items.find(item=>item.assetId===asset(2).assetId)?.label,'Image 8');
    await act(async()=>await view.state.attachWithRights(asset(2)));
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
    assert.equal(new Set(view.state.items.map(item=>item.label)).size,view.state.items.length);
  }finally{await view.close();}
});

test('reloading turn aliases reuses the latest label and keeps image/video/audio identity distinct',async()=>{
  const history=[turn([{assetId:asset(1).assetId,label:'Image 1'}]),turn([{assetId:asset(1).assetId,label:'Image 7'},{assetId:asset(2).assetId,label:'Video 3'},{assetId:asset(3).assetId,label:'Audio 2'}])];
  const view=await mount(history);
  try {
    await act(async()=>{await view.state.attachWithRights(asset(1));await view.state.attachWithRights(asset(2,'video'));await view.state.attachWithRights(asset(3,'audio'));});
    assert.deepEqual(view.state.references.map(item=>item.label),['Image 7','Video 3','Audio 2']);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
    assert.equal(view.requests.length,0);
  }finally{await view.close();}
});

test('an unsupported or over-cap upload batch fails before importing any file',async()=>{
  const view=await mount();
  try {
    await act(async()=>await view.state.attachWithRights(asset(1)));
    await act(async()=>view.state.upload([view.file(),view.file('vector.svg','image/svg+xml')]));
    assert.equal(view.requests.length,0);
    assert.deepEqual(view.state.references.map(item=>item.assetId),[asset(1).assetId]);
    assert.match(view.state.error??'',/supported/);
    await act(async()=>view.state.upload(Array.from({length:STUDIO_CONVERSATION_MAX_ATTACHMENTS},()=>view.file())));
    assert.equal(view.requests.length,0);
    assert.ok(view.state.error?.includes(String(STUDIO_CONVERSATION_MAX_ATTACHMENTS)));
    assert.equal(view.state.uploading,false);
  }finally{await view.close();}
});

test('image-only Studio refuses a video upload before network work',async()=>{
  const view=await mount([],false);
  try {
    await act(async()=>view.state.upload([view.file('clip.mp4','video/mp4')]));
    assert.equal(view.requests.length,0);
    assert.match(view.state.error??'',/PNG, JPEG or WebP/);
  }finally{await view.close();}
});

test('Studio can reimport generated M4A audio directly from a local file', async () => {
  const view = await mount();
  try {
    const uploaded = { ...asset(1, 'audio'), url: 'https://example.com/foley.m4a' };
    view.queue({ ok: true, payload: { ok: true, asset: uploaded } });
    await act(async () => view.state.upload([view.file('foley.m4a', 'audio/mp4')]));
    assert.deepEqual(view.requests.map(request => request.url), ['/api/uploads/audio']);
    assert.equal(view.state.references[0]?.assetId, uploaded.assetId);
    assert.equal(view.state.references[0]?.kind, 'audio');
    assert.equal(view.state.error, null);
  } finally { await view.close(); }
});

test('Studio drop imports a MOV larger than the function body limit and retains its measured identity',async()=>{
  const upload=chunkedVideoUploadFixture();
  const view=await mount([],true,true,upload.request);
  try {
    const file=new window.File([new Uint8Array(5*1024*1024)],'reference.mov',{type:'video/quicktime'});
    await act(async()=>view.state.upload([file]));
    assert.equal(view.state.error,null);
    assert.equal(view.state.uploading,false);
    assert.equal(upload.completed,true);
    assert.equal(view.state.references.length,1);
    assert.equal(view.state.references[0].assetId,upload.asset.assetId);
    assert.equal(view.state.references[0].kind,'video');
    assert.equal(view.state.references[0].name,'reference.mov');
    assert.deepEqual(view.state.references[0].mediaFacts,upload.asset.mediaFacts);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
  }finally{await view.close();}
});

for(const change of ['unmount','account'] as const)test('a large Studio drop stops after '+change,async()=>{
  let release!:()=>void;
  const part=new Promise<void>(resolve=>{release=resolve;});
  const upload=chunkedVideoUploadFixture(()=>part);
  const view=await mount([],true,true,upload.request);
  try {
    const file=new window.File([new Uint8Array(5*1024*1024)],'reference.mov',{type:'video/quicktime'});
    let pending!:Promise<void>;
    await act(async()=>{pending=view.state.upload([file]);});
    assert.equal(view.state.uploading,true);
    if(change==='unmount')await view.unmount();else view.session.switchTo('account-B');
    await act(async()=>{release();await pending;});
    assert.equal(upload.completed,false);
    assert.deepEqual(view.state.references,[]);
  }finally{release();await view.close();}
});

test('image-only Studio cannot reattach historical video or audio and submit an unbound mention',async()=>{
  const view=await mount([turn([{assetId:asset(2).assetId,label:'Video 3'},{assetId:asset(3).assetId,label:'Audio 2'}])],false);
  try {
    await act(async()=>await view.state.attachWithRights(asset(1)));
    for(const item of [asset(2,'video'),asset(3,'audio')]) {
      await act(async()=>{assert.equal(await view.state.attachWithRights(item),null);});
      assert.ok(view.state.error);
    }
    assert.deepEqual(view.state.references.map(item=>item.assetId),[asset(1).assetId]);
    const input=currentInput(view);
    delete input.attachments;
    assert.equal(imageTurnInputSchema.safeParse(input).success,true);
  }finally{await view.close();}
});

test('restored unsupported references keep their exact aliases until removed and then clear their warning',async()=>{
  const view=await mount([],false);
  try {
    const saved:ImageTurnInput={requestId,message:'Use @Video 3',references:[],attachments:[{type:'asset',assetId:asset(2).assetId,kind:'video'}],referenceMentions:[{assetId:asset(2).assetId,label:'Video 3'}]};
    await act(async()=>view.state.restore(saved));
    assert.deepEqual(view.state.references.map(({assetId,label})=>({assetId,label})),saved.referenceMentions);
    assert.match(view.state.error??'',/Remove the video or audio references/);
    await act(async()=>view.state.detach(asset(2).assetId));
    assert.deepEqual(view.state.references,[]);
    assert.equal(view.state.items.length,1);
    assert.equal(view.state.error,null);
  }finally{await view.close();}
});

test('a partial upload failure retains prior and completed attachments and visibly stops the batch',async()=>{
  const view=await mount();
  try {
    await act(async()=>await view.state.attachWithRights(asset(1)));
    view.queue({ok:true,payload:{ok:true,asset:asset(2)}});
    view.queue({ok:false,payload:{ok:false}});
    await act(async()=>view.state.upload([view.file('one.png'),view.file('two.png'),view.file('three.png')]));
    assert.equal(view.requests.length,2);
    assert.deepEqual(view.state.references.map(item=>item.assetId),[asset(1).assetId,asset(2).assetId]);
    assert.match(view.state.error??'',/import did not finish/);
    assert.equal(view.state.uploading,false);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
  }finally{await view.close();}
});

test('an upload completing after history refresh uses current aliases without collisions',async()=>{
  const view=await mount();
  const response=deferred<UploadResponse>();
  try {
    view.queue(()=>response.promise);
    let upload!:Promise<void>;
    await act(async()=>{upload=view.state.upload([view.file()]);});
    assert.equal(view.state.uploading,true);
    await view.rerender([turn([{assetId:asset(1).assetId,label:'Image 1'}])]);
    await act(async()=>{response.resolve({ok:true,payload:{ok:true,asset:asset(2)}});await upload;});
    await act(async()=>await view.state.attachWithRights(asset(1)));
    assert.deepEqual(view.state.references.map(item=>[item.assetId,item.label]),[[asset(2).assetId,'Image 2'],[asset(1).assetId,'Image 1']]);
    assert.equal(imageTurnInputSchema.safeParse(currentInput(view)).success,true);
  }finally{await view.close();}
});

test('unmount during an upload prevents attaching its result or uploading the remaining files',async()=>{
  const view=await mount();
  const response=deferred<UploadResponse>();
  try {
    view.queue(()=>response.promise);
    let upload!:Promise<void>;
    await act(async()=>{upload=view.state.upload([view.file('one.png'),view.file('two.png')]);});
    await expect.poll(()=>view.requests.length).toBe(1);
    await view.unmount();
    response.resolve({ok:true,payload:{ok:true,asset:asset(1)}});
    await upload;
    assert.equal(view.requests.length,1);
    assert.deepEqual(view.state.references,[]);
  }finally{await view.close();}
});


test('ordered shelf admission is atomic on last-member refusal and deduplicates canonical identities',async()=>{
 const view=await mount([],true,true,undefined,true);try {
  await act(async()=>assert.equal(view.state.attachMany([asset(2,'video'),asset(1),asset(2,'video'),asset(3,'audio')]),true));
  assert.deepEqual(view.state.references.map(x=>x.assetId),[asset(2).assetId,asset(1).assetId,asset(3).assetId]);
  const before=JSON.stringify({items:view.state.items,refs:view.state.references});
  const persisted=view.dom.window.sessionStorage.getItem('maxvideoai:studio:selection:v1:account-A/project-A');
  await act(async()=>assert.equal(typeof view.state.attachMany([{...asset(4),assetId:'internal-row'}]),'string'));assert.equal(view.dom.window.sessionStorage.getItem('maxvideoai:studio:selection:v1:account-A/project-A'),persisted);
  await act(async()=>assert.equal(typeof view.state.attachMany(Array.from({length:STUDIO_CONVERSATION_MAX_ATTACHMENTS},(_,i)=>asset(i+10))),'string'));
  assert.equal(JSON.stringify({items:view.state.items,refs:view.state.references}),before);
 } finally {await view.close();}
 const images=await mount([],false);try {
  await act(async()=>assert.equal(typeof images.state.attachMany([asset(1),asset(2,'audio')]),'string'));
  assert.equal(images.state.references.length,0);assert.equal(images.state.items.length,0);
 }finally{await images.close();}
});
