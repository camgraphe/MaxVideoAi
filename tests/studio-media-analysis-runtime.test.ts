import test from 'node:test';
import assert from 'node:assert/strict';
import {studioAnalysisPolicy,quoteStudioAnalysis,priceStudioAnalysis} from '../frontend/src/server/studio/media-analysis/policy';
import {analysisSampleTimes,sceneSampleTimes,readBoundedAnalysisBody,analysisSourceFingerprint,extractStudioAnalysisSource} from '../frontend/src/server/studio/media-analysis/source';
import {parseStudioAnalysisObservations,buildStudioAnalysisVisualInput,readStudioAnalysisProviderCost} from '../frontend/src/server/studio/media-analysis/provider';

export const policyFixture={version:'test-policy-v1',processingNanoUsdPerSecond:100_000,marginPercent:1,video:{maxInputTokens:20_000,maxOutputTokens:2200},audio:null};
test('a short requested interval still covers the fixed original-download and decoder overhead',()=>{
  const policy={...policyFixture,processingBaseNanoUsd:20_000_000};
  assert.ok(studioAnalysisPolicy({STUDIO_MEDIA_ANALYSIS_ENABLED:'true',STUDIO_MEDIA_ANALYSIS_APPROVED_POLICY:policy.version,STUDIO_MEDIA_ANALYSIS_POLICY_JSON:JSON.stringify(policy)}));
  assert.equal(priceStudioAnalysis(policy,.25,0).processingNanoUsd,20_025_000);
  assert.equal(priceStudioAnalysis(policy,.25,0).supplierNanoUsd,20_025_000);
});
test('settlement requires the exact provider model, metered token bounds and supported tier',()=>{
  const snapshot={id:'response',model:'gpt-6.1-sol',serviceTier:'default',usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:20},outputText:'',inputTokens:100,outputTokenBound:2200,providerNanoUsd:450_000};
  assert.equal(readStudioAnalysisProviderCost(snapshot,'video',policyFixture),450_000);
  assert.equal(readStudioAnalysisProviderCost({...snapshot,model:'gpt-6-luna'},'video',policyFixture),null);
  assert.equal(readStudioAnalysisProviderCost({...snapshot,inputTokens:99},'video',policyFixture),null);
  assert.equal(readStudioAnalysisProviderCost({...snapshot,serviceTier:'flex'},'video',policyFixture),null);
});
test('analysis fails closed without an explicitly qualified versioned policy',()=>{
  assert.equal(studioAnalysisPolicy({}),null);
  assert.equal(studioAnalysisPolicy({STUDIO_MEDIA_ANALYSIS_ENABLED:'true',STUDIO_MEDIA_ANALYSIS_POLICY_JSON:JSON.stringify(policyFixture)}),null);
  assert.ok(studioAnalysisPolicy({STUDIO_MEDIA_ANALYSIS_ENABLED:'true',STUDIO_MEDIA_ANALYSIS_APPROVED_POLICY:'test-policy-v1',STUDIO_MEDIA_ANALYSIS_POLICY_JSON:JSON.stringify(policyFixture)}));
});
test('the real decoder produces timestamped JPEGs and a bounded mono music window',async()=>{
  const {mkdtemp,readFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');const path=await import('node:path');
  const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');
  const {createRequire}=await import('node:module');
  const installer=createRequire(path.resolve('frontend/package.json'))('@ffmpeg-installer/ffmpeg');
  const directory=await mkdtemp(path.join(tmpdir(),'analysis-test-'));
  try {
    const video=path.join(directory,'fixture.mp4');
    await promisify(execFile)(installer.path,['-nostdin','-loglevel','error','-f','lavfi','-i','color=c=blue:s=128x96:r=24','-f','lavfi','-i','sine=frequency=440:sample_rate=16000','-t','2','-c:v','libx264','-c:a','aac',video]);
    const bytes=await readFile(video);
    const ref={type:'asset' as const,assetId:'ma_'+'a'.repeat(32),kind:'video' as const};
    const media={id:'owned',ref,kind:'video' as const,url:'https://cdn.maxvideoai.com/local-fixture.mp4',durationSec:2,sizeBytes:bytes.length,mime:'video/mp4',thumbUrl:null,previewUrl:null,mediaFacts:null,originalAccess:{type:'external' as const}};
    const request={ref,goal:'Describe color',reason:'requested' as const,startSec:.5,endSec:1.5};
    const dependencies={fetchSource:async()=>new Response(bytes)};
    const extracted=await extractStudioAnalysisSource(media,request,AbortSignal.timeout(20_000),dependencies);
    assert.equal(extracted.frames.length,12);assert.equal(extracted.frames[0].atSec,.5);
    assert.ok(extracted.frames.every(frame=>frame.imageUrl.startsWith('data:image/jpeg;base64,')));
    const cuts=path.join(directory,'cuts.mp4');
    await promisify(execFile)(installer.path,['-nostdin','-loglevel','error','-f','lavfi','-i','color=c=black:s=128x96:r=24:d=1.625','-f','lavfi','-i','color=c=white:s=128x96:r=24:d=2.375',
      '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0','-c:v','mpeg4',cuts]);
    const clip=await readFile(cuts);
    const sampled=await extractStudioAnalysisSource({...media,durationSec:4,sizeBytes:clip.length},{...request,startSec:.5,endSec:3.5},
      AbortSignal.timeout(20000),{fetchSource:async()=>new Response(clip),preferScenes:true});
    assert.equal(sampled.frames.length,12);
    assert.ok(sampled.frames.some(frame=>Math.abs(frame.atSec-1.625)<.005),JSON.stringify(sampled.frames.map(f=>f.atSec)));
    assert.equal(new Set(sampled.frames.map(frame=>frame.imageUrl)).size,2);
    const audioRef={...ref,kind:'audio' as const};
    const audio=await extractStudioAnalysisSource({...media,ref:audioRef,kind:'audio',mime:'audio/mp4'},{...request,ref:audioRef},AbortSignal.timeout(20_000),dependencies);
    const soundtrack=await extractStudioAnalysisSource(media,{...request,modality:'audio'},AbortSignal.timeout(20_000),dependencies);
    assert.equal(soundtrack.audioBase64,audio.audioBase64,'Video sound uses the bounded audio adapter without pretending frames contain sound');
    assert.equal(Buffer.from(audio.audioBase64!,'base64').subarray(0,4).toString(),'RIFF');
    assert.equal(audio.sourceHash,extracted.sourceHash);assert.equal(audio.frames.length,0);
    const privateVideo=path.join(directory,'private.ts');
    await promisify(execFile)(installer.path,['-nostdin','-loglevel','error','-i',video,'-c','copy','-f','mpegts',privateVideo]);
    const playlist=Buffer.from(`#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:2,\n${privateVideo}\n#EXT-X-ENDLIST\n`);
    await assert.rejects(extractStudioAnalysisSource(media,request,AbortSignal.timeout(20_000),{fetchSource:async()=>new Response(playlist)}),/format|Invalid|ANALYSIS|failed|Command/i,'A media-labelled playlist cannot read other local files');
  } finally {await rm(directory,{recursive:true,force:true});}
});
test('credit ceiling covers processing and bounded model usage, exact settlement never exceeds it',()=>{
  const quote=quoteStudioAnalysis(policyFixture,'video',30);
  const price=priceStudioAnalysis(policyFixture,30,10_000_000);
  assert.ok(quote.maxCredits>=price.credits);
  assert.throws(()=>quoteStudioAnalysis(policyFixture,'audio',30));
});
test('sampling covers an interval with exact source times and explicitly remains sparse',()=>{
  const times=analysisSampleTimes(15,45);
  assert.equal(times.length,12);assert.equal(times[0],15);assert.ok(times.at(-1)!<45);
  assert.throws(()=>analysisSampleTimes(30,15));
  assert.deepEqual(sceneSampleTimes(15,45,'invalid metadata'),times);
  const cuts=sceneSampleTimes(15,45,[[-1,.9],[0,.6],[2,.4],[2.25,.9],[2.6,.6],[29.99,.9],[45,.9]]
    .map(([pts,score])=>'pts_time:'+pts+'\nlavfi.scene_score='+score).join('\n'));
  assert.deepEqual(cuts,[15,17.25,...times.slice(2)]);
});
test('download bounds streamed bytes even without a Content-Length',async()=>{
  const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(8));c.enqueue(new Uint8Array(8));c.close();}});
  await assert.rejects(readBoundedAnalysisBody(new Response(stream),10),/SOURCE_TOO_LARGE/);
});
test('a changed source invalidates its frozen analysis identity',()=>{
  const source={ref:{type:'asset',assetId:'ma_'+'a'.repeat(32),kind:'video'},url:'https://cdn.maxvideoai.com/a.mp4',durationSec:30,sizeBytes:800};
  assert.notEqual(analysisSourceFingerprint(source),analysisSourceFingerprint({...source,url:'https://cdn.maxvideoai.com/b.mp4'}));
});
test('native visual input preserves timestamped frames and validates observations against coverage',()=>{
  const request={ref:{type:'asset' as const,assetId:'ma_'+'a'.repeat(32),kind:'video' as const},goal:'Find the turn',reason:'requested' as const,startSec:10,endSec:20};
  const input=buildStudioAnalysisVisualInput(request,[{atSec:10,imageUrl:'data:image/jpeg;base64,AAAA'}]);
  assert.equal(input.model,'gpt-6.1-sol');assert.match(JSON.stringify(input.input),/AAAA/);
  const payload={summary:'A turn is visible.',observations:[{startSec:12,endSec:14,text:'Character turns.',kind:'observed'}]};
  assert.equal(parseStudioAnalysisObservations(JSON.stringify(payload),request,[10]).coverage.complete,false);
  assert.throws(()=>parseStudioAnalysisObservations(JSON.stringify({...payload,observations:[{...payload.observations[0],endSec:21}]}),request,[10]),/OBSERVATION/);
});
