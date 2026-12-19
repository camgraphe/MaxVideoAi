import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { getVideoEditorialPreset } from '../frontend/lib/video/editorial-presets';
import { getSeedanceScene } from '../frontend/lib/video/seedance-26-recipes';
import { seedanceOutputDimensions } from '../frontend/lib/seedance-output-dimensions';
import { buildGenerationSettingsSnapshot } from '../frontend/app/api/generate/_lib/settings-snapshot';
import { completeMarketingSnapshot, prepareMarketingSnapshot } from '../frontend/server/marketing-media/snapshot';
import type { Mode } from '../frontend/types/engines';
import { plannedShots } from '../frontend/server/seedance-26/shot-list';
import { productionShot } from '../frontend/server/seedance-26/production-references';
import { approved, findReviewedFilm, marketingUrl, filmRegistry } from '../frontend/server/seedance-26/reviewed-films';
import type { MarketingRow } from '../frontend/server/marketing-media/store';
import type { ExampleGalleryVideo } from '../frontend/components/examples/examples-gallery-types';
import edition from '../docs/model-launch/seedance-2-6/cinema.json';
import { cinemaShot } from '../scripts/seedance-26-cinema';
import { seedancePageFilms } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-seedance-films';
import { proofCandidate, nextRegistry } from '../scripts/seedance-26-proof';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { buildCinematicFamilyLinks } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-discovery';
import { buildCinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { ModelCinematicCapabilities } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCapabilities.client';
import scenes from '../docs/model-launch/seedance-2-6/storyboards.json';

const frontend = createRequire(new URL('../frontend/package.json', import.meta.url));
const React = frontend('react');
const { renderToStaticMarkup } = frontend('react-dom/server');
(globalThis as typeof globalThis & { React: typeof React }).React = React;
const all = plannedShots();
const models = ['seedance-2-6', 'seedance-2-6-flash'];
const locales = ['en','fr','es'] as const;

for (const model of models) for (const locale of locales) {
  test(model + ' · ' + locale + ' uses illustrated model-owned recipes only in its own stage', () => {
    const raw = JSON.parse(readFileSync('content/models/' + locale + '/' + model + '.json', 'utf8'));
    const content = parseModelCinematicContent(raw.cinematic, model)!;
    const examples = parseModelExamplesContent(raw.examples, model, locale);
    const modes = content.capabilities!.items;
    assert.deepEqual(modes.map(item => item.id), ['create','image','frames','references','modify','extend']);
    const visible = getRuntimeModelById(model)!.publication.model.published;
    const sibling = models.find(id => id !== model)!;
    const names = new Set<string>();
    for (const item of modes) {
      const scene = scenes.find(s => s.kind === item.id && s.model === model)!;
      const shot = all.find(s => s.id === scene.id)!;
      const board = item.visual!.illustration!;
      assert.equal(board.layout, item.id === 'references' ? 'references' : item.id === 'modify' ? 'reveal' : 'sequence');
      assert.deepEqual(board.frames.map(f => f.id), scene.names);
      for (const { id, alt } of board.frames) {
        const webp = readFileSync('docs/model-launch/seedance-2-6/previews/' + id + '.webp');
        assert.equal(webp.subarray(8,12).toString(), 'WEBP');
        if (visible) assert.deepEqual(readFileSync('frontend/public/assets/model-examples/' + model + '/' + id + '.webp'), webp);
        assert.ok(alt);
        if (id.endsWith('-option') || shot.category !== 'later') assert.ok(!names.has(id));
        names.add(id);
      }
      const key = 'scene-' + shot.id;
      const preset = getVideoEditorialPreset(model, key);
      assert.equal(getVideoEditorialPreset(sibling, key), null);
      assert.equal(Boolean(getSeedanceScene(model, item.id)), visible);
      if (!visible) { assert.equal(preset, null); continue; }
      assert.equal(preset?.prompt, shot.prompt);
      assert.equal(preset?.mode, shot.mode);
      assert.deepEqual(preset?.snapshot, { schemaVersion: 1, engineId:model, surface:'video', inputMode: shot.mode, prompt: shot.prompt,
        core: { durationSec: shot.durationSec, aspectRatio: shot.aspectRatio, resolution: shot.resolution, audio: shot.generateAudio }, refs: {} });
    }
    assert.equal(names.size, 9);
    if (!visible) return;
    const presentation = buildCinematicPresentation(content, examples, [], locale)!;
    const copy = presentation.capabilities!;
    assert.equal(presentation.hero, undefined);
    const versions = buildCinematicFamilyLinks(model, locale);
    assert.equal(versions.some(v => v.href.endsWith('/' + sibling)), getRuntimeModelById(sibling)!.publication.model.published);
    assert.equal(copy.handoff, undefined);
    assert.deepEqual(copy.items.map(tab => tab.actions[0].mode), ['t2v','i2v','i2v','ref2v','v2v','extend']);
    for (const item of copy.items) {
      assert.equal(item.demonstration, undefined);
      assert.equal(item.videoRecipe?.creation.href, item.actions[0].href);
      assert.ok(item.videoRecipe!.creation.refineHref.endsWith('&assistant=milo&refine=example'));
      const params = new URL(item.actions[0].href, 'https://maxvideoai.com').searchParams;
      assert.equal(params.get('lang'), locale);
      assert.equal(params.get('engine'), model);
      assert.equal(getVideoEditorialPreset(model, params.get('videoPrompt')!)?.prompt, item.videoRecipe!.prompt);
    }
    const html = renderToStaticMarkup(React.createElement(ModelCinematicCapabilities, { copy, ui: presentation.ui, standalone:true }));
    const doc = new JSDOM(html).window.document;
    assert.equal(doc.querySelectorAll('[data-media-kind="illustration"] img').length, 13);
    assert.equal(doc.querySelectorAll('.cinema-mode-stills[data-sequence="landscape"]').length, model.endsWith('flash') ? 2 : 3);
    assert.equal(doc.querySelectorAll('.cinema-mode-stills[data-sequence="portrait"]').length, model.endsWith('flash') ? 2 : 1);
    assert.equal(doc.querySelectorAll('dialog').length, 6);
    assert.equal(doc.querySelectorAll('[role=tab]').length, 6);
    assert.equal(doc.querySelectorAll('#capability-modify input[type=range]').length, 1);
    assert.equal(doc.querySelectorAll('video').length, 0);
    assert.doesNotMatch(html, /VideoObject|camgraph-26-|[?&]prompt=|job_|smash|taxi/);
    doc.defaultView?.close();
  });
}

function fixture(id: string, freeImages = 0) {
  const shot = cinemaShot(id) ?? productionShot(all, id)!;
  const jobId = 'job_' + id;
  const copyId = 'c0ffee00-cafe-4287-9012-0392280ce94b';
  const mixed = shot.category === 'later';
  const files = ['mp4', 'jpg', ...Array.from({ length:freeImages }, () => 'png'), ...shot.requires.map((_, index) =>
    mixed && index === shot.requires.length - 1 ? 'mp4' : 'png')].map((ext,i) => {
    const master = edition[id as keyof typeof edition];
    const sha256 = (master && (i === 0 ? master.sha256 : master.stills[i - 2])) ||
      (i === 0 && mixed ? 'a' : ext === 'mp4' ? '1' : String(i+1)).repeat(64);
    return { sha256, url: marketingUrl(copyId, {sha256, ext}), mime: ext === 'mp4' ? 'video/mp4' : i === 1 ? 'image/jpeg' : 'image/png' };
  });
  const [video, poster] = files;
  const { width, height } = seedanceOutputDimensions(shot.engineId, shot.resolution!, shot.aspectRatio)!;
  // Simulate only the file storage. Build the actual workspace snapshot, marketing manifest and URL rewrite.
  const copies = files.map((file, i) => ({ ...file, sourceUrl: 'https://owner.invalid/private/' + i + '.' + file.url.split('.').at(-1),
    key: new URL(file.url).pathname.slice(1), sizeBytes: 123 }));
  const inputs = copies.slice(2);
  const frames = shot.mode === 'i2v' ? inputs : [];
  const settings = buildGenerationSettingsSnapshot({
    engineId: shot.engineId, engineLabel: shot.engineId, mode: shot.mode as Mode, prompt: shot.prompt,
    negativePrompt: null, membershipTier: 'member', durationSec: shot.durationSec!, durationOption: null, numFrames: null,
    aspectRatio: shot.aspectRatio, resolution: shot.resolution!, clampedFps: 24, rawFps: 24, iterationCount: 1,
    audioEnabled: shot.generateAudio, cfgScale: null, isLumaRay2:false, loop: false, shotType:null, seed:null,
    cameraFixed:null, safetyChecker:null, voiceIds:[], voiceControl:false, multiPrompt:null, extraInputValues:{},
    initialImageUrl: frames[0]?.sourceUrl, resolvedFirstFrameUrl: frames[0]?.sourceUrl, resolvedAudioUrl: undefined,
    lastFrameUrl: frames[1]?.sourceUrl, endImageUrl: frames[1]?.sourceUrl ?? null,
    normalizedReferenceImages: mixed ? inputs.slice(0,-1).map(input => input.sourceUrl) : freeImages ? inputs.map(input => input.sourceUrl) : [],
    videoUrls: mixed ? [inputs.at(-1)!.sourceUrl] : [], elements: null, falInputs: undefined,
  });
  const job = { job_id:jobId, user_id:'owner', status:'completed', surface:'video', provider:'byteplus_modelark',
    engine_id:shot.engineId, prompt:shot.prompt, duration_sec:shot.durationSec, has_audio:shot.generateAudio,
    thumb_url:copies[1].sourceUrl, video_url:copies[0].sourceUrl, settings_snapshot:{ ...settings, byteplusTransport:'modelark' } };
  const plan = prepareMarketingSnapshot({ job, output:{ width,height } }, { requireConsistentMediaKinds:true });
  assert.equal(plan.media.length, files.length);
  for (const media of plan.media) {
    assert.equal(media.kind, copies.find(file => file.sourceUrl === media.sourceUrl)!.mime.split('/')[0]);
  }
  assert.throws(() => completeMarketingSnapshot(plan, copies.slice(0,-1)));
  const copy = completeMarketingSnapshot(plan, copies);
  assert.doesNotMatch(JSON.stringify(copy.publication), /owner\.invalid|byteplusTransport|"memberTier"|"owner"/);
  const row = {
    video_id:jobId, source_user_id:'owner', copy_id:copyId, state:'ready', tombstone:false, files:copy.files, copied_by:'owner',
    source_record:{ job }, recreation_snapshot:copy.recreationSnapshot, publication:copy.publication,
  } as unknown as MarketingRow;
  const card = { id:jobId,engineIconId:shot.engineId,hasAudio:shot.generateAudio,aspectRatio:shot.aspectRatio,
    durationSec:shot.durationSec,generationMode:shot.mode,promptFull:shot.prompt,rawPosterUrl:poster.url,videoUrl:video.url } as ExampleGalleryVideo;
  return { row, shot, card, compute: () => proofCandidate(row, shot, 'owner').select(files.filter(f => f.mime !== 'video/mp4').map(() => ({width,height}))) };
}

test('a guided hero keeps the original free image roles through the marketing copy and gallery, without any source clip', () => {
  for (const id of ['relais-refs', 'taxi-refs']) {
    assert.throws(() => fixture(id).compute());
    assert.throws(() => fixture(id, 3).compute());
    for (const count of [1,2]) {
      const { compute, row, shot, card } = fixture(id, count);
      const film = compute();
      assert.equal(film.mode, 'ref2v');
      assert.equal(film.slot, 'hero');
      assert.equal(film.sourceSha256, undefined);
      assert.equal(film.inputs.length, count);
      assert.doesNotMatch(JSON.stringify(row.recreation_snapshot), /owner\.invalid|firstFrameUrl":"https|lastFrameUrl":"https/);
      const result = findReviewedFilm(shot.engineId, 'hero', [card], [film])!;
      assert.equal(result.demo.sources.length, count);
      for (const source of result.demo.sources) {
        assert.equal(source.kind, 'image');
        assert.match(source.src, /^https:\/\/media\.maxvideoai\.com\/marketing-media\//);
      }
      assert.equal(findReviewedFilm(shot.engineId, 'hero', [{ ...card, generationMode:'t2v' }], [film]), null);
      assert.throws(() => filmRegistry.parse([{ ...film, inputs:[] }]));
      assert.throws(() => filmRegistry.parse([{ ...film, mode:'i2v' }]));
      assert.throws(() => filmRegistry.parse([{ ...film, sourceSha256:'c'.repeat(64) }]));
    }
  }
});

test('Modify preserves the real receipt but projects a measured source-length film, never an extra second of footage', () => {
  const { row, compute, shot } = fixture('peloton');
  const job = row.source_record.job;
  const settings = job.settings_snapshot as Record<string, unknown>;
  const source = { width:1280, height:720, durationSec:14.08, outputDuration:'source', outputAspectRatio:'source',
    pricingAspectRatio:'16:9', billedDurationSec:15 };
  Object.assign(settings, { byteplusInputVideoDurationSec:14.08, seedanceEditSource:source });
  (settings.core as Record<string, unknown>).durationSec = job.duration_sec = 15;
  job.aspect_ratio = '16:9';
  const measured = { source:'probe', width:1280, height:720, durationSec:14.048, hasAudio:true };
  const output = { job_id:job.job_id, user_id:job.user_id, status:'ready', kind:'video', url:job.video_url,
    width:1280, height:720, duration_sec:14, metadata:{ mediaFacts:measured } };
  row.source_record.output = output;
  const plan = prepareMarketingSnapshot(row.source_record);
  assert.equal(plan.publication.duration_sec, 14);
  assert.equal((plan.recreationSnapshot.core as Record<string, unknown>).durationSec, 15);
  assert.equal(job.duration_sec, 15);
  (row.recreation_snapshot.core as Record<string, unknown>).durationSec = 15;
  row.publication.duration_sec = plan.publication.duration_sec;
  assert.equal(compute().durationSec, shot.durationSec);
  for (const mismatch of [{source:'metadata'}, {durationSec:13.6}, {durationSec:14.49}, {width:854}, {hasAudio:false}]) {
    output.metadata.mediaFacts = { ...measured, ...mismatch };
    assert.equal(prepareMarketingSnapshot(row.source_record).publication.duration_sec, 15);
    assert.throws(compute);
  }
  output.metadata.mediaFacts = measured;
  for (const mismatch of [{user_id:'other'}, {job_id:'other'}, {url:'https://owner.invalid/wrong.mp4'}, {duration_sec:15}]) {
    row.source_record.output = { ...output, ...mismatch };
    assert.throws(compute);
  }
  row.source_record.output = output;
  source.billedDurationSec = 16;
  assert.throws(compute);
  source.billedDurationSec = 15;
  settings.byteplusInputVideoDurationSec = 13;
  assert.throws(compute);
  settings.byteplusInputVideoDurationSec = 14.08;
  row.publication.duration_sec = 15;
  assert.throws(compute);
  row.publication.duration_sec = 14;
  (row.recreation_snapshot.core as Record<string,unknown>).durationSec = 14;
  assert.throws(compute);
});

function sourceFor(shot: typeof all[number]) {
  return shot.category === 'later' ? fixture(shot.requires.at(-1)!) : null;
}

test('the fourteen planned proof slots require live, exact, reviewed output and ordered inputs from the same model', () => {
  for (const id of ['relais', 'taxi', ...scenes.map(scene => scene.id)]) {
    const { card, shot, compute } = fixture(id);
    const film = compute();
    const source = sourceFor(shot);
    if (source) assert.throws(() => nextRegistry('[]', film));
    const registry = nextRegistry(source ? nextRegistry('[]', source.compute()) : '[]', film);
    const rows = filmRegistry.parse(JSON.parse(registry));
    assert.throws(() => nextRegistry(registry, film));
    const find = (c: ExampleGalleryVideo[]) => findReviewedFilm(shot.engineId, film.slot, c, rows);
    const match = find(source ? [card, source.card] : [card])!;
    if (source) {
      assert.equal(find([card]), null);
      assert.equal(find([card, { ...source.card, engineIconId: 'seedance-2-5' }]), null);
      assert.equal(match.demo.sources.at(-1)?.kind, 'video');
      assert.equal(match.demo.sources.at(-1)?.src, source.card.videoUrl);
      assert.throws(() => filmRegistry.parse([{ ...film, sourceSha256: 'b'.repeat(64) }, source.compute()]));
    }
    assert.equal(match.demo.sources.length, shot.requires.length);
    assert.deepEqual(match.demo.sources.map(s => s.originalSha256), [...['3'.repeat(64),'4'.repeat(64)].slice(0,film.inputs.length), ...(source ? ['1'.repeat(64)] : [])]);
    assert.equal(match.demo.result.src, card.videoUrl);
    assert.equal(find([]), null);
    for (const change of [{ id: 'foreign' }, { promptFull:'stale' }, { engineIconId:'seedance-2-5' },
      { durationSec: 29 }, { generationMode:shot.mode === 'extend' ? 'v2v' as const : 'extend' as const }, { videoUrl:card.videoUrl + '?signature=fake' },
      { hasAudio:!card.hasAudio }, { rawPosterUrl:'https://example.com/other.jpg' }, { aspectRatio:'4:3' }]) {
      assert.equal(find([{ ...card, ...change }, ...(source ? [source.card] : [])]), null);
    }
    assert.throws(() => filmRegistry.parse([{ ...film, reviewed:false }]));
  }
});

test('wrong ownership, stale media, unexpected references and out-of-scope shots never produce promotion candidates', () => {
  const { row, shot, compute } = fixture('sail');
  assert.throws(() => proofCandidate(row, shot, 'other'));
  for (const bad of [{ state:'deleted' }, { tombstone:true }, { copy_id:'bad' }, { files:[] },
    { copied_by:'someone-else' }, { source_record:{ job:{ ...row.source_record.job, provider:'other' } } },
    { source_record:{ job:{ ...row.source_record.job, user_id:'other' } } },
    { source_record:{ job:{ ...row.source_record.job, job_id:'another-take' } } }]) {
    assert.throws(() => proofCandidate({ ...row, ...bad } as MarketingRow, shot, 'owner'));
  }
  assert.throws(() => fixture('score-hands-object').compute());
  assert.throws(() => fixture('smash').compute());
  assert.throws(() => proofCandidate(row, { ...shot, prompt:'Different' }, 'owner'));
  Object.assign(row.recreation_snapshot.refs as object, { firstFrameUrl:'https://example.com/another-input.png' });
  assert.throws(() => compute());
  row.recreation_snapshot.refs = {};
  assert.throws(() => compute());
});

test('approved gallery clips replace sketches one by one and Create stays bound to the reviewed public job', () => {
  for (const scene of scenes) {
    if (!getRuntimeModelById(scene.model)!.publication.model.published) continue;
    const { card, compute, shot } = fixture(scene.id);
    const source = sourceFor(shot);
    // Keep this test independent of the actual launch gate, even once the index has real rows.
    const film = compute();
    const previous = approved.splice(0, approved.length, ...(source ? [source.compute()] : []), film);
    try {
      for (const locale of locales) {
        const raw = JSON.parse(readFileSync('content/models/' + locale + '/' + scene.model + '.json', 'utf8'));
        const content = parseModelCinematicContent(raw.cinematic, scene.model)!;
        const examples = parseModelExamplesContent(raw.examples, scene.model, locale);
        // Another card with a shared URL must never capture the reviewed link.
        const gallery = [{ ...card, id:'other' }, card, ...(source ? [source.card] : [])];
        const presentation = buildCinematicPresentation(content, examples, [], locale, undefined, gallery)!;
        const copy = presentation.capabilities!;
        const tab = copy.items.find(item => item.id === scene.kind)!;
        const demonstration = tab.demonstration!;
        assert.equal(demonstration.prompt, film.prompt);
        assert.equal(demonstration.sources.length, shot.requires.length);
        assert.equal(tab.visual, undefined);
        assert.equal(tab.videoRecipe, undefined);
        assert.ok(tab.actions[0].href.endsWith('&from=' + film.jobId));
        assert.equal(demonstration.creation?.href, tab.actions[0].href);
        assert.ok(demonstration.creation?.refineHref.includes('&from=' + film.jobId + '&assistant=milo'));
        assert.deepEqual(presentation.inlineFilmIds, [...(source ? [source.card.id] : []), card.id]);
        assert.equal(copy.items.filter(item => item.videoRecipe && item.visual).length, source ? 4 : 5);
        const hidden = buildCinematicPresentation(content, examples, [], locale, undefined, gallery.slice(0,1))!;
        assert.ok(hidden.capabilities!.items.every(item => !item.demonstration && item.videoRecipe));
        assert.deepEqual(hidden.inlineFilmIds, []);
      }
    } finally { approved.splice(0, approved.length, ...previous); }
  }
});

test('the 2.6 opening and prompt workshop require their own original and the exact ordered references', () => {
  for (const id of ['every-floor','the-drowned-heir'] as const) {
    const master = edition[id];
    const { card, compute, row } = fixture(id, master.stills.length);
    const film = compute();
    assert.equal(film.slot, master.slot);
    assert.deepEqual(film.inputs.map(item => item.sha256), master.stills);
    assert.equal(film.sha256, master.sha256);
    assert.equal(film.durationSec, master.durationSec);
    assert.equal(film.mode, 'ref2v');
    assert.throws(() => fixture(id, master.stills.length - 1).compute());
    assert.throws(() => fixture(id, master.stills.length + 1).compute());
    assert.throws(() => filmRegistry.parse([{ ...film, inputs: [...film.inputs].reverse() }]));
    assert.throws(() => filmRegistry.parse([{ ...film, sha256: edition['on-three'].sha256 }]));
    assert.throws(() => filmRegistry.parse([{ ...film, engineId: models[1] }]));
    assert.throws(() => filmRegistry.parse([{ ...film, prompt: 'Different take' }]));
    const refs = row.recreation_snapshot.refs as {referenceImages: string[]};
    refs.referenceImages.reverse();
    assert.throws(() => compute());
    if (film.slot !== 'prompt') continue;
    for (const locale of locales) {
      const match = seedancePageFilms(film.engineId, locale, [card], [film]);
      assert.equal(match.hero, undefined);
      assert.equal(match.promptFilm?.prompt, film.prompt);
      assert.equal(match.promptFilm?.video?.src, card.videoUrl);
      assert.deepEqual(match.promptFilm?.chapters?.map(c => c.seconds), [0, 60 / 24, 209 / 24, 486 / 24]);
      assert.deepEqual(match.inlineFilmIds, [card.id]);
      for (const invalid of [[], [{ ...card, engineIconId: 'seedance-2-5' }], [{ ...card, promptFull: 'stale' }]]) {
        const hidden = seedancePageFilms(film.engineId, locale, invalid, [film]);
        assert.equal(hidden.promptFilm, undefined);
        assert.deepEqual(hidden.inlineFilmIds, []);
      }
    }
  }
  assert.equal(cinemaShot('on-three'), undefined);
  assert.equal(cinemaShot('hold-that-smile'), undefined);
  assert.equal(cinemaShot('constructor'), undefined);
});
