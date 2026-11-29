import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { acceptedVideoRouterQuoteCheck } from './helpers/videorouter-estimate';
import { qualifyWanReferenceRecovery } from './helpers/wan-reference-recovery';
import { buildFalRequestParts } from '../frontend/app/api/generate/_lib/fal-request';
import type { PricingSnapshot } from '@maxvideoai/pricing';
import {
  createAtomicInitialVideoJob,
  type CreateVideoInitialJobParams,
} from '../frontend/app/api/generate/_lib/initial-video-job';
import { submitAlibabaModelStudioGenerateTask } from '../frontend/app/api/generate/_lib/alibaba-model-studio-submission';
import { getDb } from '../frontend/src/lib/db';
import { ENV } from '../frontend/src/lib/env';
import { getFalClient } from '../frontend/src/lib/fal-client';
import { getWalletBalanceCents } from '../frontend/src/lib/wallet';
import { AlibabaModelStudioError } from '../frontend/src/server/video-providers/alibaba-model-studio/errors';
import type { AlibabaVideoPayload } from '../frontend/src/server/video-providers/alibaba-model-studio/types';
import { createVideoRouterClient } from '../frontend/src/server/video-providers/videorouter/wan-prime';
import { reconcileVideoRouterCosts } from '../frontend/src/server/video-providers/videorouter/settlement';
import type { NormalizedVideoProviderTask } from '../frontend/src/server/video-providers/types';
import { resolveVideoProviderRoutingPlan } from '../frontend/src/server/video-providers/router';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

const text = { mode: 't2v', seconds: 15, resolution: '480p', supplierMicros: 1_020_000, quoteCents: 147 } as const;
const reference = {
  mode: 'ref2v',
  seconds: 4,
  resolution: '720p',
  supplierMicros: 560_000,
  quoteCents: 85,
} as const;
type Profile = {
  mode: 't2v' | 'ref2v' | 'i2v'; seconds: number; resolution: string; supplierMicros: number; quoteCents: number;
  audio?: boolean; expand?: boolean; engine?: 'wan-3' | 'wan-3-prime'; ratio?: string;
  ownedRef?: boolean; refCount?: number; endFrame?: boolean; prompt?: string; publicUser?: boolean;
};
const engineId = 'wan-3-prime';
const userId = 'pilot-owner';
const refUrl = 'https://example.test/reference.png';
const prompt = 'A watchmaker lifts the brass escapement under a warm bench lamp. Keep the mechanism in focus.';
const firstFrameUrl = 'https://example.test/first-frame.png';
const lastFrameUrl = 'https://example.test/last-frame.png';
function referenceUrls(profile: Profile) {
  return profile.mode === 'ref2v' ? Array.from({ length: profile.refCount ?? 1 },
    (_, index) => index === 0 ? refUrl : 'https://example.test/reference-' + index + '.png') : [];
}
const signedUrl = (url: string) => url.replace('https://example.test/', 'https://storage.example.test/grants/');

function initialJob(jobId: string, profile: Profile) {
  const profileEngine = profile.engine ?? engineId;
  const totalCents = profile.quoteCents;
  const baseCents = profile.supplierMicros / 10_000;
  const pricing: PricingSnapshot = {
    currency: 'USD',
    totalCents,
    subtotalBeforeDiscountCents: totalCents,
    addons: [],
    base: { seconds: profile.seconds, rate: baseCents / profile.seconds, amountCents: baseCents },
    margin: { amountCents: totalCents - baseCents },
    meta: { pricingMode: 'manual_tariff', customerTariffRevision: 7 },
  };
  const receipt = {
    jobId,
    userId,
    amountCents: totalCents,
    currency: 'USD',
    description: 'Wan Prime offline quote',
    snapshot: pricing,
    auditPricingSnapshot: pricing,
    applicationFeeCents: null,
    vendorAccountId: null,
  };
  const initial: CreateVideoInitialJobParams = {
    jobId,
    userId,
    paymentMode: 'wallet',
    walletReservation: 'reserve',
    funding: { kind: 'wallet', reservation: 'reserve' },
    preferredCurrency: 'usd',
    resolvedCurrencyLower: 'usd',
    pendingReceipt: receipt,
    jobInsert: {
      jobId,
      userId,
      engineId: profileEngine,
      engineLabel: profileEngine === 'wan-3' ? 'Wan 3' : 'Wan 3 Prime',
      durationSec: profile.seconds,
      prompt: profile.prompt ?? prompt,
      thumbUrl: '/thumb.svg',
      aspectRatio: profile.ratio ?? '16:9',
      hasAudio: profile.audio ?? true,
      canUpscale: false,
      previewFrame: '/thumb.svg',
      batchId: null,
      groupId: null,
      iterationIndex: null,
      iterationCount: null,
      renderIdsJson: null,
      heroRenderId: null,
      localKey: null,
      message: null,
      etaSeconds: null,
      etaLabel: null,
      provider: 'alibaba_model_studio',
      finalPriceCents: totalCents,
      pricingSnapshotJson: JSON.stringify(pricing),
      costBreakdownJson: null,
      settingsSnapshotJson: JSON.stringify({
        inputMode: profile.mode,
        core: { resolution: profile.resolution, durationSec: profile.seconds, aspectRatio: profile.ratio ?? '16:9', audio: profile.audio ?? true },
        refs: { referenceImages: referenceUrls(profile) },
        advanced: { extraInputValues: profile.expand === undefined ? null : { enable_prompt_expansion: profile.expand } },
      }),
      currency: 'USD',
      vendorAccountId: null,
      paymentStatus: 'paid_wallet',
      stripePaymentIntentId: null,
      stripeChargeId: null,
      visibility: 'private',
      indexable: false,
    },
  };
  return { receipt, pricing, initial };
}

test(
  'Wan Prime installed pilot routes funded quotes in disposable PostgreSQL with offline supplier transports',
  { timeout: 90_000 },
  async (t) => {
    const pg = await startDisposablePostgres('wan-prime-installed-pilot');
    const env = {
      DATABASE_URL: pg.databaseUrl,
      VERCEL_ENV: 'preview',
      WAN_PRIME_EXISTING_PROVIDERS_ADMIN_CANARY: '1',
      APIMART_WAN_PRIME_ADMIN_CANARY: '0',
      APIMART_API_KEY: '',
      ALIBABA_MODEL_STUDIO_POLL_TOKEN: 'offline-cron',
      ALIBABA_MODEL_STUDIO_ENABLED: '0',
      WAN_PRIME_PURCHASE_CEILING_USD: '',
    };
    const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
    Object.assign(process.env, env);
    const previousFalKey = ENV.FAL_API_KEY;
    ENV.FAL_API_KEY = 'offline-only';
    t.after(async () => {
      await getDb().end();
      ENV.FAL_API_KEY = previousFalKey;
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await pg.cleanup();
    });
    await createPaidGenerationTestSchema(pg.pool);
    await pg.pool.query(readFileSync('neon/migrations/21_provider_attempts.sql', 'utf8'));
    await pg.pool.query(`ALTER TABLE app_jobs ADD COLUMN mcp_trial_outcome_disposition text;
    CREATE TABLE fal_queue_log(job_id text,provider text,provider_job_id text,engine_id text,status text,payload jsonb);
    CREATE TABLE app_customer_tariff_state(singleton boolean PRIMARY KEY, revision bigint, active boolean);
    INSERT INTO app_customer_tariff_state VALUES(true,7,true);`);
    await pg.pool.query(
      "INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES($1,'topup',10000,'USD')",
      [userId],
    );
    const read = async <T>(sql: string, values: unknown[] = []): Promise<T[]> =>
      (await pg.pool.query<T>(sql, values)).rows;
    const receipts = (jobId: string) =>
      read<{ type: string; amount_cents: number }>(
        'SELECT type,amount_cents FROM app_receipts WHERE job_id=$1 ORDER BY id',
        [jobId],
      );
    const job = async (jobId: string) =>
      (
        await read<{
          status: string;
          payment_status: string;
          provider: string;
          provider_job_id: string | null;
          final_price_cents: number;
          pricing_snapshot: PricingSnapshot;
        }>('SELECT * FROM app_jobs WHERE job_id=$1', [jobId])
      )[0];
    const attempts = (jobId: string) =>
      read<{
        id: string;
        provider: string;
        status: string;
        fallback_to_attempt_id: string | null;
        provider_job_id: string | null;
        request_snapshot: {
          purchaseRouting: {
            mode: string;
            order: string[];
            ceilingMicros: number;
            candidates: { provider: string; costMicros: number }[];
          };
        };
      }>(
        'SELECT a.* FROM provider_attempts a JOIN app_jobs j ON j.id=a.job_id WHERE j.job_id=$1 ORDER BY a.attempt_index',
        [jobId],
      );
    t.mock.method(getFalClient(), 'subscribe', async () => assert.fail('Fal must enqueue exactly once'));
    const falPosts: { path: string; body: Record<string, unknown> }[] = [];
    t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      assert.equal(url.origin, 'https://queue.fal.run');
      assert.equal(init?.method, 'POST');
      const body = JSON.parse(String(init?.body));
      falPosts.push({ path: url.pathname, body });
      return Response.json({ request_id: 'fal-' + body.metadata.app_job_id }, { status: 202 });
    });

    function request(jobId: string, profile: Profile, direct: (payload: AlibabaVideoPayload) => Promise<NormalizedVideoProviderTask>,
      routerFetch?: typeof fetch) {
      const profileEngine = profile.engine ?? engineId;
      const ratio = profile.ratio ?? '16:9';
      const { initial, pricing, receipt } = initialJob(jobId, profile);
      const plan = resolveVideoProviderRoutingPlan({
        engineId: profileEngine,
        mode: profile.mode,
        isAdmin: profile.publicUser !== true,
        env: { ALIBABA_MODEL_STUDIO_ENABLED: '1', ALIBABA_MODEL_STUDIO_FALLBACK_TO_FAL_ENABLED: '1',
          ALIBABA_MODEL_STUDIO_ADMIN_ONLY:'0', ALIBABA_MODEL_STUDIO_PUBLIC_ROUTING_ENABLED:'1' },
      });
      assert.equal(plan.kind, 'alibaba_model_studio_primary');
      assert.ok(plan.kind === 'alibaba_model_studio_primary' && plan.purchaseCanary === (routerFetch ? 'with-videorouter' : 'alibaba-fal'));
      const images = referenceUrls(profile);
      const first = profile.mode === 'i2v' ? firstFrameUrl : undefined;
      const last = first && profile.endFrame ? lastFrameUrl : undefined;
      const generationPrompt = profile.prompt ?? prompt;
      const attachments = [
        ...images.map(url => ({url, slotId:'reference_image_urls'})),
        ...(first ? [{url:first, slotId:'start_image_url'}] : []),
        ...(last ? [{url:last, slotId:'end_image_url'}] : []),
      ].map(item => ({...item, kind:'image' as const, type:'image/png', name:'source.png', size:30_000}));
      const { falPayload, falInputSummary } = buildFalRequestParts({
        engineId:profileEngine, mode:profile.mode, prompt:generationPrompt, jobId, attachments, apiKey:undefined, localKey:null,
        needsFirstLastFrames:false, needsImage:Boolean(first), initialImageUrl:first, resolvedFirstFrameUrl:first, lastFrameUrl:last,
        resolvedAudioUrl:undefined, normalizedReferenceImages:images, videoUrls:[], audioUrls:[], soraRequest:null, isLumaRay2:false,
        loop:false, multiPrompt:null, shotType:null, seed:routerFetch ? null : 0, cameraFixed:null, safetyChecker:null,
        voiceIds:[], elements:null, endImageUrl:last ?? null, extraInputValues:routerFetch
          ? (profile.expand === undefined ? {} : {enable_prompt_expansion:profile.expand}) : {enable_prompt_expansion:false},
        supportsDuration:true, durationSec:profile.seconds, durationOption:profile.seconds + 's', numFrames:null,
        supportsAspectRatio:true, aspectRatio:ratio, supportsResolution:true, resolution:profile.resolution,
        audioEnabled:profile.audio ?? true, supportsFps:true, fps:30, cfgScale:null,
      });
      const submit = () =>
        submitAlibabaModelStudioGenerateTask({
          jobId,
          userId,
          engineId: profileEngine,
          engineLabel: profileEngine === 'wan-3' ? 'Wan 3' : 'Wan 3 Prime',
          mode: profile.mode,
          prompt: generationPrompt,
          durationSec: profile.seconds,
          aspectRatio: ratio,
          audioEnabled: profile.audio ?? true,
          effectiveResolution: profile.resolution,
          imageUrl: first,
          placeholderThumb: '/thumb.svg',
          pricing,
          paymentStatus: 'paid_wallet',
          pendingReceipt: receipt,
          paymentMode: 'wallet',
          walletChargeReserved: true,
          fallbackToFalEnabled: plan.fallbackEnabled,
          purchaseCanary: plan.purchaseCanary,
          falPayload, falInputSummary,
          isLumaRay2: false,
          batchId: null,
          groupId: null,
          iterationIndex: null,
          iterationCount: null,
          renderIds: null,
          heroRenderId: null,
          localKey: null,
          logMetricFn() {},
          deps: {
            queryFn: read,
            getVideoRouterClientFn: () => createVideoRouterClient('offline', routerFetch),
            getApimartClientFn: () => assert.fail('APIMart is disabled'),
            ownedMediaStorageKeyForUrlFn: ({ url, userId: owner }) => profile.ownedRef && owner === userId && attachments.some(a => a.url === url) ? 'owner/image.png' : null,
            createOwnedMediaReadUrlFn: async (input) => profile.ownedRef ? signedUrl(input.url) : input.url,
            getAlibabaModelStudioClientFn: () => ({
              createVideo: direct,
              getTask: () => assert.fail('no polling at submission'),
            }),
          },
        });
      return { submit, pricing, reserve: () => createAtomicInitialVideoJob(initial) };
    }

    await t.test('VideoRouter pre-acceptance quota refusal hands off once to Alibaba; a lost response preserves the reservation', async () => {
      const existingMode = process.env.WAN_PRIME_VIDEOROUTER_CANARY;
      const existingKey = process.env.VIDEOROUTER_API_KEY;
      process.env.WAN_PRIME_VIDEOROUTER_CANARY = 'admin';
      process.env.VIDEOROUTER_API_KEY = 'offline';
      try {
        for (const uncertain of [false, true]) {
          const id = 'pilot-videorouter-' + (uncertain ? 'unknown' : 'quota');
          const seconds = uncertain ? 2 : 15;
          const profile: Profile = { ...text, seconds, supplierMicros: seconds * 68000, quoteCents: seconds * 10 };
          let alibaba = 0;
          const paths: string[] = [];
          const run = request(id, profile, async () => {
            alibaba++;
            return { providerJobId: 'accepted-alibaba', status: 'queued', rawStatus: 'PENDING',
              videoUrl: null, message: null, usage: null, raw: {} };
          }, async (input, init) => {
            const url = new URL(String(input));
            assert.equal(url.origin, 'https://videorouter.sh');
            paths.push(url.pathname);
            const body = JSON.parse(String(init?.body));
            assert.deepEqual(body.provider, { only: ['botsmart'], allow_fallbacks: false });
            assert.equal(body.generate_audio, undefined);
            assert.equal(body.prompt_extend, true);
            if (url.pathname === '/v1/pricing/estimate') return Response.json({
              object: 'pricing.estimate', type: 'video', currency: 'USD', model: 'botsmart/wan-3.0-prime',
              assumptions: { duration_secs: seconds, resolution: '480p', aspect_ratio: '16:9' },
              request_check: acceptedVideoRouterQuoteCheck('botsmart/wan-3.0-prime', seconds, '480p'),
              estimated_cost_usd: seconds * 0.0402, max_cost_usd: seconds * 0.0402,
            });
            assert.equal(url.pathname, '/v1/videos');
            if (uncertain) throw new Error('response lost after POST');
            return Response.json({ error: { code: 'concurrency_limit', type: 'rate_limit_error' } }, { status: 429 });
          });
          assert.equal((await run.reserve()).kind, 'created');
          await Promise.all([run.submit(), run.submit()]);
          assert.deepEqual(paths, ['/v1/pricing/estimate', '/v1/videos']);
          assert.equal(alibaba, uncertain ? 0 : 1);
          const ledger = await attempts(id);
          assert.deepEqual(ledger.map(a => [a.provider, a.status]), uncertain ? [['videorouter', 'polling_stalled']] :
            [['videorouter', 'failed'], ['alibaba_model_studio', 'accepted']]);
          if (!uncertain) assert.equal(ledger[0].fallback_to_attempt_id, ledger[1].id);
          assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: profile.quoteCents }]);
          assert.equal((await job(id)).final_price_cents, profile.quoteCents);
        }
      } finally {
        if (existingMode === undefined) delete process.env.WAN_PRIME_VIDEOROUTER_CANARY;
        else process.env.WAN_PRIME_VIDEOROUTER_CANARY = existingMode;
        if (existingKey === undefined) delete process.env.VIDEOROUTER_API_KEY;
        else process.env.VIDEOROUTER_API_KEY = existingKey;
      }
    });

    await t.test('public paid Wan entry preserves long prompts, seven references, frame roles and a single wallet charge', async t => {
      const flags = ['WAN_PRIME_VIDEOROUTER_CANARY', 'WAN_STANDARD_VIDEOROUTER_CANARY', 'VIDEOROUTER_API_KEY'];
      const values = flags.map(flag => process.env[flag]);
      flags.forEach(flag => { process.env[flag] = flag === 'VIDEOROUTER_API_KEY' ? 'offline' : 'public'; });
      t.after(() => flags.forEach((flag,index) => {
        const value = values[index];
        if (value === undefined) delete process.env[flag]; else process.env[flag] = value;
      }));
      await pg.pool.query(`CREATE TABLE IF NOT EXISTS user_assets(asset_id text,user_id text,url text,width integer,height integer)`);
      await pg.pool.query('INSERT INTO user_assets(asset_id,user_id,url,width,height) VALUES($1,$2,$3,1920,1080)', ['start-frame',userId,firstFrameUrl]);
      const cases: Profile[] = [
        {mode:'t2v',seconds:30,resolution:'720p',supplierMicros:4200000,quoteCents:500},
        { ...reference, ownedRef:true },
        {mode:'ref2v',seconds:15,resolution:'1080p',engine:'wan-3',supplierMicros:3_000_000,quoteCents:405,ownedRef:true,
          prompt:'Image 1 anchors the rider and bicycle. Track alongside as she pedals through the wet market, maintaining the red panniers and storefront reflections.'},
        {mode:'ref2v',seconds:27,resolution:'480p',engine:'wan-3',ratio:'9:16',supplierMicros:1_350_000,quoteCents:190,ownedRef:true,
          refCount:7,expand:false,prompt:'Follow the courier in Image 1 through the six streets in Images 2 through 7, in that order. Hold on the station clock in Image 7.'},
        {mode:'i2v',seconds:7,resolution:'720p',engine:'wan-3-prime',supplierMicros:980_000,quoteCents:130,ownedRef:true,endFrame:true,
          prompt:'Hold the opening composition. Push in as the watchmaker lowers the crystal, then match the final frame.'},
        {mode:'ref2v',seconds:30,resolution:'480p',supplierMicros:1500000,quoteCents:190,engine:'wan-3',ratio:'9:16',ownedRef:true},
      ];
      for (const [i,profile] of cases.entries()) {
        const id = 'extended-wan-' + i;
        const standard = profile.engine === 'wan-3';
        const paths: string[] = [];
        const run = request(id, { ...profile, publicUser:true }, async () => assert.fail('Alibaba should be the backup'), async (input, init) => {
          const path = new URL(String(input)).pathname;
          paths.push(path);
          const body = JSON.parse(String(init?.body));
          assert.equal(body.model, 'alibaba/' + (standard ? 'wan-3.0' : 'wan-3.0-prime') + '/botsmart');
          const references = referenceUrls(profile);
          assert.deepEqual(body.input_references, references.length ? references.map(url => ({type:'image_url',image_url:{url:signedUrl(url)}})) : undefined);
          assert.equal(body.prompt, profile.prompt ?? prompt);
          assert.equal(body.generate_audio, undefined);
          assert.equal(body.prompt_extend, profile.expand ?? true);
          assert.equal(body.start_image_url, profile.mode === 'i2v' ? signedUrl(firstFrameUrl) : undefined);
          assert.equal(body.end_image_url, profile.endFrame ? signedUrl(lastFrameUrl) : undefined);
          assert.equal(body.aspect_ratio, profile.mode === 'i2v' ? undefined : profile.ratio ?? '16:9');
          if (path === '/v1/pricing/estimate') return Response.json({ object:'pricing.estimate', type:'video', currency:'USD',
            model:body.model, estimated_cost_usd:0.30, max_cost_usd:0.30,
            request_check:acceptedVideoRouterQuoteCheck(standard ? 'botsmart/wan-3.0' : 'botsmart/wan-3.0-prime',profile.seconds,profile.resolution),
            assumptions:{duration_secs:profile.seconds, resolution:profile.resolution,aspect_ratio:body.aspect_ratio,reference_images:references.length} });
          return Response.json({id:'botsmart:paid-' + i});
        });
        assert.equal((await run.reserve()).kind,'created');
        await Promise.all([run.submit(),run.submit()]);
        assert.deepEqual(paths,['/v1/pricing/estimate','/v1/videos']);
        assert.deepEqual((await attempts(id)).map(a=>[a.provider,a.status]),[['videorouter','accepted']]);
        assert.deepEqual(await receipts(id),[{type:'charge',amount_cents:profile.quoteCents}]);
        assert.equal((await job(id)).provider_job_id,'botsmart:paid-' + i);
      }

      const mutedId = 'extended-wan-muted';
      const muted: Profile = { ...reference, ownedRef:true, audio:false, expand:false, publicUser:true };
      let estimates = 0;
      let directPosts = 0;
      const muteRun = request(mutedId, muted, async direct => {
        directPosts++;
        assert.equal(direct.parameters.audio, false);
        assert.equal(direct.parameters.prompt_extend, false);
        assert.deepEqual(direct.input.media, [{type:'reference_image',url:signedUrl(refUrl)}]);
        return { providerJobId:'alibaba-muted', status:'queued', rawStatus:'PENDING', videoUrl:null, usage:null, message:null, raw:{} };
      }, async (input, init) => {
        assert.equal(new URL(String(input)).pathname, '/v1/pricing/estimate');
        estimates++;
        assert.equal(JSON.parse(String(init?.body)).generate_audio, false);
        return Response.json({
          object:'pricing.estimate',type:'video',currency:'USD',model:'botsmart/wan-3.0-prime',estimated_cost_usd:0.32,max_cost_usd:0.32,
          assumptions:{duration_secs:4,resolution:'720p',aspect_ratio:'16:9',reference_images:1},
          request_check:{...acceptedVideoRouterQuoteCheck('botsmart/wan-3.0-prime',4,'720p'),
            ignored_fields:[{field:'generate_audio',reason:'no host on this route has a verified sound switch'}]},
        });
      });
      await muteRun.reserve();
      await Promise.all([muteRun.submit(), muteRun.submit()]);
      assert.deepEqual([estimates, directPosts], [1, 1]);
      assert.deepEqual((await attempts(mutedId)).map(a => [a.provider, a.status]),
        [['videorouter','failed'], ['alibaba_model_studio','accepted']]);
      assert.deepEqual(await receipts(mutedId), [{type:'charge',amount_cents:muted.quoteCents}]);

      const previousCap = process.env.WAN_STANDARD_PURCHASE_CEILING_USD;
      const clock = t.mock.method(Date, 'now', () => Date.parse('2026-11-28T12:00Z'));
      process.env.WAN_STANDARD_PURCHASE_CEILING_USD = '0.09';
      try {
        for (const [id, livePrice] of [['promo-eligible',0.089505], ['promo-expired',0.09061]] as const) {
          const profile: Profile = {mode:'ref2v', engine:'wan-3', seconds:4, resolution:'480p', ratio:'9:16',
            quoteCents:30, supplierMicros:200_000, ownedRef:true, publicUser:true};
          const paths: string[] = [];
          const run = request(id, profile, async () => assert.fail('Alibaba exceeds the configured per-clip ceiling'), async input => {
            const path = new URL(String(input)).pathname;
            paths.push(path);
            if (path === '/v1/pricing/estimate') return Response.json({
              object:'pricing.estimate',type:'video',currency:'USD',model:'botsmart/wan-3.0',
              estimated_cost_usd:livePrice,max_cost_usd:livePrice,
              assumptions:{duration_secs:4,resolution:'480p',aspect_ratio:'9:16',reference_images:1},
              request_check:acceptedVideoRouterQuoteCheck('botsmart/wan-3.0',4,'480p'),
            });
            return Response.json({id:'botsmart:promo'});
          });
          await run.reserve();
          await Promise.all([run.submit(),run.submit()]);
          const accepted = livePrice <= 0.09;
          assert.deepEqual(paths,accepted ? ['/v1/pricing/estimate','/v1/videos'] : ['/v1/pricing/estimate']);
          const ledger = await receipts(id);
          assert.deepEqual(ledger.filter(r => r.type === 'charge').map(r => r.amount_cents), [profile.quoteCents]);
          assert.equal(ledger.filter(r => r.type === 'refund').length, accepted ? 0 : 1);
        }
      } finally {
        clock.mock.restore();
        if (previousCap === undefined) delete process.env.WAN_STANDARD_PURCHASE_CEILING_USD;
        else process.env.WAN_STANDARD_PURCHASE_CEILING_USD = previousCap;
      }

      for (const [id, profile] of [
        ['mismatched-frame', {...text, mode:'i2v',ratio:'9:16',ownedRef:true}],
        ['external-ref', {...reference,ownedRef:false}],
      ] as const) {
        const native = request(id, {...profile, publicUser:true}, async () => ({
          providerJobId:'alibaba-' + id, status:'queued', rawStatus:'PENDING', videoUrl:null, usage:null, message:null, raw:{},
        }), async () => assert.fail('A mismatched or unowned image must remain with the original supplier'));
        await native.reserve();
        await native.submit();
        assert.deepEqual((await attempts(id)).map(a => a.provider), ['alibaba_model_studio']);
        assert.deepEqual(await receipts(id), [{type:'charge',amount_cents:profile.quoteCents}]);
      }
    });

    await t.test('a host-prefixed VideoRouter acknowledgement keeps the original job and one wallet charge', async (t) => {
      const previousMode = process.env.WAN_PRIME_VIDEOROUTER_CANARY;
      const previousKey = process.env.VIDEOROUTER_API_KEY;
      process.env.WAN_PRIME_VIDEOROUTER_CANARY = 'public';
      process.env.VIDEOROUTER_API_KEY = 'offline';
      t.after(() => {
        if (previousMode === undefined) delete process.env.WAN_PRIME_VIDEOROUTER_CANARY;
        else process.env.WAN_PRIME_VIDEOROUTER_CANARY = previousMode;
        if (previousKey === undefined) delete process.env.VIDEOROUTER_API_KEY;
        else process.env.VIDEOROUTER_API_KEY = previousKey;
      });
      const id = 'pilot-videorouter-accepted';
      const supplierId = 'botsmart-wanprime:00000000-1111-2222-3333-444444444444';
      const paths: string[] = [];
      const transport: typeof fetch = async (input) => {
        const path = new URL(String(input)).pathname;
        paths.push(path);
        if (path === '/v1/pricing/estimate') return Response.json({
          object: 'pricing.estimate', type: 'video', currency: 'USD', model: 'botsmart/wan-3.0-prime',
          estimated_cost_usd: 0.080392, max_cost_usd: 0.080392,
          assumptions: { duration_secs: 2, resolution: '480p', aspect_ratio: '16:9' },
          request_check: acceptedVideoRouterQuoteCheck('botsmart/wan-3.0-prime', 2, '480p'),
        });
        if (path === '/v1/videos') return Response.json({ id: supplierId, status: 'queued' });
        assert.equal(path, '/v1/videos/' + encodeURIComponent(supplierId));
        return Response.json({ id: supplierId, status: 'completed', data: [{ url: 'https://example.test/clip.mp4' }], cost_usd: 0.080393 });
      };
      const run = request(id, { ...text, seconds: 2, quoteCents: 19, supplierMicros: 136000 },
        async () => assert.fail('a second supplier must never be called after acceptance'), transport);
      await run.reserve();
      await Promise.all([run.submit(), run.submit()]);
      const saved = await job(id);
      assert.equal(saved.provider, 'videorouter');
      assert.equal(saved.provider_job_id, supplierId);
      const client = createVideoRouterClient('offline', transport);
      const completed = await client.getTask(saved.provider_job_id);
      assert.equal(completed.status, 'completed');
      assert.equal(completed.providerCostUsd, 0.080393);
      assert.equal(completed.videoUrl, 'https://example.test/clip.mp4');
      await assert.rejects(client.getTask('https://other.example/video'), /Invalid VideoRouter job ID/);
      assert.deepEqual(paths, ['/v1/pricing/estimate', '/v1/videos', '/v1/videos/' + encodeURIComponent(supplierId)]);
      assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: 19 }]);

      // The output was delivered before the upstream billing amount arrived.
      await read("UPDATE app_jobs SET status='completed',cost_breakdown_usd=$2::jsonb WHERE job_id=$1",
        [id, JSON.stringify({ provider_cost_status: 'provider_cost_pending', duration_sec: 2 })]);
      await read("UPDATE provider_attempts SET status='completed',finished_at=now() WHERE provider_job_id=$1", [supplierId]);
      const reconcilers = await Promise.all([reconcileVideoRouterCosts(read, client), reconcileVideoRouterCosts(read, client)]);
      assert.equal(reconcilers.reduce((sum, batch) => sum + batch.checked, 0), 1);
      assert.ok(reconcilers.every(batch => batch.errors === 0));
      const costs = await read<{ delivered: string; ledger: string; effective: string; seconds: string }>(
        `SELECT j.status AS delivered, a.provider_cost_usd::text AS ledger,
           j.cost_breakdown_usd->>'provider_cost_usd_effective' AS effective,
           j.cost_breakdown_usd->>'duration_sec' AS seconds
         FROM provider_attempts a JOIN app_jobs j ON a.job_id=j.id WHERE j.job_id=$1`, [id]);
      assert.deepEqual(costs, [{ delivered: 'completed', ledger: '0.080393', effective: '0.080393', seconds: '2' }]);
      assert.deepEqual(await reconcileVideoRouterCosts(read, client), { checked: 0, errors: 0 });
      assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: 19 }]);
    });

    const profiles: Profile[] = [text, reference, { ...reference, audio: false }];
    for (const profile of profiles) {
      await t.test(
        `${profile.mode} ${profile.seconds}s ${profile.resolution} ${profile.audio === false ? 'muted' : 'with audio'} · concurrent submit, explicit refusal and one Fal handoff`,
        async () => {
          const id = 'pilot-' + profile.mode + (profile.audio === false ? '-muted' : '');
          const before = falPosts.length;
          const directPosts: AlibabaVideoPayload[] = [];
          const run = request(id, profile, async (payload) => {
            directPosts.push(payload);
            throw new AlibabaModelStudioError(
              'Pre-acceptance refusal',
              profile.mode === 't2v'
                ? { status: 429, code: 'Throttling.RateQuota' }
                : { status: 403, code: 'InsufficientBalance' },
            );
          });
          const reservation = await Promise.all([run.reserve(), run.reserve()]);
          assert.deepEqual(reservation.map((r) => r.kind).sort(), ['created', 'existing_job']);
          const pair = await Promise.all([run.submit(), run.submit()]);
          const accepted = pair.find((result) => result.ok && result.kind === 'fal_result');
          assert.ok(
            accepted?.ok &&
              accepted.kind === 'fal_result' &&
              accepted.generationResult.providerJobId === 'fal-' + id,
            JSON.stringify(pair),
          );
          assert.ok(pair.some((result) => result.ok && result.kind === 'accepted' && result.body.deferred));
          assert.equal(directPosts.length, 1);
          assert.equal(directPosts[0].parameters.duration, profile.seconds);
          assert.equal(directPosts[0].parameters.audio, profile.audio ?? true);
          assert.deepEqual(
            directPosts[0].input.media ?? [],
            profile.mode === 'ref2v' ? [{ type: 'reference_image', url: refUrl }] : [],
          );
          assert.equal(falPosts.length - before, 1);
          const [post] = falPosts.slice(before);
          assert.equal(
            post.path,
            '/alibaba/wan-3.0-prime/' + (profile.mode === 'ref2v' ? 'reference-to-video' : 'text-to-video'),
          );
          assert.equal(Number(post.body.duration), profile.seconds);
          assert.equal(String(post.body.resolution).toLowerCase(), profile.resolution);
          assert.equal(post.body.audio, directPosts[0].parameters.audio);
          assert.equal(post.body.enable_prompt_expansion, false);
          assert.equal(post.body.enable_prompt_expansion, directPosts[0].parameters.prompt_extend);
          assert.equal(post.body.seed, 0);
          assert.equal(post.body.seed, directPosts[0].parameters.seed);
          if (profile.mode === 'ref2v')
            assert.deepEqual(post.body.image_urls ?? post.body.reference_image_urls, [refUrl]);
          const ledger = await attempts(id);
          assert.deepEqual(
            ledger.map((a) => [a.provider, a.status]),
            [
              ['alibaba_model_studio', 'failed'],
              ['fal', 'accepted'],
            ],
          );
          assert.equal(ledger[0].fallback_to_attempt_id, ledger[1].id);
          const decision = ledger[0].request_snapshot.purchaseRouting;
          assert.equal(decision.mode, 'canary');
          assert.deepEqual(decision.order, ['alibaba_model_studio', 'fal']);
          assert.equal(
            decision.candidates.find((candidate) => candidate.provider === 'fal')?.costMicros,
            profile.supplierMicros,
          );
          assert.equal(decision.ceilingMicros, profile.supplierMicros);
          const stored = await job(id);
          assert.equal(stored.provider, 'fal');
          assert.equal(stored.provider_job_id, 'fal-' + id);
          assert.equal(stored.final_price_cents, profile.quoteCents);
          assert.deepEqual(stored.pricing_snapshot, run.pricing);
          assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: profile.quoteCents }]);
        },
      );
    }

    await t.test('lost Alibaba acknowledgement retains the reservation across a repeated request', async () => {
      const before = falPosts.length;
      const id = 'pilot-uncertain';
      let directPosts = 0;
      const run = request(id, reference, async () => {
        directPosts++;
        throw Error('network timeout after write');
      });
      assert.equal((await run.reserve()).kind, 'created');
      for (let i = 0; i < 2; i++) {
        const result = await run.submit();
        assert.ok(result.ok && result.kind === 'accepted' && result.body.deferred);
        assert.equal((await run.reserve()).kind, 'existing_job');
      }
      assert.equal(directPosts, 1);
      assert.equal(falPosts.length, before);
      assert.deepEqual(
        (await attempts(id)).map((a) => [a.provider, a.status]),
        [['alibaba_model_studio', 'polling_stalled']],
      );
      assert.equal((await job(id)).status, 'provider_polling_stalled');
      assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: reference.quoteCents }]);
    });

    await t.test(
      'a ceiling below both rates rejects the routes and restores the quoted wallet amount exactly once',
      async () => {
        process.env.WAN_PRIME_PURCHASE_CEILING_USD = '0.55';
        const before = falPosts.length;
        const balance = (await getWalletBalanceCents(userId)).balanceCents;
        const id = 'pilot-ceiling';
        const run = request(id, reference, async () => assert.fail('over-ceiling request reached Alibaba'));
        assert.equal((await run.reserve()).kind, 'created');
        const result = await run.submit();
        assert.ok(!result.ok && result.body.error === 'NO_ELIGIBLE_VIDEO_PROVIDER');
        assert.equal((await run.reserve()).kind, 'existing_job');
        await run.submit();
        assert.equal(falPosts.length, before);
        assert.deepEqual(await attempts(id), []);
        assert.deepEqual(await receipts(id), [
          { type: 'charge', amount_cents: 85 },
          { type: 'refund', amount_cents: 85 },
        ]);
        assert.equal((await getWalletBalanceCents(userId)).balanceCents, balance);
      },
    );

    const { GET: runCron } = await import('../frontend/app/api/cron/alibaba-model-studio-poll/route');
    const cron = () =>
      runCron(
        new Request('http://localhost/api/cron/alibaba-model-studio-poll', {
          headers: { 'x-alibaba-model-studio-poll-token': 'offline-cron' },
        }),
      );
    for (const reason of ['ceiling', 'terminal'] as const) {
      await t.test(
        `authenticated cron refunds ${reason} after a receipt outage, without another supplier submission`,
        async () => {
          process.env.WAN_PRIME_EXISTING_PROVIDERS_ADMIN_CANARY = '1';
          process.env.WAN_PRIME_PURCHASE_CEILING_USD = reason === 'ceiling' ? '0.55' : '1.00';
          const id = 'pilot-outage-' + reason;
          const before = falPosts.length;
          const initialBalance = (await getWalletBalanceCents(userId)).balanceCents;
          let directPosts = 0;
          const run = request(id, reference, async () => {
            directPosts++;
            throw new AlibabaModelStudioError('Invalid input', { status: 422, code: 'InvalidParameter' });
          });
          assert.equal((await run.reserve()).kind, 'created');
          await pg.pool
            .query(`CREATE OR REPLACE FUNCTION reject_pilot_refund() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN IF NEW.type='refund' THEN RAISE EXCEPTION 'injected refund outage'; END IF; RETURN NEW; END $$;
          CREATE TRIGGER refund_outage BEFORE INSERT ON app_receipts FOR EACH ROW EXECUTE FUNCTION reject_pilot_refund();`);
          try {
            await run.submit().catch(() => undefined);
            assert.equal((await job(id)).payment_status, 'paid_wallet');
            assert.notEqual((await job(id)).status, 'failed');
            assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: 85 }]);
          } finally {
            await pg.pool.query('DROP TRIGGER refund_outage ON app_receipts');
          }
          // Cron can drain an already decided stop after flags, prices or credentials change.
          process.env.WAN_PRIME_PURCHASE_CEILING_USD = '1.00';
          process.env.WAN_PRIME_EXISTING_PROVIDERS_ADMIN_CANARY = '0';
          process.env.VERCEL_ENV = 'production';
          try {
            const response = await cron();
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), { ok: true, enabled: false, checked: 0, updates: 0 });
            assert.deepEqual(await receipts(id), [{ type: 'charge', amount_cents: 85 }]);
          } finally {
            process.env.VERCEL_ENV = 'preview';
          }
          await Promise.all([cron(), cron()].map(async (response) => assert.equal((await response).status, 200)));
          assert.deepEqual(await receipts(id), [
            { type: 'charge', amount_cents: 85 },
            { type: 'refund', amount_cents: 85 },
          ]);
          assert.equal((await job(id)).status, 'failed');
          assert.equal((await job(id)).payment_status, 'refunded_wallet');
          assert.equal((await run.reserve()).kind, 'existing_job');
          await run.submit();
          assert.equal((await getWalletBalanceCents(userId)).balanceCents, initialBalance);
          assert.equal((await attempts(id)).length, reason === 'ceiling' ? 0 : 1);
          assert.equal(directPosts, reason === 'ceiling' ? 0 : 1);
          assert.equal(falPosts.length, before);
          for (const otherId of ['pilot-t2v', 'pilot-ref2v', 'pilot-uncertain']) {
            assert.equal((await job(otherId)).payment_status, 'paid_wallet');
            assert.equal((await receipts(otherId)).length, 1);
          }
        },
      );
    }
    await t.test('missing recovery evidence leaves the existing poll response available', async () => {
      await pg.pool.query('ALTER TABLE provider_attempts RENAME TO held_pilot_attempts');
      try {
        const response = await cron();
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { ok: true, enabled: false, checked: 0, updates: 0 });
      } finally {
        await pg.pool.query('ALTER TABLE held_pilot_attempts RENAME TO provider_attempts');
      }
    });
    await t.test('accepted Prime reference recovery through the production poll', async t => {
      const profile = { ...reference, ownedRef: true, publicUser: true, refCount: 2, expand: false };
      const falCount = falPosts.length;
      await qualifyWanReferenceRecovery(t, {
        db: pg, owner: userId, prompt, images: referenceUrls(profile), price: profile.quoteCents,
        request: (id, routerFetch) => request(id, profile,
          async () => assert.fail('unexpected synchronous handoff during primary submission'), routerFetch),
      });
      assert.equal(falPosts.length, falCount);
    });
  },
);
