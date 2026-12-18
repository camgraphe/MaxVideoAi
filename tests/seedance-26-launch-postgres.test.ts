import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { makeShotBook } from '../frontend/server/seedance-26/review';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { resolveMediaAwarePreflight } from '../frontend/app/api/preflight/_lib/media-aware-preflight';
import { computeConfiguredPreflight } from '../frontend/src/server/engines';
import { quotePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { prepareMarketingSnapshot } from '../frontend/server/marketing-media/snapshot';
import type { PreflightRequest } from '../frontend/types/engines';
import { getDb } from '../frontend/src/lib/db';
import { getBaseEngineIncludingHidden } from '../frontend/src/lib/engines';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { CustomerTariffUnavailableError } from '../frontend/server/pricing/resolve-customer-tariff';
import { listCamgraphFilms, launchPreset } from '../scripts/seedance-26-receipts';
import films from '../docs/model-launch/seedance-2-6/creative.json';

test('local Camgraph films use the active tariff reader and recover only saved matching takes from the owner', async () => {
  const database = await startDisposablePostgres('seedance26');
  const previous = { DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: process.env.NODE_ENV, PRICING_SANDBOX: process.env.PRICING_SANDBOX };
  Object.assign(process.env, { DATABASE_URL: database.databaseUrl, NODE_ENV: 'production', PRICING_SANDBOX: '0' });
  const appPool = getDb();
  try {
    await createPaidGenerationTestSchema(database.pool);
    for (const migration of ['27_pricing_admin_cockpit.sql', '54_customer_tariff_cells.sql', '55_customer_tariff_versions.sql']) {
      await database.pool.query(readFileSync('neon/migrations/' + migration, 'utf8'));
    }
    const cents: Record<string,number> = { relais:2489, smash:1742, encore:607,
      taxi:523, 'smash-flash':458, passport:163 };
    const quote = (film: typeof films[number]) => computeCanonicalBillingSnapshot({
      engine:getBaseEngineIncludingHidden(film.engineId)!, mode:'t2v', durationSec:film.durationSec, resolution:film.resolution,
      aspectRatio:film.aspectRatio, addons:{audio:film.generateAudio},
    });
    await assert.rejects(quote(films[0]),CustomerTariffUnavailableError);
    await database.pool.query('UPDATE app_customer_tariff_state SET active=TRUE WHERE singleton=TRUE');
    await database.pool.query('CREATE TABLE job_outputs(job_id text, user_id text, kind text, status text, url text, storage_url text, created_at timestamptz NOT NULL DEFAULT now())');
    for (const film of films) {
      const result = await quote(film);
      assert.equal(result.totalCents,cents[film.id],film.id);
      assert.equal(result.meta?.pricingMode,'manual_tariff');
      const preset = launchPreset(film.engineId,'camgraph-26-' + film.id,()=>true)!;
      const req: PreflightRequest = { engine:film.engineId, mode:'t2v', ...preset.snapshot.core,
        resolution:film.resolution as PreflightRequest['resolution'], aspectRatio:film.aspectRatio as PreflightRequest['aspectRatio'] };
      const preflight = (params: PreflightRequest) => computeConfiguredPreflight(params, {
        bootstrap:false, resolvedEngine:getBaseEngineIncludingHidden(film.engineId),
      });
      const estimate = await preflight(req);
      assert.equal(estimate.ok,true,JSON.stringify(estimate.error));
      assert.equal(estimate.total,cents[film.id]);
      for (const invalid of [{resolution:'480p'}, {durationSec:5.5}, {durationOption:'auto'}, {aspectRatio:'1:1'},
        ...(film.engineId.endsWith('flash') ? [{resolution:'4k'}] : [])]) {
        assert.equal((await preflight({...req,...invalid} as PreflightRequest)).ok,false);
      }
      if (getRuntimeModelById(film.engineId)?.publication.pricing.published) {
        const publicQuote = await quotePublicModelScenario({modelId:film.engineId, mode:'t2v', ...preset.snapshot.core});
        assert.equal(publicQuote.status,'exact',film.id);
        if (publicQuote.status === 'exact') assert.equal(publicQuote.amountCents,cents[film.id]);
      }
      const plan = prepareMarketingSnapshot({ job: { job_id:'take', user_id:'owner', status:'completed', surface:'video',
        engine_id:film.engineId, duration_sec:film.durationSec, provider:'byteplus_modelark', prompt:film.prompt,
        video_url:'https://media.maxvideoai.com/private/film.mp4',settings_snapshot:{...preset.snapshot,byteplusTransport:'modelark'} } });
      assert.deepEqual(plan.recreationSnapshot.core,preset.snapshot.core);
      assert.equal(plan.recreationSnapshot.prompt,film.prompt);
      assert.equal(plan.publication.user_id, null);
      assert.doesNotMatch(JSON.stringify(plan.publication),/byteplusTransport|"owner"/);
      for (const owner of ['owner','another']) {
        const job = owner + '-' + film.id;
        await database.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url)
          VALUES ($1,$2,$3,'byteplus_modelark','video','completed',$4,$5,'https://video.invalid/clip')`,
          [job,owner,film.engineId,film.prompt,preset.snapshot]);
        await database.pool.query("INSERT INTO job_outputs VALUES ($1,$2,'video','ready','https://video.invalid/clip',null)",[job,owner]);
      }
    }
    for (const film of await listCamgraphFilms('owner')) assert.deepEqual(film.takes,['owner-' + film.id]);
    // Do not mistake total_tokens or a cost estimate reconstructed from dimensions for the billed counter.
    await database.pool.query(`UPDATE app_jobs SET cost_breakdown_usd = jsonb_build_object(
        'model','dreamina-seedance-2-6-261215','mode','t2v','byteplus_billing_input_type','no_video_input',
        'total_tokens',999999,'completion_tokens',259200)
      WHERE job_id='owner-encore'`);
    await database.pool.query(`UPDATE app_jobs SET cost_breakdown_usd = '{"total_tokens":216000,"provider_tokens":216000}'
      WHERE job_id='owner-passport'`);
    const first = await listCamgraphFilms('owner');
    const standard = first.find(film => film.id === 'encore')!.usageByJob.get('owner-encore')!;
    assert.deepEqual(standard, { expected:259200, reported:259200, delta:0, state:'matched' });
    const fast = first.find(film => film.id === 'passport')!.usageByJob.get('owner-passport')!;
    assert.deepEqual(fast, { expected:216000, reported:null, delta:null, state:'missing' });
    await database.pool.query(`UPDATE app_jobs SET cost_breakdown_usd=cost_breakdown_usd || '{"completion_tokens":259210}'
      WHERE job_id='owner-encore'`);
    const delta = (await listCamgraphFilms('owner')).find(film => film.id === 'encore')!.usageByJob.get('owner-encore')!;
    assert.deepEqual(delta, { expected:259200, reported:259210, delta:10, state:'different' });
    await database.pool.query(`UPDATE app_jobs SET cost_breakdown_usd=cost_breakdown_usd || '{"model":"dreamina-seedance-2-6-flash-261215","completion_tokens":259200}'
      WHERE job_id='owner-encore'`);
    const mismatch = (await listCamgraphFilms('owner')).find(film => film.id === 'encore')!.usageByJob.get('owner-encore')!;
    assert.equal(mismatch.state, 'incompatible');
    assert.equal(mismatch.delta, null);
    await database.pool.query("UPDATE app_jobs SET hidden=TRUE WHERE job_id='owner-relais'");
    await database.pool.query("UPDATE app_jobs SET settings_snapshot=jsonb_set(settings_snapshot,'{core,audio}','false') WHERE job_id='owner-encore'");
    await database.pool.query("UPDATE job_outputs SET status='failed' WHERE job_id='owner-taxi'");
    const remaining = await listCamgraphFilms('owner');
    assert.deepEqual(remaining.filter(film => !film.takes.length).map(film=>film.id).sort(),['encore','relais','taxi']);
    assert.equal((await listCamgraphFilms('unknown')).flatMap(film=>film.takes).length,0);
    // A long sequence of retries must not evict other scenes or the first saved original.
    await database.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url)
      SELECT 'retry-' || i, user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url
      FROM app_jobs CROSS JOIN generate_series(1,65) AS n(i) WHERE job_id='owner-smash'`);
    await database.pool.query(`INSERT INTO job_outputs SELECT 'retry-' || i,'owner','video','ready','https://video.invalid/clip',
      null,now() + (66 - i) * interval '1 minute' FROM generate_series(1,65) AS n(i)`);
    const allTakes = await listCamgraphFilms('owner');
    const boxing = allTakes.find(f => f.id === 'smash')!;
    assert.equal(boxing.takeCount, 66);
    assert.deepEqual(boxing.takes, ['owner-smash','retry-1','retry-2','retry-3','retry-4','retry-5']);
    assert.deepEqual(allTakes.find(f => f.id === 'passport')!.takes, ['owner-passport']);


    // Exercise the HTTP preflight adapter, owned-media validation and active
    // PostgreSQL tariff reader together, without submitting a provider task.
    const allFilms = await listCamgraphFilms('owner', undefined, true);
    const animationEngine = getBaseEngineIncludingHidden('seedance-2-6')!;
    const start = { slotId:'image_url', kind:'image' as const, assetId:'opening-frame', url:'https://media.maxvideoai.com/private/first.png' };
    const last = { ...start, slotId:'end_image_url', assetId:'closing-frame', url:'https://media.maxvideoai.com/private/last.png' };
    const animate = (inputs: typeof start[], width = 720, owned = true, otherAsset = false) => resolveMediaAwarePreflight({
      request: { engine:animationEngine.id, mode:'i2v', durationSec:12, resolution:'720p', aspectRatio:'16:9', audio:true, fps:24, inputs },
      userId:'owner',
    }, {
      getConfiguredEngineFn: async () => animationEngine,
      mediaConstraintDeps: { queryFn:async <T>() => (owned ? inputs.map(a => ({
        asset_id:otherAsset ? 'different-frame' : a.assetId, url:a.url, origin_url:null, original_name:a.url.split('/').pop(),
        mime_type:'image/png', size_bytes:1048576, duration_sec:null,
        width:a === start ? width : 1280, height:a === start ? 1280 : 720,
      })) : []) as T[] },
    });
    for (const frames of [[start], [start, last], [last, start]]) {
      const result = await animate(frames);
      assert.equal(result.ok, true, JSON.stringify(result.error));
      assert.equal(result.total, 607);
    }
    assert.equal((await animate([start], 1280)).ok, false);
    assert.equal((await animate([start], 720, false)).ok, false);
    assert.equal((await animate([start], 720, true, true)).ok, false);
    assert.equal((await animate([last])).ok, false);
    assert.equal((await animate([])).ok, false);

    const guided = launchPreset('seedance-2-6', 'camgraph-26-encore-refs', () => true)!.snapshot;
    // A casting still and an optional location guide leave the chosen vertical
    // output intact. They cost the same as the text take, with no input clip.
    for (const count of [1, 2]) {
      const inputs = [start, last].slice(0, count).map(a => ({ ...a, slotId:'image_urls' }));
      const quote = await resolveMediaAwarePreflight({
        request: { engine:guided.engineId, mode:'ref2v', ...guided.core, fps:24, inputs },
        userId:'owner',
      }, {
        getConfiguredEngineFn: async () => animationEngine,
        mediaConstraintDeps: { queryFn:async <T>() => inputs.map(a => ({
          asset_id:a.assetId, url:a.url, origin_url:null, original_name:a.url.split('/').pop(),
          mime_type:'image/png', size_bytes:1048576, duration_sec:null, width:1280, height:720,
        })) as T[] },
      });
      assert.equal(quote.ok, true, JSON.stringify(quote.error));
      assert.equal(quote.total, 607);
    }
    const refs = [start.url, last.url];
    for (const [label, attached] of Object.entries({
      cast: { referenceImages:refs.slice(0,1) }, both: { referenceImages:refs },
      empty: {}, extra: { referenceImages:[...refs,'third.png'] }, duplicate: { referenceImages:[start.url,start.url] },
      pinned: { referenceImages:refs, firstFrameUrl:start.url }, end: { referenceImages:refs, lastFrameUrl:last.url },
      audio: { referenceImages:refs, audioUrls:['sound.wav'] }, clip: { referenceImages:refs, videoUrls:['source.mp4'] },
    })) {
      const id = 'free-' + label;
      await database.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url,cost_breakdown_usd)
        VALUES ($1,'owner',$2,'byteplus_modelark','video','completed',$3,$4,'https://video.invalid/clip',$5)`,
        [id, guided.engineId, guided.prompt, { ...guided, refs:attached },
          {model:'dreamina-seedance-2-6-261215', mode:'ref2v', byteplus_billing_input_type:'no_video_input', completion_tokens:259200}]);
      await database.pool.query("INSERT INTO job_outputs VALUES ($1,'owner','video','ready','https://video.invalid/clip',null)",[id]);
    }
    const combined = (await listCamgraphFilms('owner')).find(f => f.id === 'encore')!;
    assert.deepEqual(combined.referenceTakes.sort(), ['free-both','free-cast']);
    // The original still has mismatched audio. It can only join these
    // reference shots again after its settings match the reviewed brief.
    assert.deepEqual([...combined.takes].sort(), ['free-both','free-cast']);
    await database.pool.query("UPDATE app_jobs SET settings_snapshot=jsonb_set(settings_snapshot,'{core,audio}','true') WHERE job_id='owner-encore'");
    const restored = (await listCamgraphFilms('owner')).find(f => f.id === 'encore')!;
    assert.deepEqual([...restored.takes].sort(), ['free-both','free-cast','owner-encore']);
    assert.equal(restored.usageByJob.get('owner-encore')?.state, 'incompatible');
    for (const id of combined.referenceTakes) assert.equal(combined.usageByJob.get(id)?.state, 'matched');
    const variants = allFilms.filter(f => ['ref2v', 'v2v', 'extend'].includes(f.mode));
    assert.equal(variants.length, 6);
    for (const film of variants) {
      const preset = launchPreset(film.engineId, 'camgraph-26-' + film.id, () => true)!;
      const engine = getBaseEngineIncludingHidden(film.engineId)!;
      const parent = allFilms.find(candidate => candidate.id === film.requires.at(-1))!;
      const images = film.requires.slice(0, -1).map(id => ({
        slotId:'image_urls', kind:'image' as const, assetId:id, url:'https://media.maxvideoai.com/private/' + id + '.png',
      }));
      const video = { slotId: film.mode === 'v2v' ? 'video_url' : film.mode === 'extend' ? 'extension_source_videos' : 'video_urls',
        kind:'video' as const, assetId: parent.id, url:'https://media.maxvideoai.com/private/' + parent.id + '.mp4' };
      const sound = { slotId:'audio_urls', kind:'audio' as const, assetId:'sound', url:'https://media.maxvideoai.com/private/guide.wav' };
      const assets = [...images, video, sound];
      const request: PreflightRequest = { engine:film.engineId, mode:film.mode, durationSec:film.mode === 'v2v' ? 5 : film.durationSec,
        resolution:film.resolution, aspectRatio:'16:9', audio:true, fps:24, inputs:[...images,video] };
      const quoteMedia = (req = request, seconds: number | null = parent.durationSec, owned = true, square = false) =>
        resolveMediaAwarePreflight({ request:req, userId:'owner' }, {
          getConfiguredEngineFn: async () => engine,
          mediaConstraintDeps: { queryFn:async <T>() => (owned ? assets.map(a => ({
            asset_id:a.assetId, url:a.url, origin_url:null, original_name:a.url.split('/').pop(),
            mime_type:a.kind === 'image' ? 'image/png' : a.kind === 'audio' ? 'audio/wav' : 'video/mp4',
            size_bytes:1048576, duration_sec:a.kind === 'video' ? seconds : a.kind === 'audio' ? 7 : null,
            width:square ? 1080 : parent.aspectRatio === '9:16' ? 1080 : 1920, height:parent.aspectRatio === '9:16' && !square ? 1920 : 1080,
          })) : []) as T[] },
        });
      const estimate = await quoteMedia();
      assert.equal(estimate.ok, true, film.id + ' ' + JSON.stringify(estimate.error));
      const billing = await computeCanonicalBillingSnapshot({ engine, mode:film.mode, durationSec:film.durationSec,
        resolution:film.resolution, aspectRatio:film.aspectRatio, inputVideoDurationSec:parent.durationSec,
        hasVideoInput:true, addons:{audio:true} });
      assert.equal(estimate.total, billing.totalCents, film.id);
      assert.equal((await quoteMedia(request, parent.durationSec, false)).ok, false);
      assert.equal((await quoteMedia(request, null)).ok, false);
      assert.equal((await quoteMedia(request, 31)).ok, false);
      assert.equal((await quoteMedia(request, 1.99)).ok, false);
      assert.equal((await quoteMedia({ ...request, inputs:[] })).ok, false, film.id + ' needs owned inputs');
      assert.equal((await quoteMedia({ ...request, inputs:[{ ...video, slotId:'image_url' }] })).ok, false);
      assert.equal((await quoteMedia({ ...request, extraInputValues:{inputVideoDurationSec:1} })).ok, false);
      if (film.mode === 'ref2v') {
        for (const inputs of [images, [sound], [...images, video, sound]]) {
          const refsQuote = await quoteMedia({ ...request, inputs });
          assert.equal(refsQuote.ok, true, JSON.stringify(refsQuote.error));
          if (!inputs.includes(video)) {
            const noVideo = await computeCanonicalBillingSnapshot({ engine, mode:'ref2v', durationSec:film.durationSec,
              resolution:film.resolution, aspectRatio:film.aspectRatio, hasVideoInput:false, addons:{audio:true} });
            assert.equal(refsQuote.total, noVideo.totalCents);
          }
        }
      } else {
        assert.equal((await quoteMedia(request, parent.durationSec, true, true)).ok, false);
        if (film.mode === 'v2v') {
          assert.equal((await quoteMedia(request, 3.99)).ok, false);
          const partial = await quoteMedia(request, 6.25);
          const rounded = await computeCanonicalBillingSnapshot({ engine, mode:film.mode, durationSec:7,
            resolution:film.resolution, aspectRatio:film.aspectRatio, inputVideoDurationSec:6.25, hasVideoInput:true, addons:{audio:true} });
          assert.equal(partial.total, rounded.totalCents, JSON.stringify(partial.error));
        }
      }
      const refs = { videoUrls:[video.url], referenceImages:images.map(asset => asset.url) };
      for (const [prefix, attached] of [['match',refs],['missing',{}],['extra',{...refs,videoUrls:[video.url,video.url]}]] as const) {
        const job = prefix + '-' + film.id;
        await database.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url)
          VALUES ($1,'owner',$2,'byteplus_modelark','video','completed',$3,$4,'https://video.invalid/clip')`,
          [job, film.engineId, film.prompt, { ...preset.snapshot, refs:attached }]);
        await database.pool.query("INSERT INTO job_outputs VALUES ($1,'owner','video','ready','https://video.invalid/clip',null)", [job]);
      }
    }
    const candidates = await listCamgraphFilms('owner', undefined, true);
    for (const film of variants) assert.deepEqual(candidates.find(f => f.id === film.id)?.takes, ['match-' + film.id]);

    await database.pool.query(`UPDATE app_jobs SET cost_breakdown_usd = jsonb_build_object(
        'model','dreamina-seedance-2-6-261215','mode','extend','byteplus_billing_input_type','video_input',
        'completion_tokens',475200) WHERE job_id='match-medal'`);
    const extensionUsage = async () => (await listCamgraphFilms('owner', undefined, true))
      .find(film => film.id === 'medal')!.usageByJob.get('match-medal')!;
    assert.equal((await extensionUsage()).state, 'missing');
    await database.pool.query(`UPDATE app_jobs SET settings_snapshot=settings_snapshot || '{"byteplusInputVideoDurationSec":14}'
        WHERE job_id='match-medal'`);
    assert.deepEqual(await extensionUsage(), { expected:475200, reported:475200, delta:0, state:'matched' });
    // A real 14.08 s input quotes the 15 s output class. Only an independently
    // verified, same-owner 14 s output may match this 14 s proof.
    await database.pool.query(`ALTER TABLE job_outputs ADD COLUMN duration_sec integer, ADD COLUMN metadata jsonb`);
    await database.pool.query(`UPDATE app_jobs SET duration_sec=15, settings_snapshot=jsonb_set(settings_snapshot,'{core,durationSec}','15') ||
        '{"byteplusInputVideoDurationSec":14.08,"seedanceEditSource":{"durationSec":14.08,"billedDurationSec":15,"outputDuration":"source","outputAspectRatio":"source","pricingAspectRatio":"16:9"}}'
        WHERE job_id='match-peloton'`);
    const edits = async () => (await listCamgraphFilms('owner', undefined, true)).find(film => film.id === 'peloton')!.takes;
    assert.deepEqual(await edits(), []);
    await database.pool.query(`UPDATE job_outputs SET duration_sec=14,metadata='{"mediaFacts":{"durationSec":14.048,"source":"probe"}}'
        WHERE job_id='match-peloton'`);
    assert.deepEqual(await edits(), ['match-peloton']);
    await database.pool.query(`UPDATE job_outputs SET metadata='{"mediaFacts":{"durationSec":13.6,"source":"probe"}}'
        WHERE job_id='match-peloton'`);
    assert.deepEqual(await edits(), []);
    const workspace = mkdtempSync(join(tmpdir(), '26-images-'));
    const path = join(workspace, 'review.json');
    const before = process.env.SEEDANCE_26_REVIEW_FILE;
    try {
      const book = makeShotBook();
      writeFileSync(path, JSON.stringify({
        revision: book.revision, digest: book.digest,
        entries: book.shots.map(({ id, prompt }) => ({ id, prompt, note: '', status:
          ['sail-now', 'sail-young', 'sail'].includes(id) ? 'keep' : 'skip' })),
      }));
      process.env.SEEDANCE_26_REVIEW_FILE = path;
      assert.equal(launchPreset('seedance-2-6','camgraph-26-encore-refs',()=>true), null);
      const frame = launchPreset('seedance-2-6','camgraph-26-sail',()=>true)!.snapshot;
      const start = 'https://video.invalid/a.png', end = 'https://video.invalid/b.png';
      for (const [name, refs] of [
        ['aliases', { firstFrameUrl: start, lastFrameUrl: end }],
        ['regular', { imageUrl: start, endImageUrl: end }],
        ['one-only', { imageUrl: start }],
        ['same', { imageUrl: start, lastFrameUrl: start }],
        ['none', {}],
      ] as const) {
        await database.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,provider,surface,status,prompt,settings_snapshot,video_url)
          VALUES ($1,'owner',$2,'byteplus_modelark','video','completed',$3,$4,'https://video.invalid/clip')`,
          [name,frame.engineId,frame.prompt,{ ...frame, refs }]);
        await database.pool.query("INSERT INTO job_outputs VALUES ($1,'owner','video','ready','https://video.invalid/clip',null)",[name]);
      }
      const selected = await listCamgraphFilms('owner');
      assert.equal(selected.length, 1);
      assert.deepEqual(selected[0].takes.sort(), ['aliases','regular']);
    } finally {
      if (before === undefined) delete process.env.SEEDANCE_26_REVIEW_FILE; else process.env.SEEDANCE_26_REVIEW_FILE = before;
      rmSync(workspace, { recursive: true, force: true });
    }
  } finally {
    await appPool.end().catch(()=>undefined);
    await database.cleanup();
    for (const [key,value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key]=value;
    }
  }
});
