import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import React,{act} from 'react';
import {JSDOM,VirtualConsole} from 'jsdom';
import {detail} from './fixtures/example-continuation';
import {exampleRequestSource,buildExampleRequest} from '../frontend/lib/example-continuation';
import {consumeGuestCreation} from '../frontend/lib/guest-creation-continuation';
import {parseStudioGuestDraft} from '../frontend/app/(core)/(workspace)/app/studio/_lib/studio-guest-draft';

test('the guest example lets visitors inspect references, then gates creation without calling Studio APIs',async()=>{
  const require=createRequire(import.meta.url),css=require.extensions['.css'];
  require.extensions['.css']=module=>{module.exports={};};
  const virtualConsole=new VirtualConsole();
  virtualConsole.on('jsdomError',error=>{if(!error.message.includes('Not implemented: navigation'))throw error;});
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/app/studio',pretendToBeVisual:true,virtualConsole});
  dom.window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}}) as never;
  Object.assign(dom.window.HTMLElement.prototype,{attachEvent(){},detachEvent(){},getClientRects(){return [{width:10,height:10}];}});
  const globals={window:dom.window,self:dom.window,document:dom.window.document,sessionStorage:dom.window.sessionStorage,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,HTMLAnchorElement:dom.window.HTMLAnchorElement,React,IS_REACT_ACT_ENVIRONMENT:true};
  const previous=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  const originalFetch=globalThis.fetch;let requests=0;
  globalThis.fetch=async()=>{requests++;throw new Error('Guest demonstration must not call an account API');};
  const {createRoot}=require('../frontend/node_modules/react-dom/client');
  const root=createRoot(dom.window.document.getElementById('root')!);
  try {
    const module=await import('../frontend/app/(core)/(workspace)/app/studio/_components/StudioGuestDemo.client').catch(()=>null);
    assert.ok(module?.StudioGuestDemo,'guest demonstration exists');
    const {I18nProvider}=await import('../frontend/lib/i18n/I18nProvider');
    await act(async()=>root.render(React.createElement(I18nProvider,{locale:'fr',dictionary:{},fallback:{},children:React.createElement(module.StudioGuestDemo,{available:true})})));
    assert.match(dom.window.document.body.textContent??'',/14 secondes/);
    assert.equal(dom.window.document.querySelectorAll('[data-demo-reference]').length,3);
    assert.equal(dom.window.document.querySelector('[role="dialog"]'),null);
    const button=(label:string)=>dom.window.document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    await act(async()=>button('Agrandir Image 1').click());
    assert.ok(dom.window.document.querySelector('[role="dialog"] img'));
    await act(async()=>button('Fermer').click());
    await act(async()=>button('Ajouter des médias').click());
    assert.match(dom.window.document.querySelector('[role="dialog"]')?.textContent??'',/médias/);
    const signup=dom.window.document.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    assert.equal(new URL(signup.href).pathname,'/login');
    assert.equal(new URL(signup.href).searchParams.get('next'),'/app/studio');
    await act(async()=>button('Fermer').click());
    const textarea=dom.window.document.querySelector('textarea')!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(textarea,'Une publicité pour ma tasse');
      textarea.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    await act(async()=>{dom.window.document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));});
    assert.match(dom.window.document.querySelector('[role="dialog"]')?.textContent??'',/message/);
    assert.equal(textarea.value,'Une publicité pour ma tasse');
    await act(async()=>button('Fermer').click());
    const canvas=dom.window.document.querySelector('aside')!.parentElement!;
    for(const type of ['dragover','drop']) {
      const event=new dom.window.Event(type,{bubbles:true,cancelable:true});
      Object.defineProperty(event,'dataTransfer',{value:{types:['Files'],files:[new dom.window.File(['photo'],'product.png',{type:'image/png'})]}});
      await act(async()=>{canvas.dispatchEvent(event);});
      assert.equal(event.defaultPrevented,true,`${type} must prevent browser file navigation`);
    }
    assert.match(dom.window.document.querySelector('[role="dialog"]')?.textContent??'',/médias/);
    assert.equal(textarea.value,'Une publicité pour ma tasse');
    assert.equal(requests,0);
    assert.equal(dom.window.document.querySelector('audio')?.getAttribute('preload'),'none');
    await act(async()=>root.render(React.createElement(I18nProvider,{locale:'fr',dictionary:{},fallback:{},children:React.createElement(module.StudioGuestDemo,{key:'from-example',available:true,example:exampleRequestSource(detail)})})));
    const exampleText=dom.window.document.querySelector('textarea')!;
    assert.equal(exampleText.value,buildExampleRequest(exampleRequestSource(detail),'fr','studio'));
    assert.equal(dom.window.document.querySelectorAll('[data-demo-reference]').length,0,'an example entry never attaches unrelated demonstration media');
    assert.ok(dom.window.document.querySelector('[data-studio-example-entry]')?.textContent?.includes(detail.title));
    assert.equal(requests,0,'prefilling a template never submits a Studio request');
    await act(async()=>button('Ajouter des médias').click());
    const exampleSignup=dom.window.document.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    assert.equal(new URL(exampleSignup.href).searchParams.get('next'),'/app/studio?example=public-example');

    const longExample=exampleRequestSource({...detail,prompt:'An original public prompt. '.repeat(250)});
    await act(async()=>root.render(React.createElement(I18nProvider,{locale:'fr',dictionary:{},fallback:{},children:React.createElement(module.StudioGuestDemo,{key:'long-example',available:true,example:longExample})})));
    const longText=dom.window.document.querySelector('textarea')!;
    const edited=longText.value.replace('An original public prompt.','My edited public prompt.');
    assert.ok(edited.length>4000);
    await act(async()=>{
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(longText,edited);
      longText.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    assert.equal(dom.window.document.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled,true);
    await act(async()=>{
      longText.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      dom.window.document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
    });
    assert.equal(dom.window.document.querySelector('[role="dialog"]'),null,'oversized text cannot trigger sending');
    await act(async()=>button('Ajouter des médias').click());
    const login=dom.window.document.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    const click=new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0});
    await act(async()=>{login.dispatchEvent(click);});
    assert.equal(click.defaultPrevented,true,'login stages a long draft before navigating');
    const staged=JSON.parse(dom.window.sessionStorage.getItem('maxvideoai:guest-creation:v1')??'null');
    assert.ok(staged?.token,'a continuation token exists even when the request exceeds the send limit');
    assert.equal(parseStudioGuestDraft(consumeGuestCreation(dom.window.sessionStorage,'/app/studio',staged.token)),edited);
    assert.equal(consumeGuestCreation(dom.window.sessionStorage,'/app/studio',staged.token),null,'the edited draft is single-use');
    assert.equal(requests,0,'login staging does not send or generate');

    await act(async()=>root.render(React.createElement(I18nProvider,{locale:'fr',dictionary:{},fallback:{},children:React.createElement(module.StudioGuestDemo,{key:'animate',starter:'idea-animate',available:true})})));
    const fromCard=dom.window.document.querySelector('textarea')!;
    assert.match(fromCard.value,/Anime ma photo/);
    assert.equal(dom.window.document.querySelectorAll('[data-demo-reference]').length,0);
    assert.doesNotMatch(dom.window.document.body.textContent??'',/14 secondes/);
    const changed='Mes chevaux dans les vagues. Garde la caméra fixe.';
    await act(async()=>{
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(fromCard,changed);
      fromCard.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    await act(async()=>button('Ajouter des médias').click());
    await act(async()=>button('Fermer').click());
    assert.equal(fromCard.value,changed);
    await act(async()=>dom.window.document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));
    const signIn=dom.window.document.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    assert.ok(signIn);
    assert.equal(new URL(signIn.href).searchParams.get('next'),'/app/studio');
    assert.ok(!decodeURIComponent(signIn.href).includes(changed));
    await act(async()=>{signIn.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));});
    const fromIdea=JSON.parse(dom.window.sessionStorage.getItem('maxvideoai:guest-creation:v1')??'null');
    assert.equal(parseStudioGuestDraft(consumeGuestCreation(dom.window.sessionStorage,'/app/studio',fromIdea.token)),changed);
    await act(async()=>root.render(React.createElement(I18nProvider,{locale:'fr',dictionary:{},fallback:{},children:React.createElement(module.StudioGuestDemo,{key:'edit',starter:'idea-edit',available:true})})));
    assert.match(dom.window.document.querySelector('textarea')!.value,/plusieurs plans/);
    assert.equal(dom.window.document.querySelectorAll('[data-demo-reference]').length,0);
    assert.equal(requests,0,'opening, editing and staging a marketing idea never sends a message or generates media');
  } finally {
    await act(async()=>root.unmount());globalThis.fetch=originalFetch;dom.window.close();
    for(const [key,value] of previous){if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key);}
    if(css)require.extensions['.css']=css;else delete require.extensions['.css'];
  }
});
