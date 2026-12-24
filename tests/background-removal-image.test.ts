import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { applyBackgroundMask, prepareMaskInput } from '../frontend/src/server/tools/background-image-mask';
import { imageRemovalRequest, PHOTO_REMOVAL, prepareBackgroundImage } from '../frontend/src/server/tools/background-image-source';
import { runBackgroundImage } from '../frontend/src/server/tools/background-image-removal';
import { issueRemovalQuote, requireRemovalQuote, videoRemovalQuoteKey } from '../frontend/src/server/tools/background-removal-quote';
import { validateRemovalOutput } from '../frontend/src/server/tools/background-removal-output-persistence';
import { needsReferencePreflight } from '../frontend/src/lib/reference-rights';
import { parseCutoutDraft } from '../frontend/src/lib/toolbox/quick-settings';
import { validateToolBlock } from '../frontend/src/lib/toolbox/contract';
import { prepareBackgroundRemoval } from '../frontend/src/server/tools/background-removal-prepare';
import type { PricingSnapshot } from '../frontend/types/engines';

const rgb = [11,34,57];
const source = {type:'asset',assetId:'asset-1',kind:'image'} as const;
const settings = {backgroundColor:'Transparent',outputFormat:'png'} as const;
const request = {toolId:'background-removal',mediaType:'image',inputs:[source],...settings};
const price = {currency:'USD',totalCents:5} as PricingSnapshot;
const png = async (data:number[]) => sharp(Buffer.from(data),{raw:{width:data.length/4,height:1,channels:4}}).png().toBuffer();
const toRaw = async (data:Buffer) => [...await sharp(data).ensureAlpha().raw().toBuffer()];
const fixture = async () => {
  const bytes = await png([...rgb,255, ...rgb,255, ...rgb,255, ...rgb,0, ...rgb,16]);
  const matte = await png([0,5,121,255, 0,5,121,136, 0,5,121,1, 0,5,121,255, 0,5,121,255]);
  return {bytes,matte};
};

test('photo drafts and reusable tool blocks are strictly kind-specific', () => {
  assert.deepEqual(parseCutoutDraft(settings),settings);
  assert.equal(needsReferencePreflight('/api/tools/background-removal','POST',JSON.stringify(request)),true);
  assert.ok(!imageRemovalRequest.safeParse({...request,inputs:[source,source]}).success);
  const block = {toolId:'background-removal',version:1,inputs:[source],settings};
  assert.deepEqual(validateToolBlock(block).settings,settings);
  assert.throws(()=>validateToolBlock({...block,inputs:[{...source,kind:'video'}]}));
  for (const patch of [{preserveAudio:true},{acceptedQuote:price},{backgroundColor:'url(secret)'},{outputFormat:'jpg'}]) {
    assert.equal(parseCutoutDraft({...settings,...patch}),null);
    assert.ok(!imageRemovalRequest.safeParse({...request,...patch}).success);
  }
  for(const input of [{...source,kind:'video'},{...source,url:'https://example.com'}, {type:'job-output',kind:'image',jobId:'x'}]) {
    assert.ok(!imageRemovalRequest.safeParse({...request,inputs:[input]}).success);
  }
});

test('photo output copies original RGB, scrubs hidden RGB and preserves original transparency', async () => {
  const {bytes,matte}=await fixture();
  const original=await prepareMaskInput(bytes);
  const output=await applyBackgroundMask(original,matte,'Transparent');
  assert.deepEqual(await toRaw(output),[...rgb,255, ...rgb,136, 0,0,0,0, 0,0,0,0, ...rgb,16]);
  const green=await applyBackgroundMask(original,matte,'Green');
  assert.equal((await sharp(green).metadata()).hasAlpha,false);
  assert.deepEqual((await toRaw(green)).slice(8,12),[0,195,82,255]);
  for (const invalid of [await png([1,2,3,200]),await png(Array(20).fill(255)),await png(Array(20).fill(0)),green]) {
    await assert.rejects(applyBackgroundMask(bytes,invalid,'Transparent'), {code:'invalid_background_mask'});
  }
  const phone=await sharp(bytes).withMetadata({orientation:6}).jpeg().toBuffer();
  const rotated=await sharp(await prepareMaskInput(phone)).metadata();
  assert.deepEqual([rotated.width,rotated.height,rotated.exif],[1,5,undefined]);
});

test('read-only image quote resolves the exact original, rejects another account or a changed source, and binds file and export', async () => {
  const {bytes,matte}=await fixture();
  let changed=false,reads=0;
  const deps={
    resolve:async(user:string,ref:unknown)=>{
      assert.deepEqual(ref,source);reads++;
      if(user!=='owner')throw new Error('not accessible');
      return {id:'private',kind:'image',url:changed && reads%2===0?'https://private.example/replacement':'https://private.example/source'} as never;
    },
    access:async()=>({url:'https://storage.example/owned-original',expires:null}),
    read:async({download_url}:{download_url:string})=>{
      assert.equal(download_url,'https://storage.example/owned-original');return {bytes,mimeType:'image/png'} as never;
    },
    price:async ({productKey,quantity}:{productKey:string;quantity?:number})=>{
      assert.equal(productKey,PHOTO_REMOVAL.productKey);assert.equal(quantity,1);return price;
    },
  };
  const prepare=(patch={},api={})=>prepareBackgroundImage({...request,...patch},'owner',{...deps,...api});
  const first=await prepare();
  const initialReads=reads;
  const [transparent, black] = await Promise.all([
    prepareBackgroundImage(request,'owner',deps,'quote'),
    prepareBackgroundImage({...request,backgroundColor:'Black'},'owner',deps,'quote'),
  ]);
  assert.equal(reads-initialReads,2,'one inspection including a post-read ownership check');
  assert.deepEqual(transparent.key,first.key);
  assert.notDeepEqual(transparent.key,black.key,'the two quotes still bind separate backgrounds');
  const quote=issueRemovalQuote(first.key,first.pricing);
  assert.equal(requireRemovalQuote(quote,(await prepare()).key,price),quote.quoteId);
  assert.doesNotMatch(JSON.stringify(quote),/https|private|asset-1|base64/);
  const updated=await prepare({},{read:async()=>({bytes:matte})});
  for (const key of [updated.key,(await prepare({backgroundColor:'Black'})).key,['someone else',...first.key.slice(1)]]) {
    assert.throws(()=>requireRemovalQuote(quote,key,price),{code:'quote_changed'});
  }
  for (const accepted of [undefined,price,{...quote,totalCents:4},{...quote,currency:'EUR'},{...quote,quoteId:'broken'}]) {
    assert.throws(()=>requireRemovalQuote(accepted,first.key,price),{code:'quote_changed'});
  }
  changed=true;
  await assert.rejects(prepare(),{code:'invalid_background_image'});
  await assert.rejects(prepareBackgroundImage(request,'another',deps),{code:'invalid_background_image'});
  await assert.rejects(prepare({},{read:async()=>({bytes:Buffer.from('bad')})}),{code:'invalid_background_image'});
  await assert.rejects(prepare({},{price:async()=>({...price,totalCents:0})}),{code:'pricing_error'});
});

test('image execution requires an accepted price and saves only the verified PNG or requests a refund', async () => {
  const {bytes,matte}=await fixture();
  const events:string[]=[];
  const prep={key:['file'],bytes,pricing:price,width:5,height:1,input:source,...settings};
  const accepted=issueRemovalQuote(prep.key,price);
  const deps={
    prepare:async()=>prep,
    storage:()=>true,
    reserve:async()=>{events.push('debit');return {} as never;},
    mask:async(original:Buffer)=>{events.push('mask');assert.deepEqual(await toRaw(original),await toRaw(bytes));return {bytes:matte,requestId:'private-id',cost:null};},
    save:async(file:Buffer)=>{events.push('save');assert.deepEqual((await toRaw(file)).slice(8,12),[0,0,0,0]);return {url:'https://example.com/saved.png',mimeType:'image/png' as const};},
    complete:async()=>{events.push('complete');return {outputId:'img-A',assetId:'asset-A'};},
    log:async()=>{},refund:async()=>{events.push('refund');return true;},
  };
  await assert.rejects(runBackgroundImage('owner',request,undefined,deps),{code:'quote_changed'});
  await assert.rejects(runBackgroundImage('owner',request,{...accepted,totalCents:4},deps),{code:'quote_changed'});
  assert.deepEqual(events,[]);
  const result=await runBackgroundImage('owner',request,accepted,deps);
  assert.equal(result.output.outputId,'img-A');
  assert.doesNotMatch(JSON.stringify(result),/private-id|provider|data:image/);
  assert.deepEqual(events,['debit','mask','save','complete']);
  events.length=0;
  await assert.rejects(runBackgroundImage('owner',request,accepted,{...deps,mask:async()=>{throw new Error('secret');}}),
    {code:'background_image_failed',message:'Image background removal could not be completed.'});
  assert.deepEqual(events,['debit','refund']);
});

test('a private video uses renewable access for inspection while its quote binds the canonical asset and owner', async () => {
  const videoUrl = 'https://storage.example/original.mp4';
  const sourceRef = {type:'asset',assetId:'asset-A',kind:'video'} as const;
  const input = {videoUrl,sourceRef};
  const reads: string[] = [];
  const media = {
    resolve: async (owner:string, ref: unknown) => {
      assert.deepEqual(ref, sourceRef);
      if(owner !== 'alice') throw new Error('inaccessible');
      return {id:'private',kind:'video',url:videoUrl} as never;
    },
    access: async () => ({url:videoUrl + '?signature=' + reads.length,expires:null}),
  };
  const inspect = async (url:string, owner:string, options?:{refresh?:boolean;ownedUrl?:string}) => {
    assert.equal(owner,'alice');
    assert.equal(options?.ownedUrl,videoUrl);
    assert.equal(options?.refresh,reads.length>0);
    reads.push(url);
    return {durationSec:10,width:854,height:480,fps:30,hasAudio:true,sourceDigest:'video-bytes'};
  };
  const first = await prepareBackgroundRemoval(input,'alice','quote',inspect,media);
  const next = await prepareBackgroundRemoval(input,'alice','submit',inspect,media);
  assert.deepEqual(reads,[videoUrl + '?signature=0',videoUrl + '?signature=1']);
  assert.equal(next.downloadUrl,reads[1]);
  const key = videoRemovalQuoteKey('alice',videoUrl,first);
  assert.doesNotMatch(JSON.stringify(key), /signature/);
  const accepted = issueRemovalQuote(key,price);
  assert.equal(requireRemovalQuote(accepted,videoRemovalQuoteKey('alice',videoUrl,next),price),accepted.quoteId);
  for (const [owner,url] of [['bob',videoUrl],['alice',videoUrl+'-other']]) {
    await assert.rejects(prepareBackgroundRemoval({...input,videoUrl:url},owner,'submit',inspect,media),{code:'background_source_unavailable'});
  }
  assert.equal(reads.length,2);
});

test('video quotes reject different bytes under an unchanged URL and incorrect output containers',async()=>{
  const url = 'https://example.com/clip';
  const inspect=(sourceDigest:string)=>prepareBackgroundRemoval({videoUrl:url},'alice','quote',
    async()=>({durationSec:10,width:854,height:480,fps:30,hasAudio:true,sourceDigest}));
  const key=videoRemovalQuoteKey('alice',url,await inspect('first'));
  const second=videoRemovalQuoteKey('alice',url,await inspect('second'));
  const accepted=issueRemovalQuote(key,{...price,totalCents:100});
  assert.throws(()=>requireRemovalQuote(accepted,second,{...price,totalCents:100}),{code:'quote_changed'});
  const expected={durationSec:2,outputCodec:'webm_vp9',transparent:true,preserveAudio:true} as const;
  const output={facts:{width:854,height:480,durationSec:2.007,fps:30,hasAudio:true},codec:'vp9',format:'matroska,webm',brand:'',hasAlpha:true,docType:'webm'};
  validateRemovalOutput(expected,output);
  for(const update of [{docType:'matroska'},{hasAlpha:false},{codec:'vp8'},{facts:{...output.facts,durationSec:1}},{facts:{...output.facts,hasAudio:false}}]) {
    assert.throws(()=>validateRemovalOutput(expected,{...output,...update}),{code:'background_output_mismatch'});
  }
});
