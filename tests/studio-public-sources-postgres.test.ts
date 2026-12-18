import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {studioTaskFixture} from './helpers/studio-task-fixture';
import {createStudioTaskService} from '../frontend/src/server/studio/tasks/service';
import {runStudioTaskWorkerOnce} from '../frontend/src/server/studio/tasks/worker';
import {chooseStudioAssistance,openStudioAssistanceTurn,readStudioAssistanceStatus} from '../frontend/src/server/studio/assistance-ledger';
import {loadMiloCosts} from '../frontend/server/admin-assistant-review/milo-costs';
import {claimImageTurn} from '../frontend/src/server/studio/image-conversation-repository';
import type {ImageGenerationFactory} from '../frontend/src/server/studio/image-conversation-service';
import {readSubmittedSource} from '../frontend/src/server/studio/public-sources/service';
import type {SourceReader} from '../frontend/src/server/studio/public-sources/types';
import {loadMiloSources} from '../frontend/server/admin-assistant-review/milo-sources';
import {saveSourceSetting} from '../frontend/server/admin-assistant-review/source-settings';
import {ADMIN_EXCLUDED_USER_IDS} from '../frontend/lib/admin/exclusions';

const migration=readFileSync('neon/migrations/112_studio_public_sources.sql','utf8');
const message='Regarde cette vidéo https://youtu.be/kC8Wne5pxxA et propose une idée de film.';
const notes={summary:'A motorcycle crosses a busy market',start:0,audio:true,links:[{title:'YouTube',url:'https://www.youtube.com/watch?v=kC8Wne5pxxA'}]};
const receipt={model:'gemini-3.1-flash-lite',requestId:'private-id',input:7591,output:424,video:5346,audio:2026,min:3040250,max:3040250};
const generationFactory=(()=>({resolveReferences:async()=>[],walletSummary:async()=>({balanceCents:0,currency:'USD'}),catalog:async()=>[],getQuote:async()=>null})) as unknown as ImageGenerationFactory;

test('Studio queue sends a single isolated observation to the metered director, never into a quote',async t=>{
  const f=await studioTaskFixture(t),actor=await f.actor();
  await f.pool.query(migration);
  const service=createStudioTaskService(actor,{enabled:true,assistancePolicy:f.policy});
  const input=f.input('standard',message);
  await service.enqueue(input);
  let sources=0,replies=0;
  let observedInput='',toolCount=-1,claimed='';
  const sourceReader:SourceReader=async source=>{
    sources++;
    claimed=(await f.pool.query('SELECT state FROM studio_source_reads')).rows[0]?.state;
    return source.kind==='youtube'?{notes,receipt}:{issue:'unavailable',receipt:{}};
  };
  const worker={enabled:true,assistancePolicy:f.policy,serviceOptions:{
    sourceReader,generationFactory,countInputTokens:async()=>100,
    createActionResponse:async (params:any)=>{
      replies++; observedInput=JSON.stringify(params.input); toolCount=params.tools.length;
      return {id:'resp_worker',model:params.model,status:'completed' as const,service_tier:'default',
        usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:50},
        output_text:JSON.stringify({reply:'Le marché défile. [fausse source](https://spam.net/x)',nextStepOffer:'On crée un storyboard ?'}),output:[]};
    },
  }};
  assert.equal(sources,0);
  assert.equal(await runStudioTaskWorkerOnce(worker),true);
  const task=await service.read(input.requestId);
  assert.equal(task.state,'completed',JSON.stringify(task));
  assert.equal(sources,1); assert.equal(claimed,'reading'); assert.equal(replies,1);
  assert.match(observedInput,/A motorcycle crosses/);
  assert.doesNotMatch(observedInput,/Current project facts|private-id/);
  assert.equal(toolCount,0);
  const draft=(await f.pool.query('SELECT draft_json FROM studio_image_turns')).rows[0].draft_json;
  assert.match(draft.reply,/Le marché défile/);
  assert.match(draft.reply,/youtube\.com\/watch/);
  assert.doesNotMatch(draft.reply,/spam.net/);
  assert.equal(draft.image,null);
  assert.equal((await f.pool.query('SELECT state FROM studio_assistance_calls')).rows[0]?.state,'settled');
  assert.equal((await f.pool.query('SELECT max_nano_usd FROM studio_source_reads')).rows[0]?.max_nano_usd,'3040250');
  await service.enqueue(input);
  assert.equal(await runStudioTaskWorkerOnce(worker),false);
  assert.equal(sources,1);
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM studio_assistance_calls')).rows[0].n,1);
});

test('launch rates keep source costs separate from chat and source access follows the selected level',async t=>{
  const f=await studioTaskFixture(t),actor=await f.actor();
  const launch={startedAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+86400000).toISOString()};
  const policy={...f.policy,launch};
  for(const name of ['64_studio_media_analysis','111_milo_launch']) {
    await f.pool.query(readFileSync('neon/migrations/'+name+'.sql','utf8'));
  }
  await f.pool.query(migration);
  const service=createStudioTaskService(actor,{enabled:true,assistancePolicy:policy});
  const reads:string[]=[],providers:string[]=[];
  const sourceReader:SourceReader=async source=>{
    reads.push(source.kind);
    if(source.kind==='youtube')return {notes,receipt};
    return {
      notes:{summary:'Studio can create videos from images.',links:[{title:'Studio',url:'https://maxvideoai.com/studio'}]},
      receipt:source.kind==='page'?{min:0,max:0}:{model:'gpt-6.1-terra',input:12445,output:276,
        cacheWrites:4411,min:24927750,max:24927750,searches:1},
    };
  };
  const worker={enabled:true,assistancePolicy:policy,serviceOptions:{
    sourceReader,generationFactory,countInputTokens:async()=>100,
    createActionResponse:async(params:{model:string})=>{
      providers.push(params.model);
      return {id:'resp_'+randomUUID(),model:params.model,status:'completed' as const,service_tier:'default',
        usage:{input_tokens:100,input_tokens_details:{cached_tokens:0,cache_write_tokens:0},output_tokens:50},
        output_text:JSON.stringify({reply:'Une idée de film.',nextStepOffer:null}),output:[]};
    },
  }};
  const status=()=>readStudioAssistanceStatus(actor.userId,policy);
  const initial=await status();
  assert.equal(initial.selectedModel,'gpt-6.1-terra');
  const web='Cherche sur le web trois tendances de pub UGC.';
  for(const [action,question] of [[null,message],['select_sol',web],
    ['select_luna','À partir de https://maxvideoai.com/studio, trouve une idée de pub.'],[null,message],[null,web]] as const) {
    if(action)await chooseStudioAssistance(actor.userId,{action,expectedRevision:(await status()).revision},policy);
    const input=f.input('standard',question);
    await service.enqueue(input);
    assert.equal(await runStudioTaskWorkerOnce(worker),true);
    assert.equal((await service.read(input.requestId)).state,'completed');
    await service.enqueue(input);
    assert.equal(await runStudioTaskWorkerOnce(worker),false);
  }
  // Lite can receive a Terra chat response without acquiring Standard source access.
  assert.deepEqual(reads,['youtube','search','page']);
  assert.deepEqual(providers,['gpt-6.3-astra','gpt-6.3-astra','gpt-6.1-terra']);
  const extra=await loadMiloSources(launch.startedAt,launch.endsAt);
  const chat=await loadMiloCosts(launch.startedAt,launch.endsAt);
  assert.ok(extra&&chat);
  assert.equal(extra.clients.ok,3);
  assert.equal(extra.clients.searches,1);
  assert.equal(Math.round(extra.clients.maxUsd*1e9),27968000);
  assert.equal(chat.total.priced,3);
  assert.equal(Math.round(chat.total.maxUsd*1e9),5950000);
  // Each synthetic reply is below the cent threshold. Source fees cannot consume credits.
  const final=await status();
  assert.equal(final.credits?.included.remaining,initial.credits?.included.remaining);
  assert.equal(final.credits?.purchased.remaining,initial.credits?.purchased.remaining);
});

test('one claim survives a parallel retry, stale worker, disabled source, missing migration and uncertain completion',async t=>{
  const f=await studioTaskFixture(t);
  async function request(){
    const actor=await f.actor();
    const {turn}=await claimImageTurn(actor,{requestId:randomUUID(),message,references:[]});
    const {model}=await openStudioAssistanceTurn(actor,turn.request_id,f.policy);
    return {actor,turn,model,message};
  }
  let reads=0;
  const reader:SourceReader=async()=>{reads++;return {notes,receipt};};
  const a=await request();
  assert.deepEqual(await readSubmittedSource(a,reader),{issue:'unavailable'});
  await f.pool.query(migration);
  const b=await request();
  assert.deepEqual(await readSubmittedSource({...b,message:'Tu peux regarder une vidéo YouTube ?'},reader),{help:'youtube'});
  assert.deepEqual(await readSubmittedSource({...b,replayOnly:true},reader),{issue:'unavailable'});
  assert.deepEqual(await readSubmittedSource({...b,model:'gpt-6-luna'},reader),{issue:'lite'});
  await readSubmittedSource({...b,turn:{...b.turn,lease_id:randomUUID()}},reader);
  assert.equal(reads,0);
  const results=await Promise.all([readSubmittedSource(a,reader),readSubmittedSource(a,reader)]);
  assert.ok(results.some(result=>result && 'notes' in result));
  assert.equal(reads,1);
  assert.deepEqual(await readSubmittedSource({...a,replayOnly:true},reader),{kind:'youtube',notes});
  assert.deepEqual(await readSubmittedSource({...a,message:'https://youtu.be/0123456789x'},reader),{issue:'unavailable'});
  assert.deepEqual(await readSubmittedSource({...a,actor:b.actor,replayOnly:true},reader),{issue:'unavailable'});
  const stopped={kind:'youtube' as const,enabled:false,revision:0};
  assert.deepEqual(await saveSourceSetting('operator',stopped),{...stopped,revision:1});
  assert.equal(await saveSourceSetting('other',{...stopped,enabled:true}),null);
  await f.pool.query(migration);
  assert.deepEqual(await readSubmittedSource(b,reader),{issue:'unavailable'});
  assert.equal(reads,1);
  assert.deepEqual(await saveSourceSetting('operator',{...stopped,enabled:true,revision:1}),{...stopped,enabled:true,revision:2});
  const unknown=await readSubmittedSource(b,async()=>{throw new Error('dropped after dispatch');});
  assert.deepEqual(unknown,{issue:'upstream'});
  assert.deepEqual(await readSubmittedSource(b,reader),{issue:'unavailable'});
  assert.equal(reads,1);
  const rows=(await f.pool.query('SELECT state,max_nano_usd FROM studio_source_reads ORDER BY created_at')).rows;
  assert.deepEqual(rows,[{state:'ok',max_nano_usd:'3040250'},{state:'unknown',max_nano_usd:null}]);
});

test('Madrid day boundaries, admin, invoice uncertainty and priced failures reconcile without customer data',async t=>{
  const f=await studioTaskFixture(t);
  const from='2026-12-01T23:00:00Z',to='2026-12-03T23:00:00Z';
  assert.equal(await loadMiloSources(from,to),null);
  await f.pool.query(migration);
  for(const [who,kind,state,at,amount] of [
    ['client','search','failed',from,24927750],['client','youtube','ok','2026-12-02T22:59Z',3040250],
    ['client','page','ok','2026-12-02T23:01Z',0],['client','search','reading','2026-12-02T23:02Z',null],
    ['client','youtube','unknown','2026-12-02T23:03Z',null],[ADMIN_EXCLUDED_USER_IDS[0],'youtube','ok',from,123000000],
    ['client','search','failed',to,200000000],['client','search','failed','2026-12-01T22:59Z',200000000],
  ] as const){
    const provider={search:'openai',page:'site',youtube:'google'}[kind],id=randomUUID();
    await f.pool.query(`INSERT INTO studio_source_reads
      (user_id,project_id,request_id,segment_id,kind,provider,fingerprint,state,created_at,finished_at,
        min_nano_usd,max_nano_usd,notes,search_calls,video_tokens,audio_tokens,provider_request_id)
      VALUES($1,'private project',$2,$2,$3,$4,repeat('a',64),$5,$6,$7,$8,$8,$9,$10,$11,$12,'private-id')`,
    [who,id,kind,provider,state,at,state==='reading'?null:at,amount,state==='ok'?notes:null,kind==='search'&&amount?1:0,
      kind==='youtube'&&amount?5346:0,kind==='youtube'&&amount?2026:0]);
  }
  const metrics=await loadMiloSources(from,to);
  assert.ok(metrics);
  assert.equal(metrics.clients.reads,5);
  assert.equal(metrics.clients.ok,2);assert.equal(metrics.clients.failed,1);
  assert.equal(metrics.clients.unknown,2);assert.equal(metrics.clients.unpriced,2);assert.equal(metrics.clients.priced,3);
  assert.equal(metrics.clients.searches,1);assert.equal(metrics.clients.video,5346);assert.equal(metrics.clients.audio,2026);
  assert.equal(Math.round(metrics.clients.maxUsd*1e9),27968000);
  assert.equal(metrics.admin.reads,1);assert.equal(metrics.admin.minUsd,0.123);
  assert.deepEqual(metrics.days.map(r=>[r.day,r.reads]),[['2026-12-03',3],['2026-12-02',2]]);
  assert.doesNotMatch(JSON.stringify(metrics),/private project|private-id|motorcycle|watch\?v|user_id/);
})
