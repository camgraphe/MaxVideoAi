import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMGRAPH_ADMIN_USER_ID, ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import { configuredCamgraphOwner } from '../frontend/server/seedance-26/camgraph-owner';
import { existsSync, readFileSync } from 'node:fs';
import { launchPreset, listCamgraphFilms } from '../scripts/seedance-26-receipts';
import films from '../docs/model-launch/seedance-2-6/creative.json';
import { plannedShots } from '../frontend/server/seedance-26/shot-list';
import { buildBytePlusSeedancePayload } from '../frontend/src/server/video-providers/byteplus-modelark-payload';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { buildLlmsModelDiscoveryProjection } from '../frontend/lib/seo/llms-text';
import { createRequire } from 'node:module';
import { getBaseEngines } from '../frontend/src/lib/engines';

test('Camgraph uses the standard Create workspace with no launch-specific admin UI, preset endpoint or browser loader', () => {
  for (const path of ['frontend/app/(core)/admin/seedance-26/page.tsx', 'frontend/app/api/admin/seedance-26/route.ts', 'frontend/lib/video/load-editorial-preset.ts']) {
    assert.equal(existsSync(path), false, path);
  }
  const hook = readFileSync('frontend/app/(core)/(workspace)/app/_hooks/useVideoEditorialPreset.ts', 'utf8');
  assert.doesNotMatch(hook, /camgraph-26|seedance-26|loadEditorialPreset/);
  assert.match(hook, /getVideoEditorialPreset/);
  assert.ok(ADMIN_EXCLUDED_USER_IDS.includes(CAMGRAPH_ADMIN_USER_ID));
  const owner = { ...process.env, VERCEL: '', VERCEL_ENV: '', SEEDANCE_26_CAMGRAPH_USER_ID: CAMGRAPH_ADMIN_USER_ID };
  assert.equal(configuredCamgraphOwner({ ...owner, SEEDANCE_26_CAMGRAPH_USER_ID: '' }), null);
  assert.equal(configuredCamgraphOwner({ ...owner, SEEDANCE_26_CAMGRAPH_USER_ID: 'different-admin' }), null);
  assert.equal(configuredCamgraphOwner(owner), CAMGRAPH_ADMIN_USER_ID);
  assert.equal(configuredCamgraphOwner({ ...owner, VERCEL_ENV: 'preview' }), null);
  assert.equal(configuredCamgraphOwner({ ...owner, VERCEL: '1' }), null);
});

test('each offline brief resolves only its model and matches the exact reviewed settings', t => {
  const review = process.env.SEEDANCE_26_REVIEW_FILE;
  delete process.env.SEEDANCE_26_REVIEW_FILE;
  t.after(() => { if (review !== undefined) process.env.SEEDANCE_26_REVIEW_FILE = review; });
  assert.equal(films.length, 6);
  assert.equal(new Set(films.map(film => film.id)).size, 6);
  const [a,b] = films.filter(film => film.slot === 'match');
  assert.notEqual(a.engineId, b.engineId);
  for (const k of ['durationSec', 'resolution', 'generateAudio', 'aspectRatio', 'prompt'] as const) assert.equal(a[k],b[k]);
  const allShots = plannedShots();
  const shots = allShots.filter(s => ['launch', 'page', 'later'].includes(s.category));
  assert.equal(shots.length, 20);
  for (const film of shots) {
    const { engineId, prompt, durationSec, resolution, aspectRatio, generateAudio, mode } = film;
    const key = 'camgraph-26-' + film.id;
    assert.equal(launchPreset(engineId,key,()=>false),null);
    assert.equal(launchPreset(engineId.endsWith('flash')?'seedance-2-6':'seedance-2-6-flash',key,()=>true),null);
    assert.equal(launchPreset(engineId,key + '../',()=>true),null);
    const preset = launchPreset(engineId, key, (id, allowedMode) => id === engineId && allowedMode === mode);
    assert.ok(preset);
    assert.deepEqual(preset.snapshot,{schemaVersion:1,surface:'video',engineId,inputMode:mode,prompt,
      core:{durationSec,resolution,aspectRatio,audio:generateAudio},refs:{}});
    assert.ok(prompt.length > 1900);
    if (film.copy) for (const locale of ['en','fr','es'] as const) {
      for (const value of Object.values(film.copy[locale])) assert.ok(value.trim());
    }

    // Only simulate the explicit attachment of owned originals in the regular Create workspace.
    const sources = film.requires.map(id => allShots.find(s => s.id === id && s.engineId === engineId)!);
    assert.ok(sources.every(Boolean));
    const images = sources.filter(s => s.category === 'image').map(s => 'https://owner.invalid/' + s.id + '.png');
    const videos = sources.filter(s => s.category === 'page').map(s => 'https://owner.invalid/' + s.id + '.mp4');
    const { core } = preset.snapshot;
    const modelId = engineId.endsWith('flash') ? 'dreamina-seedance-2-6-flash-261215' : 'dreamina-seedance-2-6-261215';
    const payload = buildBytePlusSeedancePayload({
      modelId, mode: preset.mode, prompt: preset.snapshot.prompt, durationSec: core.durationSec,
      resolution: core.resolution, ratio: core.aspectRatio, generateAudio: core.audio, transport: 'modelark',
      ...(mode === 'i2v' ? { imageUrl: images[0], endImageUrl: images[1] } : { referenceImageUrls: images }),
      referenceVideoUrls: videos,
    });
    const text = payload.content[0];
    assert.ok(text.type === 'text' && text.text.endsWith(prompt), film.id);
    // Keep this editorial selection within the supplier's recommended English word budget,
    // including the actual edit / extension instruction. The composer does not truncate user prompts.
    assert.ok(text.text.trim().split(/\s+/).length <= 1000, film.id);
    assert.equal(payload.model, modelId);
    assert.equal(payload.duration, mode === 'v2v' ? -1 : durationSec);
    const standard = engineId === 'seedance-2-6';
    const inherit = mode === 'v2v' || mode === 'extend' || (standard && mode === 'i2v');
    assert.equal(payload.ratio, inherit ? 'adaptive' : aspectRatio);
    const hint = mode === 'ref2v' ? 'reference' : mode === 'v2v' ? 'edit' : mode === 'extend' ? 'extend' : undefined;
    assert.equal(payload.omni_reference_task_type, standard ? hint : undefined, film.id);
    assert.equal(payload.resolution, resolution);
    assert.equal(payload.generate_audio, generateAudio);
    const roles = mode === 'i2v' ? ['first_frame', 'last_frame'].slice(0, images.length)
      : [...images.map(() => 'reference_image'), ...videos.map(() => 'reference_video')];
    assert.deepEqual(payload.content.slice(1).map(item => 'role' in item && item.role), roles, film.id);
    assert.doesNotMatch(JSON.stringify(payload), /\.webp|model-examples|draft_task_id/);
  }

});

test('free stills guide the cast or world without imposing a first frame, opening any other recipe or uploading studies', () => {
  const targets = ['encore', 'relais', 'passport', 'taxi', 'downbeat'];
  const shots = plannedShots();
  assert.equal(shots.filter(s => s.mode === 'i2v').length, 4);
  assert.ok(shots.every(s => s.mode !== 'i2v' || s.category === 'page'));
  for (const shot of shots) {
    const key = 'camgraph-26-' + shot.id + '-refs';
    const preset = launchPreset(shot.engineId, key, () => true);
    if (!targets.includes(shot.id)) { assert.equal(preset, null); continue; }
    assert.ok(preset);
    assert.equal(preset.mode, 'ref2v');
    assert.equal(preset.snapshot.inputMode, 'ref2v');
    assert.deepEqual(preset.snapshot.refs, {});
    assert.equal(launchPreset(shot.engineId, key, (_id, mode) => mode === 't2v'), null);
    assert.equal(launchPreset(shot.engineId, key + '-refs', () => true), null);
    assert.ok(preset.snapshot.prompt.endsWith(shot.prompt));
    assert.match(preset.snapshot.prompt, /free references, never first or last frames/);
    assert.ok(preset.snapshot.prompt.trim().split(/\s+/).length <= 1000);
    for (const num of [1,2]) {
      const images = ['cast','location'].slice(0,num).map(id => 'https://owner.invalid/' + id + '.png');
      const payload = buildBytePlusSeedancePayload({ modelId: shot.engineId.endsWith('flash')
        ? 'dreamina-seedance-2-6-flash-261215' : 'dreamina-seedance-2-6-261215', mode:preset.mode,
        ratio:shot.aspectRatio, resolution:shot.resolution!, durationSec:shot.durationSec!,
        generateAudio:shot.generateAudio!, prompt:preset.snapshot.prompt, referenceImageUrls:images });
      assert.deepEqual(payload.content.slice(1), images.map(url => ({ type:'image_url', image_url:{ url }, role:'reference_image' })));
      assert.equal(payload.ratio, shot.aspectRatio);
      assert.doesNotMatch(JSON.stringify(payload), /first_frame|last_frame|model-examples|data:image/);
    }
  }
});

test('candidate list is a single account-bound read, clips remain separate even for identical comparison prompts', async () => {
  const rows = await listCamgraphFilms('owner',async <T>(sql:string,params?:readonly unknown[]) => {
    assert.match(sql,/j.user_id=\$1/);
    assert.match(sql,/j.engine_id=f.engine AND j.prompt=f.prompt/);
    assert.match(sql,/j.settings_snapshot->'core' @> f.core/);
    assert.match(sql,/o.status='ready'/);
    assert.doesNotMatch(sql,/INSERT|DELETE|UPDATE/);
    assert.equal(params?.[0],'owner');
    const alternatives = JSON.parse(String(params?.[1]));
    assert.equal(alternatives.length, 10);
    assert.deepEqual(alternatives.filter((shot: { free_images: boolean }) => shot.free_images)
      .map((shot: { id: string }) => shot.id), ['encore','relais','passport','taxi']);
    return [{ film_id:'smash',job_id:'standard' }] as T[];
  });
  assert.deepEqual(rows.find(row=>row.id==='smash')?.takes,['standard']);
  assert.deepEqual(rows.find(row=>row.id==='smash-flash')?.takes,[]);
});

test('release stages keep the app, localized models, gallery, sitemap and assistant discovery synchronized', async () => {
  const react = createRequire(new URL('../frontend/package.json', import.meta.url))('react');
  react.cache ??= (fn: unknown) => fn;
  const { buildModelsSitemapXml } = await import('../frontend/lib/sitemapData');
  const sitemap = await buildModelsSitemapXml();
  const discovery = buildLlmsModelDiscoveryProjection();
  const base = getBaseEngines();
  assert.equal(base[0].id,'seedance-2-5');
  for (const id of ['seedance-2-6','seedance-2-6-flash']) {
    const policy = getRuntimeModelById(id)!.publication;
    const published = policy.model.published;
    if (id.endsWith('flash') && published) assert.equal(getRuntimeModelById('seedance-2-6')!.publication.model.published,true);
    assert.equal(policy.compare.published, published && id === 'seedance-2-6');
    assert.equal(policy.compare.indexed, policy.compare.published);
    for (const prefix of ['/models/', '/fr/modeles/', '/es/modelos/']) {
      assert.equal(sitemap.includes('<loc>https://maxvideoai.com' + prefix + id + '</loc>'), published);
    }
    for (const on of [policy.model.indexable, policy.sitemap.published, policy.examples.published, policy.examples.current,
      policy.pricing.published, policy.app.published, base.some(m=>m.id===id), discovery.currentModels.some(m=>m.id===id)]) {
      assert.equal(on,published,id);
    }
  }
});
