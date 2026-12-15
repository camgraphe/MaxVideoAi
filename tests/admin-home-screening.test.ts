import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { openingFilms, exampleFilms } from '../frontend/app/(core)/admin/home/_lib/media';
import { HomeScreening } from '../frontend/app/(core)/admin/home/_components/HomeScreening.client';
import { HERO_ENGINE_MEDIA, HERO_VIDEO_ORDER } from '../frontend/components/marketing/home/home-redesign-visuals';
import { buildReel, buildExampleReel } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/reel';

Object.assign(globalThis, {React});

test('admin screening reads the same cuts and originals as the marketing route and ships one manual player', async () => {
  const opening = openingFilms(true);
  assert.deepEqual(opening,buildReel('fr',null));
  assert.deepEqual(await exampleFilms(true),buildExampleReel('fr',null));
  assert.deepEqual(openingFilms(false).map(media=>media.videoSrc),HERO_VIDEO_ORDER.map(id=>HERO_ENGINE_MEDIA[id].videoSrc));
  const html = renderToStaticMarkup(createElement(HomeScreening,{films:opening,montage:true,heading:'Film',note:'Montage'}));
  assert.equal(html.match(/<video /g)?.length,1);
  assert.match(html,/preload="none"/);
  assert.doesNotMatch(html,/autoPlay/i);
  assert.equal(html.match(/<time>/g)?.length,opening.length);
});

test('legacy slot API respects omitted fields, explicit removal, access and video eligibility', async () => {
  const { outputFiles } = await build({
    entryPoints:['frontend/app/api/admin/homepage/[sectionId]/route.ts'],platform:'node',bundle:true,format:'cjs',write:false,
    plugins:[{name:'fixture',setup(builder) {
      builder.onResolve({filter:/^(@\/|next\/)/}, args=>({path:args.path,namespace:'test'}));
      builder.onLoad({filter:/.*/,namespace:'test'}, ()=>({loader:'js',contents:`
        export const NextResponse=Response, isDatabaseConfigured=()=>true;
        export function requireAdmin(req){ if(!req.headers.has('test'))throw new Error();return 'tester' }
        export function adminErrorToResponse(){ return Response.json({ok:false},{status:403}) }
        export function getSeoVideoById(id){ return id==='public'?{id}:null }
        export const HOMEPAGE_SECTION_TYPES=['hero'],HOMEPAGE_SLOTS_CACHE_TAG='homepage-slots';
        export function updateHomepageSection(id,data){ writes.push(data); }
        export function deleteHomepageSection(){}
        export function listHomepageSections(){return [{id:'slot',videoId:null,key:'hero-1'}]}
        export function logAdminAction(){} export function revalidatePath(){} export function revalidateTag(){}
      `}));
    }}],
  });
  const writes:Record<string,unknown>[]=[];
  const entry={exports:{} as {PUT:(req:Request,props:{params:Promise<{sectionId:string}>})=>Promise<Response>}};
  new Function('module','writes',outputFiles[0].text)(entry,writes);
  const send=(data:object,authorized=true)=>entry.exports.PUT(new Request('http://localhost/admin',{method:'PUT',
    body:JSON.stringify(data),headers:authorized?{test:'1'}:{}}),{params:Promise.resolve({sectionId:'slot'})});
  assert.equal((await send({videoId:null},false)).status,403);
  assert.equal((await send({videoId:'private'})).status,400);
  assert.equal(writes.length,0);
  assert.equal((await send({videoId:null,subtitle:null})).status,200);
  assert.equal(writes[0].videoId,null);
  assert.equal(writes[0].subtitle,null);
  assert.equal(writes[0].title,undefined);
  assert.equal((await send({title:'Nouvelle version'})).status,200);
  assert.equal(writes[1].videoId,undefined);
  assert.equal((await send({videoId:'public'})).status,200);
  assert.equal(writes[2].videoId,'public');
});
