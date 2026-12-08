import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { resolveVideoSettingsSnapshot } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-video-settings';

const bucket = 'external-fal-detail-fixture';
const origin = `https://${bucket}.s3.us-east-1.amazonaws.com`;
const owner = 'camgraph-owner';
const ownedUrl = (userId: string, file: string) => {
  const ownerHash = createHash('sha256').update(userId).digest('hex').slice(0, 32);
  return `${origin}/editorial/drafts/owned-media/by-content/${ownerHash}/${file}`;
};
const video = ownedUrl(owner, 'original.mp4');
const poster = ownedUrl(owner, 'poster.jpg');
const source = ownedUrl(owner, 'source.png');
const jobId = 'job_external_fal_owned_video';
const providerEvidence = { origin: 'external_fal_import', externalImport: { videoAssetId: `ma_${'1'.repeat(32)}` } };

test('owned external video detail signs the exact media and restores its recipe from customer settings', async () => {
  Object.assign(process.env, { S3_BUCKET: bucket, S3_REGION: 'us-east-1', S3_PUBLIC_BASE_URL: origin,
    S3_ACCESS_KEY_ID: 'fixture-key', S3_SECRET_ACCESS_KEY: 'fixture-secret' });
  const frame = {
    slotId: 'start_image_url', kind: 'image', url: source, assetId: `ma_${'2'.repeat(32)}`,
    name: 'start_image_url', type: 'image/png', size: 1024, width: 1280, height: 720,
  };
  const recipe = {
    schemaVersion: 1, surface: 'video', engineId: 'happywan', inputMode: 'i2v', prompt: 'The subject walks.',
    core: { durationSec: 14, durationOption: '14', resolution: '720p', aspectRatio: '16:9', audio: true },
    refs: { inputs: [frame], imageUrl: source, firstFrameUrl: source },
  };
  const settings = { ...recipe, ...providerEvidence };
  const storedSettings = structuredClone(settings);
  const storedEvidence = structuredClone(providerEvidence);
  const job = { job_id: jobId, user_id: owner, surface: 'video', engine_id: 'happywan', engine_label: 'HappyWan', duration_sec: 14,
    status: 'completed', provider: 'fal', visibility: 'private', video_url: video, thumb_url: poster, settings_snapshot: settings };
  const output = { jobId, userId: owner, kind: 'video', position: 0, status: 'ready', url: video, storageUrl: video, thumbUrl: poster,
    metadata: providerEvidence };
  const fixture = { viewer: owner as string | null, job, output, legacyRepairs: 0 };
  const globals = globalThis as typeof globalThis & { __falVideoDetail?: typeof fixture };
  globals.__falVideoDetail = fixture;
  const unexpected = '()=>{throw new Error("Unexpected import mutation or provider call")}';
  const jobOutputs = `export const listJobOutputsByJobIds=async(ids,options)=>{
    const {output}=globalThis.__falVideoDetail; return !ids.includes(output.jobId)||options?.userId&&options.userId!==output.userId
      ? new Map() : new Map([[output.jobId,[output]]]);
  };`;
  const boundaries: Record<string, string> = {
    '@/lib/db': `export const isDatabaseConfigured=()=>true;export const withDbTransaction=${unexpected};export const query=async(sql,params)=>{
      const {job}=globalThis.__falVideoDetail;
      if(sql.includes('WHERE job_id = $1')&&sql.includes('AND user_id = $2'))
        return job.job_id===params[0]&&job.user_id===params[1]?[job]:[];
      if(sql.includes('FROM generation_poll_state'))return [];
      return (${unexpected})();
    };`,
    '@/lib/supabase-ssr': 'export const getRouteAuthContext=async()=>({userId:globalThis.__falVideoDetail.viewer});',
    '@/lib/visitor-access': 'export const VISITOR_WORKSPACE_ENABLED=false;',
    '@/server/media-library': `${jobOutputs}export const applyOutputsToJobPayload=payload=>payload;export const upsertLegacyJobOutputs=${unexpected};`,
    '@/server/media-library/job-video-read-access': `export const projectOwnedJobVideoReadAccess=${unexpected};`,
    '@/server/seedance-workflow-terminal-recovery': 'export const recoverTerminalSeedanceWorkflow=async()=>{};',
    '@/server/video-faststart': 'export const ensureFastStartVideo=async()=>{globalThis.__falVideoDetail.legacyRepairs++;return null;};',
    '@/server/thumbnails': `export const ensureJobThumbnail=${unexpected};export const isPlaceholderThumbnail=()=>false;`,
    '@/server/fal-job-queue': `export const resolveFalJobQueue=${unexpected};`,
    '@/server/generation-poll-state': `export const claimGenerationPoll=${unexpected};`,
    '@/server/refresh-direct-generation': `export const refreshDirectGeneration=${unexpected};`,
    '@/lib/fal-client': `export const getFalClient=${unexpected};`,
    '@/server/fal-webhook-handler': `export const updateJobFromFalWebhook=${unexpected};`,
  };
  try {
    const bundle = await build({ entryPoints: ['frontend/app/api/jobs/[jobId]/route.ts'], bundle: true, platform: 'node',
      format: 'cjs', write: false, packages: 'external', tsconfig: 'frontend/tsconfig.json', logLevel: 'silent',
      define: { 'import.meta.url': JSON.stringify(pathToFileURL(resolve('frontend/package.json')).href) },
      plugins: [{ name: 'fal-detail-boundaries', setup(builder) {
        builder.onResolve({ filter: /.*/ }, args => args.path in boundaries ? { path: args.path, namespace: 'fixture' } : undefined);
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: boundaries[args.path], loader: 'js' }));
      } }],
    });
    const requireFrontend = createRequire(resolve('frontend/package.json'));
    const module = { exports: {} as { GET?: Function } };
    new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(requireFrontend, module, module.exports);
    const read = () => module.exports.GET!(new Request(`https://app.test/api/jobs/${jobId}`), { params: Promise.resolve({ jobId }) });

    const response = await read();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/);
    const detail = await response.json();
    for (const [url, original] of [[detail.videoUrl, video], [detail.thumbUrl, poster]]) {
      const grant = new URL(url);
      assert.equal(grant.pathname, new URL(original).pathname);
      assert.equal(grant.searchParams.get('X-Amz-Expires'), '300');
      assert.ok(grant.searchParams.get('X-Amz-Signature'));
    }
    assert.equal(detail.jobId, jobId);
    assert.deepEqual(detail.settingsSnapshot, recipe);
    assert.equal(Object.hasOwn(detail.settingsSnapshot, 'origin'), false);
    assert.equal(Object.hasOwn(detail.settingsSnapshot, 'externalImport'), false);

    const engine = getFalEngineById('happywan')!.engine;
    const remix = resolveVideoSettingsSnapshot(detail.settingsSnapshot, {
      engines: [engine],
      engineMap: new Map([[engine.id, engine]]),
      createLocalId: prefix => `${prefix}-1`,
      createFallbackScene: () => ({ id: 'scene-1', prompt: '', duration: 5 }),
      createFallbackKlingElement: () => ({
        id: 'element-1', frontal: null, references: [null, null, null], video: null,
      }),
    });
    assert.equal(remix.engine.id, recipe.engineId);
    assert.equal(remix.mode, recipe.inputMode);
    assert.equal(remix.prompt, recipe.prompt);
    assert.deepEqual({
      durationSec: remix.formValues.durationSec,
      durationOption: remix.formValues.durationOption,
      resolution: remix.formValues.resolution,
      aspectRatio: remix.formValues.aspectRatio,
      audio: remix.formValues.audio,
    }, recipe.core);
    const [frameSource] = remix.inputAssets?.start_image_url ?? [];
    assert.equal(frameSource?.url, source);
    assert.equal(frameSource?.assetId, frame.assetId);
    assert.equal(frameSource?.kind, 'image');
    assert.equal(fixture.job.video_url, video);
    assert.equal(fixture.output.storageUrl, video);
    assert.deepEqual(fixture.job.settings_snapshot, storedSettings);
    assert.deepEqual(fixture.output.metadata, storedEvidence);
    assert.equal(fixture.legacyRepairs, 0);

    fixture.viewer = null;
    assert.equal((await read()).status, 401);
    fixture.viewer = 'other-owner';
    assert.equal((await read()).status, 404);
    fixture.viewer = owner;
    fixture.output = { ...output, status: 'deleted' };
    assert.equal((await read()).status, 404);
    fixture.output = { ...output, metadata: { ...providerEvidence, externalImport: { videoAssetId: frame.assetId } } };
    assert.equal((await read()).status, 404);
    fixture.output = { ...output, url: ownedUrl(owner, 'replacement.mp4'), storageUrl: null };
    assert.equal((await read()).status, 404);
    fixture.output = { ...output, thumbUrl: ownedUrl('other-owner', 'foreign.jpg') };
    assert.equal((await read()).status, 404);
    const foreign = ownedUrl('other-owner', 'foreign.mp4');
    fixture.job = { ...job, video_url: foreign };
    fixture.output = { ...output, url: foreign, storageUrl: foreign };
    assert.equal((await read()).status, 404);

    fixture.job = { ...job, settings_snapshot: { ...settings, origin: 'application', externalImport: providerEvidence.externalImport } };
    fixture.output = output;
    const ordinary = await read();
    assert.equal(ordinary.status, 200);
    assert.equal((await ordinary.json()).videoUrl, video);
    assert.equal(fixture.legacyRepairs, 0, 'private native jobs do not use the legacy public repair');

    const publicMaster = 'https://media.example/model-examples/legacy.mp4';
    fixture.job = { ...job, video_url: publicMaster };
    fixture.output = { ...output, url: publicMaster, storageUrl: publicMaster };
    const legacy = await read();
    assert.equal(legacy.status, 200);
    assert.equal((await legacy.json()).videoUrl, publicMaster);
    assert.equal(fixture.legacyRepairs, 0);

    fixture.job = { ...fixture.job, visibility: 'public' };
    assert.equal((await read()).status, 200);
    assert.equal(fixture.legacyRepairs, 1, 'the public legacy job still uses the historical repair');
  } finally { delete globals.__falVideoDetail; }
});
