import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { resolveAgentGenerationModeExecutability } from '../frontend/src/server/agent-runtime/model-executability';
import { prepareGpt25Payload } from '../frontend/src/server/images/openai-image-25';
import { OpenAIImageClient } from '../frontend/src/server/images/openai-image-client';
import { openAIImageDeliveryBytes } from '../frontend/src/server/images/openai-image-output-recovery';

const engine = getFalEngineById('gpt-image-2-5-flare')!.engine;
const base = { userId: 'owner', engine, mode: 't2i' as const, prompt: 'A green bottle', resolution: 'landscape_4_3',
  numImages: 1, quality: null, background: null, outputFormat: null, maskUrl: null, referenceUrls: [] as string[] };
const env = { bytePlusEnabled: false, bytePlusApiKey: undefined, openaiApiKey: 'offline-only', falApiKey: '',
  providerEnv: {S3_BUCKET:'b', S3_REGION:'r', S3_ACCESS_KEY_ID:'k', S3_SECRET_ACCESS_KEY:'s'} };

for (const variant of ['flare', 'sunburst']) for (const mode of ['t2i', 'i2i'] as const) {
  test(`2.5 ${variant} ${mode} uses one direct Images POST without fal or 2.6 settings`, async () => {
    const engine = getFalEngineById('gpt-image-2-5-' + variant)!.engine;
    assert.equal(resolveAgentGenerationModeExecutability(engine, mode, env).executable, true);
    assert.equal(resolveAgentGenerationModeExecutability(engine, mode, {...env, openaiApiKey:'', falApiKey:'fal-only'}).executable, false);
    const edit = mode === 'i2i';
    const referenceUrls = edit ? Array.from({length:16}, (_,i) => 'https://example.test/'+i+'.png') : [];
    const maskUrl = edit ? 'https://example.test/mask.png' : null;
    const payload = await prepareGpt25Payload({...base, engine, mode, referenceUrls, maskUrl,
      resolution: edit ? 'auto' : 'square_hd', numImages: 4, quality: 'xhigh', background: 'transparent', outputFormat: 'webp'});
    let calls = 0;
    const client = new OpenAIImageClient({apiKey:'offline-only',fetchFn:async(url, init) => {
      calls++;
      assert.equal(String(url), 'https://api.openai.com/v1/images/' + (edit ? 'edits' : 'generations'));
      assert.equal(init?.method, 'POST');
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model:'gpt-image-2.5-' + variant, size:edit ? 'auto' : '1024x1024', n:4,
        prompt:base.prompt, background:'transparent', quality:'xhigh', output_format:'webp',
        ...(edit ? { images:referenceUrls.map(image_url=>({image_url})), mask:{image_url:maskUrl} } : {}),
      });
      return Response.json({data:[]});
    }});
    await client.generate(mode, payload);
    assert.equal(calls, 1);
  });
}

test('2.5 public sizes preserve framing including physical portrait, exact pixels and custom edits', async () => {
  for (const [resolution, expected] of Object.entries({ landscape_4_3:'1024x768', portrait_4_3:'768x1024',
    square:'1024x1024', portrait_16_9:'864x1536', landscape_16_9:'2048x1152', '1920x1080':'2048x1152',
    '1024x1536':'1024x1536', '2560x1440':'2560x1440', '3840x2160':'3840x2160', custom:'1600x960' })) {
    const payload = await prepareGpt25Payload({...base, resolution, customImageSize:{width:1600,height:960}});
    assert.equal(payload.size, expected);
    assert.equal(payload.quality, 'high');
    assert.equal(payload.output_format, 'png');
  }
});

test('only owned inputs and masks are signed, never a foreign key or an unsafe URL', async () => {
  const signed: string[] = [];
  const deps = { readKey:(url:string)=>new URL(url).pathname.slice(1), ownedKey:({url}:{url:string})=>url.includes('foreign') ? null : new URL(url).pathname.slice(1),
    sign:async(key:string)=>{signed.push(key);return 'https://signed.test/'+key;} };
  const edit = {...base, mode:'i2i' as const, referenceUrls:['https://app.test/a','https://app.test/b'], maskUrl:'https://app.test/mask'};
  const payload = await prepareGpt25Payload(edit,deps);
  assert.deepEqual(signed, ['a','b','mask']);
  assert.deepEqual(payload.images, [{image_url:'https://signed.test/a'},{image_url:'https://signed.test/b'}]);
  assert.deepEqual(payload.mask, {image_url:'https://signed.test/mask'});
  for (const maskUrl of ['https://app.test/foreign', 'http://example.test/file','https://user:pass@app.test/mask']) {
    await assert.rejects(prepareGpt25Payload({...edit, maskUrl},deps), {code:'invalid_parameter'});
  }
  assert.ok(!signed.includes('foreign'));
});

test('reject invalid model bindings, incompatible controls and sizes before any reservation', async () => {
  for (const change of [{engine:getFalEngineById('gpt-image-2-6-flare')!.engine},
    {engine:{...engine,providerMeta:{...engine.providerMeta!,modelSlug:'gpt-image-2.5-sunburst'}}},
    {numImages:5},{resolution:'custom',customImageSize:{width:1001,height:1001}},{resolution:'auto'},
    {maskUrl:'https://example.test/a.png'},{mode:'i2i' as const},{referenceUrls:['https://example.test/a.png']},
    {background:'transparent',outputFormat:'jpeg'}]) {
    await assert.rejects(prepareGpt25Payload({...base, ...change}), {code:'invalid_parameter'});
  }
});

test('Full HD is delivered from a durable 16:9 result without cropping or changing output format',async()=>{
  const context = {engineId:engine.id,resolution:'1920x1080'};
  for(const format of ['png','jpeg','webp'] as const){
    const data = await sharp({create:{width:2048,height:1152,channels:3,background:'blue'}}).toFormat(format).toBuffer();
    const original = {index:0, mimeType:'image/'+format, base64:data.toString('base64')};
    const delivered = await openAIImageDeliveryBytes(original,context);
    const info = await sharp(delivered).metadata();
    assert.deepEqual([info.width,info.height,info.format],[1920,1080,format]);
    assert.deepEqual(await openAIImageDeliveryBytes(original,{...context,resolution:'custom'}),data);
  }
});
