import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('Audio history restores a renewable original for playback, Milo and a new line in the same account', {timeout: 90000}, async t => {
  const pg = await startDisposablePostgres('audio-voice-history');
  const base = 'https://voice-history.s3.us-east-1.amazonaws.com';
  const env = {
    DATABASE_URL:pg.databaseUrl, S3_PUBLIC_BASE_URL:base, S3_BUCKET:'voice-history', S3_REGION:'us-east-1',
    S3_ACCESS_KEY_ID:'fixture-access', S3_SECRET_ACCESS_KEY:'fixture-secret',
  };
  const saved = new Map(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env,env);
  const db = await import('../frontend/src/lib/db');
  t.after(async () => {
    await db.getDb().end();
    for (const [k,v] of saved) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    await pg.cleanup();
  });
  const schema = await import('../frontend/src/lib/schema');
  await schema.ensureAssetSchema();
  await schema.ensureMediaLibrarySchema();
  const { withJobDetailReadAccess } = await import('../frontend/app/api/jobs/_lib/jobs-detail-media');
  const { renewLibraryMediaReadAccess } = await import('../frontend/server/media-library/exact-read-access');
  const { audioCreationReusePatch } = await import('../frontend/app/(core)/(workspace)/app/audio/_lib/audio-creation-reuse');
  const { buildAudioCreationRequest, newAudioDraft, serializeAudioReference, isAudioDraftReady } = await import('../frontend/src/lib/audio-creation');
  const { audioAssistanceContext } = await import('../frontend/src/lib/prompt-assistance/client-context');
  const url = base+'/media-assets/alice/speech.wav';
  const assetId = 'ma_'+'a'.repeat(32);
  const snapshot = { pack:'voice_only', voiceModel:'seed-1.5', voiceMode:'clone', script:'Turn right.', refs:{ voiceSampleUrl:url } };
  await pg.pool.query(`CREATE TABLE app_jobs(job_id text PRIMARY KEY, user_id text, hidden boolean DEFAULT false,
    surface text, status text, settings_snapshot jsonb)`);
  await pg.pool.query("INSERT INTO app_jobs VALUES('take','alice',false,'audio','completed',$1)",[snapshot]);
  await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,source,metadata)
    VALUES('sample',$1,'alice','audio',$2,'upload','{}')`,[assetId,url]);
  const detail = async (owner = 'alice', voiceSampleUrl = url) => withJobDetailReadAccess(owner,{
    surface:'audio', status:'completed', jobId:'take', settingsSnapshot:{...snapshot,refs:{voiceSampleUrl}},
  } as never);
  const original = JSON.stringify(snapshot);
  const result = await detail();
  const access = result.voiceSampleAccess;
  assert.ok(access?.readAccessRef);
  assert.deepEqual(access.readAccessRef,{type:'asset',kind:'audio',assetId});
  assert.equal(access.readAccessOwnerId,'alice');
  assert.equal(access.accessUrl,undefined,'the job read does not need to issue a storage grant');
  assert.equal(JSON.stringify(result.settingsSnapshot),original);
  const grant = await renewLibraryMediaReadAccess('alice',access.readAccessRef,access.readAccessRevision);
  assert.equal(new URL(grant.accessUrl!).pathname, new URL(url).pathname);
  assert.ok(new URL(grant.accessUrl!).searchParams.has('X-Amz-Signature'));
  const current = newAudioDraft('voice');
  const next = {...current,...audioCreationReusePatch(snapshot,current,'Original',access)};
  const request = buildAudioCreationRequest('voice',next,'en');
  assert.equal(request.voiceSampleUrl,url);
  const milo = audioAssistanceContext('voice',next,'script');
  assert.deepEqual(milo.references[0].ref,access.readAccessRef);
  assert.doesNotMatch(JSON.stringify(milo),/https|speech.wav|X-Amz/);
  const persisted = serializeAudioReference({...next.reference!,...grant});
  assert.deepEqual(persisted?.readAccessRef,access.readAccessRef);
  assert.doesNotMatch(JSON.stringify(persisted),/X-Amz|accessUrl|ExpiresAt/);
  assert.equal((await detail('bob')).voiceSampleAccess,null);
  assert.equal((await detail('alice',base+'/media-assets/alice/replaced.wav')).voiceSampleAccess,null);
  await pg.pool.query("UPDATE app_jobs SET hidden=true WHERE job_id='take'");
  assert.equal((await detail()).voiceSampleAccess,null);
  await pg.pool.query("UPDATE app_jobs SET hidden=false WHERE job_id='take'");
  await pg.pool.query("INSERT INTO user_assets(asset_id,user_id,url,mime_type,source,metadata) VALUES('early','alice',$1,'audio/wav','upload','{}')",[url]);
  await pg.pool.query("UPDATE media_assets SET deleted_at=now() WHERE id='sample'");
  const lost = await detail();
  assert.equal(lost.voiceSampleAccess,null,'a legacy mirror must not revive a deleted sample');
  await assert.rejects(renewLibraryMediaReadAccess('alice',access.readAccessRef,access.readAccessRevision),/SOURCE_UNAVAILABLE/);
  const pending = {...next,...audioCreationReusePatch(snapshot,next,'Original',lost.voiceSampleAccess)};
  assert.equal(isAudioDraftReady('voice',pending),false);
  assert.equal(pending.reference,null,'a stale client copy cannot override an unavailable original');
  await pg.pool.query("DELETE FROM media_assets WHERE id='sample'");
  const legacy = (await detail()).voiceSampleAccess;
  assert.deepEqual(legacy?.readAccessRef,{type:'legacy',kind:'audio',assetId:'early'});
  const early = {...current,...audioCreationReusePatch(snapshot,current,'Original',legacy)};
  const direction = audioAssistanceContext('voice',early,'script');
  assert.equal(direction.settings.hasVoiceSample,true);
  assert.deepEqual(direction.references,[]);
  assert.doesNotMatch(JSON.stringify(direction),/https|speech.wav|X-Amz|early/);
  const generated = base+'/renders/alice/speech.mp3';
  await pg.pool.query("INSERT INTO app_jobs VALUES('original','alice',false,'audio','completed','{}')");
  await pg.pool.query(`INSERT INTO job_outputs(id,job_id,user_id,kind,url,position)
    VALUES('spoken','original','alice','audio',$1,0)`,[generated]);
  await pg.pool.query("UPDATE app_jobs SET settings_snapshot=$1 WHERE job_id='take'",[{...snapshot,refs:{voiceSampleUrl:generated}}]);
  assert.deepEqual((await detail('alice',generated)).voiceSampleAccess?.readAccessRef,
    {type:'job-output',kind:'audio',jobId:'original',outputId:'spoken'});
  await pg.pool.query("UPDATE app_jobs SET hidden=true WHERE job_id='original'");
  assert.equal((await detail('alice',generated)).voiceSampleAccess,null);
});
