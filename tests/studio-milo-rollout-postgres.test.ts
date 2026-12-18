import test from 'node:test';
import assert from 'node:assert/strict';
import {studioTaskFixture} from './helpers/studio-task-fixture';
import {claimImageTurn} from '../frontend/src/server/studio/image-conversation-repository';
import {createStudioTaskService} from '../frontend/src/server/studio/tasks/service';
import {studioConversationTrialEnabled} from '../frontend/src/server/studio/conversation-trial';

test('all Studio members can target their own edit, with no duplicate reservation or access to another project',async t=>{
  assert.equal(process.env.DATABASE_URL,undefined,'Disposable Studio test only');
  const env=process.env;
  const f=await studioTaskFixture(t);
  const a=await f.actor(),b=await f.actor(),c=await f.actor();
  const service=(actor:typeof a)=>createStudioTaskService(actor,{enabled:true,assistancePolicy:f.policy});
  const first=service(a),second=service(b);
  const focused=()=>({
    ...f.input('standard','Que proposes-tu pour ce son ?'),
    timelineFocus:{sequenceId:'main',clipId:'music',kind:'audio' as const,position:2,startFrame:0,fps:30,revision:7},
  });
  const queued=async()=>Number((await f.pool.query('SELECT count(*) FROM studio_tasks')).rows[0].count);
  const calls=async()=>Number((await f.pool.query('SELECT count(*) FROM studio_assistance_calls')).rows[0].count);
  const disabled={code:'ENGINE_UNAVAILABLE'};
  try{
    process.env={...env,VERCEL_ENV:'production',STUDIO_MILO_TRIAL:'true',STUDIO_MILO_ROLLOUT_IDS:a.userId};
    assert.equal(studioConversationTrialEnabled(a.userId),true);
    assert.equal(studioConversationTrialEnabled(b.userId),false);
    await assert.rejects(second.enqueue(focused()),disabled);
    await assert.rejects(claimImageTurn(b,focused()),disabled);
    await assert.rejects(second.enqueue({...focused(),trialView:true}));
    assert.equal(await queued(),0);
    assert.equal(Number((await f.pool.query('SELECT count(*) FROM studio_image_turns')).rows[0].count),0);
    assert.equal(await calls(),0);

    delete process.env.STUDIO_MILO_ROLLOUT_IDS;
    delete process.env.STUDIO_MILO_TRIAL;
    assert.equal(studioConversationTrialEnabled(a.userId),true);
    assert.equal(studioConversationTrialEnabled(b.userId),true);
    await assert.rejects(service({...b,projectId:a.projectId}).enqueue(focused()),{code:'REFERENCE_INVALID'});
    assert.equal(await queued(),0);
    const accepted=focused();
    await first.enqueue(accepted);
    await first.enqueue(accepted);
    assert.equal(await queued(),1);
    const another=focused();
    await second.enqueue(another);
    await second.enqueue(another);
    assert.equal(await queued(),2);
    process.env.STUDIO_MILO_TRIAL='false';
    await assert.rejects(service(c).enqueue(focused()),disabled);
    await assert.rejects(claimImageTurn(c,focused()),disabled);
    assert.equal(await queued(),2);
    await service(c).enqueue(f.input('standard','Écris un prompt pour ces photos.'));
    assert.equal(await queued(),3);
    assert.equal(await calls(),0);
    const input=await f.pool.query('SELECT input_json FROM studio_tasks WHERE user_id=$1',[a.userId]);
    assert.deepEqual(input.rows[0].input_json.timelineFocus,accepted.timelineFocus);
  }finally{process.env=env;}
});
