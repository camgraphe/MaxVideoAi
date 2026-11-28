import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptedVideoRouterQuoteCheck } from './helpers/videorouter-estimate';
import { deriveGenerationAttachmentReferences } from '../frontend/app/api/generate/_lib/attachment-references';
import { resolveWanMediaInputs } from '../frontend/src/lib/video-routing/wan-media';
import type { PurchaseRequest } from '../frontend/src/server/video-providers/purchase/types';
import { planWanPurchase } from '../frontend/src/server/video-providers/purchase-router';
import type { AlibabaVideoPayload } from '../frontend/src/server/video-providers/alibaba-model-studio/types';
import { buildBotSmartWanRequest, createVideoRouterClient } from '../frontend/src/server/video-providers/videorouter/wan-prime';
import { configuredWanPurchaseCanary } from '../frontend/src/server/video-providers/router';

const text: PurchaseRequest = {
  engineId: 'wan-3-prime', mode: 't2v', resolution: '720p', aspectRatio: '16:9', durationSec: 30,
  images: 0, hasVideo: false, inputVideoSeconds: 0, hasAudioReference: false, hasDocument: false,
  hasEndFrame: false, audioEnabled: true, promptExpansionEnabled: true, hasSeed: false, promptCharacters: 15,
};
const image = { ...text, mode: 'ref2v', images: 1, ownedReferenceImages: true, durationSec: 4 };
const standard = { ...image, engineId: 'wan-3', aspectRatio: '9:16', resolution: '480p' };
const publicPlan = (r: PurchaseRequest) => planWanPurchase(r, {}, 'with-videorouter');

test('the reviewed Wan families share the purchase ceiling and preserve their original direct fallback order', () => {
  for (const [request, costMicros] of [[text, 2441550], [image, 325540], [standard, 90610]] as const) {
    const plan = publicPlan(request);
    assert.equal(plan.canaryEligible, true);
    assert.deepEqual(plan.order, ['videorouter', 'alibaba_model_studio', 'fal']);
    assert.equal(plan.candidates.find(c => c.provider === 'videorouter')?.costMicros, costMicros);
    const limit = { ceilingMicros: costMicros - 1 };
    const conditional = planWanPurchase(request, limit, 'with-videorouter', Date.parse('2026-11-28T12:00Z'));
    assert.deepEqual(planWanPurchase(request, limit, 'with-videorouter', Date.parse('2026-12-20T12:00Z')).order, []);
    assert.deepEqual(conditional.order, ['videorouter']);
    assert.ok(conditional.candidates[0].costMicros! < costMicros);
    assert.match(conditional.candidates[0].tariff, /account quote/);
    assert.deepEqual(planWanPurchase(request, { ceilingMicros: Math.floor(costMicros * 0.98) }, 'with-videorouter').order, []);
  }
  for (const diff of [{ images: 11 }, { hasAudioReference: true }, { hasSeed: true }, { audioEnabled: undefined },
    { mode: 'i2v', hasStartFrame: true, firstFrameAspectRatio: '4:3' }, { promptExpansionEnabled: undefined },
    { hasDocument: true }, { hasVideo: true, inputVideoSeconds: 3 }, { hasUnpricedOptions: true },
    { aspectRatio: 'auto' }, { aspectRatio: '1:1' }, { hasEndFrame: true },
    { ownedReferenceImages: false }, { ownedReferenceImages: undefined }, { promptCharacters: 0 }]) {
    assert.equal(publicPlan({ ...image, ...diff }).canaryEligible, false, JSON.stringify(diff));
  }
});

test('all native tiers, integer durations, both framings and ten ordered image slots use the host rate', () => {
  const cases = [
    { engineId: 'wan-3', rates: [22_100, 44_100, 88_200], alibaba: [50_000, 100_000, 200_000] },
    { engineId: 'wan-3-prime', rates: [39_700, 79_400, 158_800], alibaba: [68_000, 140_000, 280_000] },
  ];
  for (const { engineId, rates, alibaba } of cases) {
    for (const [tier, resolution] of ['480p', '720p', '1080p'].entries()) {
      for (let durationSec = 2; durationSec <= 30; durationSec++) {
        for (const aspectRatio of ['16:9', '9:16']) {
          for (let images = 0; images <= 10; images++) {
            const facts = { ...image, engineId, durationSec, resolution, aspectRatio, images,
              mode: images ? 'ref2v' : 't2v', audioEnabled: images % 2 === 0, promptExpansionEnabled: durationSec % 2 === 0 };
            const plan = publicPlan(facts);
            assert.equal(plan.order[0], 'videorouter');
            const price = plan.candidates[0].costMicros;
            assert.equal(price, Math.ceil(durationSec * rates[tier] * 1.025 - 1e-8));
            assert.ok(price! < durationSec * alibaba[tier] * (engineId === 'wan-3' ? 0.7 : 1));
          }
        }
      }
    }
  }
});

test('image-to-video inherits the first frame, preserves both roles, and needs trusted dimensions for a fixed format', () => {
  const frames: AlibabaVideoPayload = {
    model: 'wan3.0-video', input: {prompt: 'Open on the wide table, then hold on the empty chair.',
      media: [{type: 'first_frame', url: 'https://media.example.test/start'}, {type: 'last_frame', url: 'https://media.example.test/end'}]},
    parameters: { duration: 5, resolution: '720P', ratio: '4:3', audio: false, prompt_extend: false, watermark: false },
  };
  const facts = { ...image, mode: 'i2v', aspectRatio: '4:3', hasStartFrame: true, hasEndFrame: true };
  assert.equal(publicPlan(facts).canaryEligible, false);
  assert.equal(publicPlan({ ...facts, firstFrameAspectRatio: '3:4' }).canaryEligible, false);
  assert.equal(publicPlan({ ...facts, firstFrameAspectRatio: '4:3' }).canaryEligible, true);
  assert.equal(publicPlan({ ...facts, aspectRatio: 'adaptive' }).canaryEligible, true);
  assert.throws(() => buildBotSmartWanRequest(frames), /UNSUPPORTED/);
  const body = buildBotSmartWanRequest(frames, '4:3').body;
  assert.equal(body.aspect_ratio, undefined);
  assert.equal(body.input_references, undefined);
  assert.equal(body.generate_audio, false);
  assert.equal(body.prompt_extend, false);
  assert.equal(body.start_image_url, 'https://media.example.test/start');
  assert.equal(body.end_image_url, 'https://media.example.test/end');
});

test('flat and attachment projections retain repeated positional references and preserve their order once', () => {
  const urls = ['https://media.example.test/blue', 'https://media.example.test/red', 'https://media.example.test/blue'];
  const attachments = urls.map(url => ({kind: 'image' as const, slotId: 'reference_image_urls', url,
    name: 'frame.jpg', type: 'image/jpeg', size: 400}));
  const source = deriveGenerationAttachmentReferences({engineId:'wan-3', mode:'ref2v', attachments, referenceImages:urls});
  assert.deepEqual(source.normalizedReferenceImages, urls);
  const media = resolveWanMediaInputs({imageUrl:null, falPayload:{engineId:'wan-3', mode:'ref2v',
    prompt:'Image 1 and Image 3 show the returning subject.',referenceImages:source.normalizedReferenceImages,inputs:attachments}});
  assert.deepEqual(media.referenceImages.map(asset => asset.url), urls);
});

test('Prime and Standard have independent audience switches', t => {
  const names = ['VIDEOROUTER_API_KEY','WAN_PRIME_VIDEOROUTER_CANARY','WAN_STANDARD_VIDEOROUTER_CANARY'];
  const previous = Object.fromEntries(names.map(n => [n, process.env[n]]));
  t.after(() => { for (const [k,v] of Object.entries(previous)) { if (v == null) delete process.env[k]; else process.env[k]=v; } });
  process.env.VIDEOROUTER_API_KEY = 'offline';
  process.env.WAN_PRIME_VIDEOROUTER_CANARY = 'public';
  process.env.WAN_STANDARD_VIDEOROUTER_CANARY = 'admin';
  assert.equal(configuredWanPurchaseCanary('wan-3-prime',false),'with-videorouter');
  assert.equal(configuredWanPurchaseCanary('wan-3',false),undefined);
  assert.equal(configuredWanPurchaseCanary('wan-3',true),'with-videorouter');
});

test('the encoded reference reaches the paid request only after a matching model, count and quote', async () => {
  const referenceUrl = 'https://example.test/prepared-image';
  const payload: AlibabaVideoPayload = { model: 'wan3.0-video', input: { prompt: 'Rotate the watch', media: [{type:'reference_image',url:referenceUrl}] },
    parameters: { duration:4, resolution:'480P', ratio:'9:16', audio:true, prompt_extend:true, watermark:false } };
  for (const refCount of [0,1]) {
    const bodies: Record<string,unknown>[] = [];
    const client = createVideoRouterClient('fixture', async (url, options) => {
      const body=JSON.parse(String(options?.body));
      bodies.push(body);
      assert.deepEqual(body.provider,{only:['botsmart'],allow_fallbacks:false});
      assert.equal(body.model,'alibaba/wan-3.0/botsmart');
      assert.deepEqual(body.input_references,[{type:'image_url',image_url:{url:referenceUrl}}]);
      if (String(url).endsWith('/pricing/estimate')) return Response.json({
        object:'pricing.estimate',type:'video',model:'botsmart/wan-3.0',currency:'USD',estimated_cost_usd:.089505,max_cost_usd:.089505,
        assumptions:{duration_secs:4,resolution:'480p',aspect_ratio:'9:16',reference_images:refCount},
        request_check: acceptedVideoRouterQuoteCheck('botsmart/wan-3.0', 4, '480p'),
      });
      return Response.json({id:'botsmart:verified'});
    });
    if (refCount === 1) {
      assert.equal((await client.createVideo(payload)).providerJobId,'botsmart:verified');
      assert.equal(bodies.length,2);
    } else {
      await assert.rejects(client.createVideo(payload), /VIDEOROUTER_QUOTE_UNAVAILABLE/);
      assert.equal(bodies.length,1);
    }
  }
});
