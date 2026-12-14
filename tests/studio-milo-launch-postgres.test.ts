import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {studioTaskFixture} from './helpers/studio-task-fixture';
import {query,withDbTransaction} from '../frontend/src/lib/db';
import {launchBudget,checkLaunchMedia,settleLaunchHold} from '../frontend/src/server/studio/milo-launch';
import {miloLaunchWindow,studioAssistancePolicy} from '../frontend/src/server/studio/assistance-policy';
import {createStudioTaskService} from '../frontend/src/server/studio/tasks/service';
import {chooseStudioAssistance,openStudioAssistanceTurn,readStudioAssistanceStatus,reserveStudioAssistanceCall,settleStudioAssistanceCall} from '../frontend/src/server/studio/assistance-ledger';
import {sendPromptAssistance} from './helpers/prompt-assistance-service';
import {MILO_ASTRA,MILO_LAUNCH_VERSION,STUDIO_ASSISTANCE_CREDIT_TARIFF} from '../frontend/src/lib/studio/assistance-contract';

const migration=(name:string)=>readFileSync('neon/migrations/'+name+'.sql','utf8');
const launch={startedAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+86400000).toISOString()};
const evidence=(model:string,input=1000,output=1000)=>({id:randomUUID(),model,service_tier:'default',usage:{
  input_tokens:input,input_tokens_details:{cached_tokens:0,cache_write_tokens:0},output_tokens:output,
}});
test('launch is opt-in for exactly 30 UTC days and rejects broken or excessive holds',()=>{
  const env={MILO_LAUNCH_APPROVED:MILO_LAUNCH_VERSION,MILO_LAUNCH_START_UTC:'2026-12-15T00:00:00Z'};
  const start=Date.parse(env.MILO_LAUNCH_START_UTC);
  assert.equal(studioAssistancePolicy(env).launch,undefined);
  assert.equal(miloLaunchWindow({...env,MILO_LAUNCH_APPROVED:'true'},start),undefined);
  assert.equal(miloLaunchWindow({...env,MILO_LAUNCH_START_UTC:'2026-02-31T00:00:00Z'},Date.parse('2026-03-05T00:00:00Z')),undefined);
  assert.equal(miloLaunchWindow(env,start-1),undefined);
  assert.equal(miloLaunchWindow(env,start)?.endsAt,'2027-01-14T00:00:00.000Z');
  assert.equal(miloLaunchWindow(env,start+30*86400000),undefined);
  assert.throws(()=>settleLaunchHold(null,0,1));
  const hold={includedCents:2,quotedCents:12,ceilingCents:25,giftCents:13};
  assert.throws(()=>settleLaunchHold({launch:{...hold,giftCents:14}},12,1));
  assert.equal(settleLaunchHold({launch:hold},12,6).chargedCents,2);
  assert.equal(settleLaunchHold({launch:hold},12,40).chargedCents,12);
});

test('concurrent admission respects the shared media and chat cap and an expired offer cannot dispatch',async t=>{
  const f=await studioTaskFixture(t),actor=await f.actor(),policy={...f.policy,launch};
  for(const name of ['64_studio_media_analysis','111_milo_launch','111_milo_launch'])await f.pool.query(migration(name));
  const first=randomUUID(),second=randomUUID();
  for(const id of [first,second])await openStudioAssistanceTurn(actor,id,policy);
  const hold=(requestId:string,chosen=policy as typeof f.policy)=>reserveStudioAssistanceCall({...actor,requestId,leaseId:randomUUID(),index:0,inputTokens:11200,outputTokens:2200},chosen);
  await assert.rejects(hold(first,f.policy),/Milo offer|Milo launch|policy|launch pricing|Milo pricing/i);
  const media=randomUUID();
  await f.pool.query(`INSERT INTO studio_media_analysis_runs(id,user_id,project_id,request_key,request_hash,request_json,source_fingerprint,policy_json,quote_json,state,reserved_supplier_nano_usd,expires_at,confirmed_at)
    VALUES($1,$2,$2,'test','test','{}','test','{}','{}','queued',59800000000,now()+interval '5 minutes',now())`,[media,actor.userId]);
  await f.pool.query("INSERT INTO studio_analysis_credit_funding(call_id,campaign_id,quoted_cents,reserved_sponsored_nano_usd) SELECT $1,id,0,59800000000 FROM studio_assistance_campaigns LIMIT 1",[media]);
  assert.equal((await launchBudget({query},launch)).alert,true);
  const results=await Promise.allSettled([hold(first),hold(second)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await launchBudget({query},launch)).remainingNanoUsd,0);
  assert.equal((await readStudioAssistanceStatus(actor.userId,policy)).blockedReason,'campaign_exhausted');
  await assert.rejects(withDbTransaction(tx=>checkLaunchMedia(tx,launch,1)),/temporarily unavailable/);
});
test('launch grants are separate, replays frozen, Astra provider and customer caps independent',async t=>{
  const f=await studioTaskFixture(t),actor=await f.actor(),policy={...f.policy,launch};
  const existing=await f.actor();
  const old=await openStudioAssistanceTurn(existing,randomUUID(),f.policy);
  assert.equal(old.model,'gpt-6.1-sol');
  await assert.rejects(readStudioAssistanceStatus(actor.userId,policy),/accounting is not installed/);
  await f.pool.query(migration('111_milo_launch'));
  const status=()=>readStudioAssistanceStatus(actor.userId,policy);
  assert.equal((await status()).selectedModel,'gpt-6.1-terra');
  assert.equal((await status()).credits?.included.remaining,3000);
  assert.equal((await readStudioAssistanceStatus(existing.userId,policy)).selectedModel,'gpt-6.1-sol');
  assert.equal((await f.pool.query("SELECT count(*)::int n FROM studio_assistance_credit_lots WHERE kind='launch'")).rows[0].n,0);
  const input=f.input(),requestId=input.requestId,leaseId=randomUUID();
  await createStudioTaskService(actor,{enabled:true,assistancePolicy:policy}).enqueue(input);
  const route=await openStudioAssistanceTurn(actor,requestId,policy);
  assert.equal(route.tariff_snapshot?.runtime?.version,MILO_LAUNCH_VERSION);
  assert.equal(route.tariff_snapshot?.runtime?.reasoning,'medium');
  await f.pool.query("UPDATE studio_tasks SET state='running',worker_id=$2,lease_expires_at=now()+interval '3 minutes',deadline_at=now()+interval '5 minutes' WHERE request_id=$1",[requestId,leaseId]);
  let expected=3000;
  for(const [index,output,charge] of [[0,1000,40],[1,1000,50],[2,6000,160],[3,1000,0]]){
    const call=await reserveStudioAssistanceCall({...actor,requestId,leaseId,index,inputTokens:25000,outputTokens:6000},policy);
    assert.equal(call.model,MILO_ASTRA);
    assert.equal(Number(call.reserved_nano_usd),490000000);
    assert.equal((await status()).credits?.included.reserved,expected-2750);
    const response=evidence(MILO_ASTRA,1000,output);
    for(let i=0;i<2;i++)assert.equal(await settleStudioAssistanceCall(call.id,actor.userId,response),true);
    expected-=charge;
    assert.equal((await status()).credits?.included.remaining,expected);
  }
  assert.equal(expected,2750);
  await f.pool.query("UPDATE studio_assistance_credit_lots SET consumed_credits=total_credits WHERE user_id=$1",[actor.userId]);
  await f.pool.query("INSERT INTO app_receipts(user_id,type,amount_cents,currency) VALUES($1,'topup',1000,'USD')",[actor.userId]);
  const pack={action:'purchase_pack' as const,tariffVersion:(await status()).tariff.version,amountCents:200 as const,purchaseKey:randomUUID(),expectedRevision:0};
  await assert.rejects(chooseStudioAssistance(actor.userId,{...pack,tariffVersion:STUDIO_ASSISTANCE_CREDIT_TARIFF.version},policy),/tariff/);
  await chooseStudioAssistance(actor.userId,pack,policy);
  await chooseStudioAssistance(actor.userId,pack,policy);
  assert.equal((await status()).credits?.purchased.total,2000);
  assert.equal((await readStudioAssistanceStatus(actor.userId,f.policy)).paid.enabled,false);
  const run=async()=>{
    const requestId=randomUUID();
    await openStudioAssistanceTurn(actor,requestId,policy);
    const call=await reserveStudioAssistanceCall({...actor,requestId,leaseId:randomUUID(),index:0,inputTokens:25000,outputTokens:2200},policy);
    assert.equal(await settleStudioAssistanceCall(call.id,actor.userId,evidence(MILO_ASTRA,25000,2000)),true);
  };
  for(let i=0;i<20;i++)await run();
  assert.equal((await status()).credits?.purchased.remaining,2000);
  assert.equal((await status()).launch?.giftAvailable,false);
  await run();
  assert.equal((await status()).credits?.purchased.remaining,1750);
  await chooseStudioAssistance(actor.userId,{action:'disable_paid',expectedRevision:1},policy);
  await assert.rejects(run(),/available Milo credits/);
  assert.equal((await f.pool.query("SELECT count(*)::int n FROM studio_assistance_credit_lots WHERE kind='launch' AND user_id=$1",[actor.userId])).rows[0].n,1);
});
test('Create worker counts and dispatches the same request, retains a prior selection and uses sponsored Terra on Lite',async t=>{
  const f=await studioTaskFixture(t),actor=await f.actor(),policy={...f.policy,launch};
  for(const name of ['85_prompt_assistance','87_milo_runtime_bounds','92_milo_reply_workers','93_milo_output_credit_refunds','96_milo_lite_output_allowance','111_milo_launch'])await f.pool.query(migration(name));
  let revision=0,calls=0;
  for(const [action,provider,effort] of [['select_sol',MILO_ASTRA,'high'],['select_luna','gpt-6.1-terra','high'],['select_terra',MILO_ASTRA,'medium']] as const){
    const status=await chooseStudioAssistance(actor.userId,{action,expectedRevision:revision++},policy);
    const input={sessionId:randomUUID(),requestId:randomUUID(),draftRevision:1,locale:'fr' as const,message:'Garde la lumière du matin.',draft:{surface:'video' as const,engineId:'seedance-2-5',mode:'t2v' as const,target:'prompt' as const,text:'A dancer.',settings:{durationSec:5},references:[]}};
    let counted:unknown;
    const context={...input.draft,model:{id:'seedance-2-5',label:'Seedance'},maxChars:20000,capabilities:{},guide:{},referencePerception:'metadata_only'};
    const deps={policy,buildContext:async()=>context as never,count:async(params:unknown)=>{counted=params;return 16000;},
      create:async(params:{model?:string|null;reasoning?:{effort?:string|null}|null})=>{
        calls++;assert.deepEqual(params,counted);assert.equal(params.model,provider);assert.equal(params.reasoning?.effort,effort);
        return {...evidence(provider),status:'completed',output:[],output_text:JSON.stringify({kind:'conversation',reply:'Garde la lumière du matin.',text:null,analysisRequest:null})} as never;
      }};
    for(let n=0;n<2;n++)assert.equal((await sendPromptAssistance(actor.userId,input,deps)).state,'complete');
    assert.equal(calls,revision);
    const after=await readStudioAssistanceStatus(actor.userId,policy);
    assert.equal(status.credits!.included.remaining-after.credits!.included.remaining,provider===MILO_ASTRA?40:0);
  }
  await chooseStudioAssistance(actor.userId,{action:'select_luna',expectedRevision:revision},policy);
  for(let i=0;i<11;i++){
    const requestId=randomUUID();
    for(let n=0;n<2;n++){
      const route=(await openStudioAssistanceTurn(actor,requestId,policy)).tariff_snapshot?.runtime;
      assert.equal(route?.version===MILO_LAUNCH_VERSION&&route.provider,i<10?'gpt-6.1-terra':'gpt-6-luna');
    }
  }
});
