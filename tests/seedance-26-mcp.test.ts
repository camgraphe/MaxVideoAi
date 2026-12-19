import assert from 'node:assert/strict';
import test from 'node:test';
import { ENV } from '../frontend/src/lib/env';
import {
  createAgentModelCatalogDeps,
  listAgentModels,
  listPublicAgentGenerationEngines,
} from '../frontend/src/server/agent-api/model-catalog';
import { getAgentModelDetails } from '../frontend/src/server/agent-api/model-details';
import { recommendAgentModels } from '../frontend/src/server/agent-api/model-recommendations';
import { studioVisualCapabilityDetails } from '../frontend/src/server/studio/conversation-capabilities';

const id = 'seedance-2-6';
const modes = ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'];

function catalogue() {
  return createAgentModelCatalogDeps(
    { bytePlusEnabled: true, bytePlusApiKey: 'fixture-only' },
    { databaseConfigured: () => true, fetchSettings: async () => new Map(), fetchOverrides: async () => new Map() },
  );
}

test('the public MCP catalogue and Studio describe the same five executable Seedance 2.6 modes', async t => {
  const saved = { ...ENV };
  t.after(() => { Object.assign(ENV, saved); });
  Object.assign(ENV, {
    SEEDANCE_2_6_PROVIDER: 'byteplus_modelark',
    SEEDANCE_2_6_BYTEPLUS_MODES: modes.join(','),
    SEEDANCE_2_6_BYTEPLUS_ENABLED: 'true',
    SEEDANCE_2_6_BYTEPLUS_ADMIN_ONLY: 'false',
    BYTEPLUS_ARK_SEEDANCE_2_6_MODEL_ID: 'dreamina-seedance-2-6-261215',
  });

  const deps = catalogue();
  const results = await listAgentModels({ id, surface: 'video' }, deps);
  assert.deepEqual(results.map(item => item.id), [id]);
  const [model] = results;
  assert.equal(model.generationEnabled, true);
  assert.equal(model.audio, true);
  assert.equal(model.referenceImages, true);
  assert.equal(model.maxDurationSec, 30);
  assert.deepEqual(model.modes, modes);
  assert.deepEqual(await listAgentModels({ id: 'seedance-2-6-flash' }, deps), []);

  const details = await getAgentModelDetails(id, deps);
  assert.equal(details.links.model, 'https://maxvideoai.com/models/seedance-2-6');
  assert.equal(details.links.examples, 'https://maxvideoai.com/examples/seedance');
  assert.equal(details.guidance?.engineId, id);
  assert.ok(details.guidance?.bestFor.includes('multi_shot'));
  assert.equal(details.promptingSources[0]?.id, 'byteplus-seedance-2-6-prompting');
  assert.equal(details.editorialGuidance?.level, 'reference');
  assert.equal(details.prelaunch, false);

  const engine = (await listPublicAgentGenerationEngines(deps)).find(item => item.engine.id === id);
  assert.ok(engine);
  const studio = studioVisualCapabilityDetails(engine);
  if (studio.surface === 'audio') assert.fail('Expected a video model');
  for (const projection of [details, studio]) {
    assert.deepEqual(projection.modes.map(item => item.mode), modes);
    for (const mode of projection.modes) {
      assert.deepEqual(mode.resolutions, ['720p', '1080p', '4k']);
      assert.equal(mode.audio, 'optional');
      assert.equal(mode.durationPolicy, mode.mode === 'v2v' ? 'source_video' : 'requested');
      assert.equal(mode.settings.some(s => s.key === 'durationSec'), mode.mode !== 'v2v');
      assert.equal(mode.settings.some(s => s.key === 'aspectRatio'), ['t2v', 'ref2v'].includes(mode.mode));
      if (mode.mode === 'v2v') assert.equal(mode.inheritsSourceFraming, true);
      if (mode.mode === 'v2v' || mode.mode === 'extend') {
        assert.ok(mode.references.some(r => r.type === 'video' && r.required && r.roles.includes('source')));
      }
    }
  }
  const image = details.modes.find(item => item.mode === 'i2v')!;
  assert.ok(image.references.some(r => r.required && r.roles.includes('first_frame')));
  assert.ok(image.references.some(r => !r.required && r.roles.includes('last_frame')));
  const guided = details.modes.find(item => item.mode === 'ref2v')!;
  assert.equal(guided.referenceRequirement?.min, 1);
  assert.deepEqual(guided.references.map(r => [r.type, r.max]), [['image', 30], ['video', 10], ['audio', 10]]);
  assert.ok(guided.references.every(r => r.roles.includes('reference')));
  assert.deepEqual(guided.duration.options, Array.from({ length: 27 }, (_, i) => i + 4));

  const brief = {
    surface: 'video', mode: 'ref2v', useCase: 'cinematic_story', maxDurationSec: 30,
    resolution: '720p', referenceImages: true, preferredModelIds: [id], limit: 3,
  } as const;
  const preferred = await recommendAgentModels(brief, deps);
  assert.equal(preferred.recommendations[0]?.model.id, id);
  ENV.SEEDANCE_2_6_BYTEPLUS_ADMIN_ONLY = 'true';
  const restricted = catalogue();
  assert.ok(!(await listAgentModels({ id }, restricted)).some(model => model.generationEnabled));
  assert.ok(!(await recommendAgentModels(brief, restricted)).recommendations.some(item => item.model.id === id));
});
