import {acceptReferenceRights} from '../frontend/server/reference-rights';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {getDb} from '../frontend/src/lib/db';
import {getFalEngineById} from '../frontend/src/config/falEngines';
import {createStudioImageGenerationService,createStudioVideoGenerationService} from '../frontend/src/server/studio/image-generation-service';
import {readStudioProjectMedia,validateStudioMediaRequest} from '../frontend/src/server/studio/conversation-media-generation';
import {resolveStudioMedia} from '../frontend/src/server/studio/media-resolver';
import {createStudioActionExecutor} from '../frontend/src/server/studio/conversation-actions';
import {createStudioConversationDirector} from '../frontend/src/server/studio/conversation-director';
import type {StudioActionRequest} from '../frontend/lib/studio/conversation-action-contract';
import {createPaidGenerationTestSchema,startDisposablePostgres} from './helpers/disposable-postgres';

const ownerFixtureId = '10000000-0000-4000-8000-000000000107';
const foreignFixtureId = '10000000-0000-4000-8000-000000000108';

test('old project outputs support exact pricing and a fresh extension quote after leaving the media list',async t=>{
  const pg=await startDisposablePostgres('studio-output-pricing');
  const previous=process.env.DATABASE_URL;process.env.DATABASE_URL=pg.databaseUrl;
  t.after(async()=>{await getDb().end();if(previous===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=previous;await pg.cleanup();});
  await createPaidGenerationTestSchema(pg.pool);
  await acceptReferenceRights(ownerFixtureId, 'en');
  await acceptReferenceRights(foreignFixtureId, 'en');
  await pg.pool.query(`CREATE TABLE studio_projects(id text PRIMARY KEY,user_id text,name text,deleted_at timestamptz,revision bigint);
    INSERT INTO studio_projects VALUES('project','${ownerFixtureId}','Film',NULL,0),('other','${ownerFixtureId}','Other',NULL,0);
    CREATE TABLE studio_conversation_memory(user_id text,project_id text,revision bigint,brief text,decisions jsonb);
    CREATE TABLE studio_image_turns(user_id text,project_id text,quote_id uuid,created_at timestamptz);
    CREATE TABLE job_outputs(id text PRIMARY KEY,job_id text,user_id text,status text,kind text,url text,mime_type text,width int,height int,size_bytes bigint,duration_sec double precision,metadata jsonb,created_at timestamptz DEFAULT clock_timestamp());
    CREATE TABLE media_assets(id text PRIMARY KEY,public_id text,user_id text,kind text,url text,mime_type text,status text,deleted_at timestamptz,metadata jsonb,source_job_id text,source_output_id text);
    INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,status) VALUES('original','${ownerFixtureId}','gpt-image-2','Image','completed');
    INSERT INTO job_outputs VALUES('output','original','${ownerFixtureId}','ready','image','https://cdn.maxvideoai.com/original.png','image/png',1024,1024,1024,NULL,'{}',clock_timestamp());
    INSERT INTO mcp_generation_quotes(quote_id,user_id,request_json,request_hash,catalog_revision,pricing_snapshot,price_cents,currency,funding_mode,state,job_id,expires_at,auth_origin,studio_project_id)
      VALUES('10000000-0000-4000-8000-000000000001','${ownerFixtureId}','{"schemaVersion":1,"surface":"image"}',repeat('a',64),'catalog','{}',1,'USD','wallet','prepared',NULL,now()+interval '45 minutes','studio-session','project');
    UPDATE mcp_generation_quotes SET state='claimed',job_id='original',claimed_at=clock_timestamp(),updated_at=clock_timestamp();
    UPDATE mcp_generation_quotes SET state='accepted';`);
  const actor={authMethod:'studio-session' as const,userId:ownerFixtureId,projectId:'project',clientId:null};
  const entry=getFalEngineById('gpt-image-2')!;
  const generation=createStudioImageGenerationService(actor,{enabled:true,prepareDependencies:{
    listPublicEngines:async()=>[{engine:entry.engine,surface:'image',publicModes:['i2i'],modeCaps:Object.fromEntries(entry.modes.map(mode=>[mode.mode,mode.ui]))}],
    resolveMembershipPricing:async()=>({tier:'member',source:'app_receipts_rolling_30d',spent30Cents:0,thresholdCents:0,discountPercent:0}),
    resolveRequestExecutability:()=>({executable:true,reason:'available'}),
    priceGeneration:async()=>({priceCents:123,currency:'USD',membershipTier:'member',pricingSnapshot:{totalCents:123,currency:'USD',membershipTier:'member'}}),
  }});
  const execute=createStudioActionExecutor(actor,{enabled:true,generation,prepareImage:async()=>{throw new Error('No quote during pricing.');}});
  const request={action:'pricing.read',surface:'image',mode:'i2i',modelId:entry.id,settings:[{name:'resolution',value:'1024x1024'},{name:'quality',value:'high'}],references:[{ref:{type:'job-output',jobId:'original',outputId:'output',kind:'image'},role:'reference',slot:null}],outputCount:1} as const;
  const result=await execute(request as never);
  assert.equal(result.ok,true,JSON.stringify(result));
  if(!result.ok||result.action!=='pricing.read')throw new Error('Expected an estimate');
  assert.equal(result.data.price.amountCents,123);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM media_assets')).rows[0].n,0);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM mcp_generation_quotes')).rows[0].n,1);
  const denied=await createStudioActionExecutor({...actor,projectId:'other'},{enabled:true,generation,prepareImage:async()=>{throw new Error('No quote.');}})(request as never);
  assert.equal(denied.ok,false);
  if(!denied.ok)assert.equal(denied.error.code,'REFERENCE_INVALID');
  await pg.pool.query(readFileSync('neon/migrations/53_studio_media_generation_scope.sql','utf8'));
  await pg.pool.query(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,status) VALUES('video-original','${ownerFixtureId}','wan-3','Wan','completed');
    INSERT INTO job_outputs VALUES('video-output','video-original','${ownerFixtureId}','ready','video','https://cdn.maxvideoai.com/original.mp4','video/mp4',1280,720,1024,5.104,'{"mediaFacts":{"source":"probe","durationSec":5.104,"width":1280,"height":720,"hasAudio":true}}',clock_timestamp());
    INSERT INTO mcp_generation_quotes(quote_id,user_id,request_json,request_hash,catalog_revision,pricing_snapshot,price_cents,currency,funding_mode,state,expires_at,auth_origin,studio_project_id)
      VALUES('10000000-0000-4000-8000-000000000002','${ownerFixtureId}','{"schemaVersion":1,"surface":"video"}',repeat('b',64),'catalog','{}',1,'USD','wallet','prepared',now()+interval '45 minutes','studio-session','project');
    UPDATE mcp_generation_quotes SET state='claimed',job_id='video-original',claimed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE state='prepared';
    UPDATE mcp_generation_quotes SET state='accepted' WHERE state='claimed';`);
  const wan=getFalEngineById('wan-3')!;
  // Put the original outside the ordinary media picker. Reuse must still verify its exact project, job and output.
  await pg.pool.query(`INSERT INTO job_outputs(id,job_id,user_id,status,kind,url)
    SELECT 'newer-'||i,'video-original','${ownerFixtureId}','ready','video','https://cdn.maxvideoai.com/newer.mp4'
    FROM generate_series(1,31) i`);
  assert.ok(!(await readStudioProjectMedia(actor)).some(item=>item.ref.type==='job-output' && item.ref.outputId==='video-output'));
  const source={type:'job-output' as const,jobId:'video-original',outputId:'video-output',kind:'video' as const};
  const savedId='ma_'+'e'.repeat(32);
  const original=await resolveStudioMedia(actor.userId,source);
  const video=createStudioVideoGenerationService(actor,{enabled:true,referenceDependencies:{
    resolveOwnedReferenceAsset:async (_actor,id)=>{
      assert.equal(id,savedId);
      return {assetId:id,role:'source',mediaKind:'video',durationSec:5.104,storageUrl:original.url,mimeType:'video/mp4',sizeBytes:1024,width:1280,height:720,originalName:'original.mp4'};
    },
    resolveMedia:async (_user,ref)=>({...original,ref}),
  },prepareDependencies:{
    getWalletSummary:async()=>({balanceCents:1000,currency:'USD'}),
    listPublicEngines:async()=>[{engine:wan.engine,surface:'video',publicModes:['extend'],modeCaps:Object.fromEntries(wan.modes.map(mode=>[mode.mode,mode.ui]))}],
    resolveMembershipPricing:async()=>({tier:'member',source:'app_receipts_rolling_30d',spent30Cents:0,thresholdCents:0,discountPercent:0}),
    resolveRequestExecutability:()=>({executable:true,reason:'available'}),
    priceGeneration:async(_request,tier,context)=>{
      assert.equal(context.resolvedReferences?.[0]?.durationSec,5.104);
      assert.equal(context.resolvedReferences?.[0]?.mediaKind,'video');
      assert.equal(context.resolvedReferences?.[0]?.slot,0);
      return {priceCents:65,currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:65,currency:'USD',membershipTier:tier}};
    },
  }});
  const videoExecute=createStudioActionExecutor(actor,{enabled:true,generation,mediaEnabled:true,factories:{video:()=>video} as never,prepareImage:async()=>{throw new Error('No quote.');}});
  const videoScenario={surface:'video',mode:'extend',settings:[{name:'durationSec',value:5},{name:'resolution',value:'480p'},{name:'aspectRatio',value:'16:9'}],references:[{ref:{type:'job-output',jobId:'video-original',outputId:'video-output',kind:'video'},role:'source',slot:null}],outputCount:1};
  const videoEstimate=await videoExecute({...videoScenario,action:'pricing.read',modelId:'wan-3'} as never);
  assert.equal(videoEstimate.ok,true,JSON.stringify(videoEstimate));
  const videoComparison=await videoExecute({...videoScenario,action:'pricing.compare',prompt:'Add five seconds',baselineModelId:null,candidateModelIds:['wan-3']} as never);
  assert.equal(videoComparison.ok,true,JSON.stringify(videoComparison));
  if(videoComparison.ok&&videoComparison.action==='pricing.compare')assert.equal(videoComparison.data.options[0]?.price.amountCents,65);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM media_assets')).rows[0].n,0);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS n FROM mcp_generation_quotes')).rows[0].n,2);
  const factories={video:()=>video};
  const action={...videoScenario,action:'video.prepare',modelId:'wan-3',reply:'Review the extension.',prompt:'Continue with a slow pan.',source:null,aspectRatio:'16:9'};
  const selection=await validateStudioMediaRequest(actor,action as never,{requestId:'10000000-0000-4000-8000-000000000099',message:'Extend my original video.',references:[]},factories as never,true,{
    saveOutput:async request=>{
      assert.equal(request.outputId,source.outputId);
      return {publicId:savedId,userId:actor.userId,kind:'video',sourceJobId:source.jobId,sourceOutputId:source.outputId,status:'ready',metadata:{originUrl:original.url}} as never;
    },
    resolveMedia:async (user,ref)=>ref.type==='job-output'?resolveStudioMedia(user,ref):({...original,ref}),
  });
  const newRequest=await selection.materialize();
  const freshQuote=await video.prepare(newRequest);
  assert.equal(freshQuote.price.amountCents,65);
  const stored=await pg.pool.query('SELECT state,request_json FROM mcp_generation_quotes WHERE quote_id=$1',[freshQuote.quoteId]);
  assert.equal(stored.rows[0].state,'prepared');
  assert.equal(stored.rows[0].request_json.references[0].assetId,savedId);
  assert.equal((await pg.pool.query("SELECT count(*)::int n FROM app_receipts WHERE type='charge'")).rows[0].n,0);
  await pg.pool.query("UPDATE app_jobs SET hidden=true WHERE job_id='video-original'");
  const hidden=await videoExecute({...videoScenario,action:'pricing.read',modelId:'wan-3'} as never);
  assert.equal(hidden.ok,false);if(!hidden.ok)assert.equal(hidden.error.code,'REFERENCE_INVALID');
});

test('price comparison reads owned attached images and preserves prepared quotes, receipts and assets',async t=> {
  const pg=await startDisposablePostgres('studio-pricing-read');
  const previous=process.env.DATABASE_URL;
  process.env.DATABASE_URL=pg.databaseUrl;
  t.after(async()=>{await getDb().end();if(previous===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=previous;await pg.cleanup();});
  await createPaidGenerationTestSchema(pg.pool);
  await acceptReferenceRights(ownerFixtureId, 'en');
  await acceptReferenceRights(foreignFixtureId, 'en');
  await pg.pool.query(`CREATE TABLE studio_projects(id text PRIMARY KEY,user_id text,name text,deleted_at timestamptz,revision bigint);
    INSERT INTO studio_projects VALUES ('project','${ownerFixtureId}','Creative work',NULL,0);
    CREATE TABLE studio_conversation_memory(user_id text,project_id text,revision bigint,brief text,decisions jsonb);
    CREATE TABLE studio_image_turns(user_id text,project_id text,quote_id uuid,created_at timestamptz);
    CREATE TABLE job_outputs(id text PRIMARY KEY,job_id text,user_id text,status text,kind text,url text);
    CREATE TABLE media_assets(id text PRIMARY KEY,public_id text,user_id text,kind text,url text,mime_type text,size_bytes bigint,width int,height int,status text,deleted_at timestamptz,metadata jsonb,source_job_id text,source_output_id text,thumb_url text,preview_url text);`);
  const assetId='ma_11111111111111111111111111111111';
  await pg.pool.query(`INSERT INTO media_assets(id,public_id,user_id,kind,url,mime_type,size_bytes,width,height,status,metadata)
    VALUES('ref',$1,'${ownerFixtureId}','image','https://cdn.maxvideoai.com/reference.png','image/png',1024,1024,1024,'ready','{}')`,[assetId]);
  const actor={authMethod:'studio-session' as const,userId:ownerFixtureId,projectId:'project',clientId:null};
  const entry=getFalEngineById('gpt-image-2')!;
  let currentPrice=123;
  let pricingReads=0;
  const generation=createStudioImageGenerationService(actor,{enabled:true,prepareDependencies:{
    listPublicEngines:async()=>[{engine:entry.engine,surface:'image',publicModes:['t2i','i2i'],modeCaps:Object.fromEntries(entry.modes.map(mode=>[mode.mode,mode.ui]))}],
    resolveMembershipPricing:async()=>({tier:'member',source:'app_receipts_rolling_30d',spent30Cents:0,thresholdCents:0,discountPercent:0}),
    resolveRequestExecutability:()=>({executable:true,reason:'available'}),
    priceGeneration:async(request,tier,context)=>{pricingReads++;assert.equal(context.resolvedReferences?.[0]?.assetId,assetId);assert.equal(context.resolvedReferences?.[0]?.width,1024);
      return {priceCents:currentPrice,currency:'USD',membershipTier:tier,pricingSnapshot:{totalCents:currentPrice,currency:'USD',membershipTier:tier}};},
  }});
  const settings={resolution:'1024x1024',aspectRatio:'1:1',quality:'high'};
  const prepared=await generation.prepare({surface:'image',engineId:entry.id,mode:'i2i',prompt:'Warmer light',settings,references:[{kind:'asset',assetId,role:'reference'}],outputCount:1});
  const quoteBefore=(await pg.pool.query('SELECT * FROM mcp_generation_quotes WHERE quote_id=$1',[prepared.quoteId])).rows;
  const dependencies={enabled:true,generation,attachedImageIds:[assetId],prepareImage:async()=>{throw new Error('A pricing read must not prepare.');}};
  const execute=createStudioActionExecutor(actor,dependencies);
  const scenario:Extract<StudioActionRequest,{action:'pricing.read'}>={action:'pricing.read',surface:'image',modelId:entry.id,mode:'i2i',settings:Object.entries(settings).map(([name,value])=>({name,value})),references:[{ref:{type:'asset',assetId,kind:'image'},role:'reference',slot:null}],outputCount:1};
  const first=await execute(scenario);
  assert.equal(first.ok,true);
  if(!first.ok||first.action!=='pricing.read')throw new Error('Expected a price read');
  assert.deepEqual(first.data.price,{amountCents:123,currency:'USD',formattedAmount:'$1.23'});
  currentPrice=167;
  const second=await execute(scenario);
  if(!second.ok||second.action!=='pricing.read')throw new Error('Expected refreshed pricing');
  assert.deepEqual(second.data.price,{amountCents:167,currency:'USD',formattedAmount:'$1.67'});
  assert.doesNotMatch(JSON.stringify(second),/quoteId|storageUrl|reference\.png/);
  let calls=0;
  const director=createStudioConversationDirector({createResponse:async()=>{
    calls++;
    const {action,...args}=scenario;
    return {id:`price-${calls}`,model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,
      output_text:calls===3?JSON.stringify({reply:'These are current scenario estimates; review the final quote before creation.'}):'',
      output:calls<3?[{type:'function_call',name:'pricing_read',call_id:`price-${calls}`,arguments:JSON.stringify(args)}]:[]};
  }});
  const draft=await director({message:'Compare my options before creating.',history:[],references:[],project:{name:'Creative work',revision:0,memory:{revision:0,brief:'',decisions:[]}},checkpoint:async(_,create)=>create(),execute:async(_,action)=>execute(action)});
  assert.equal(calls,3,'Read estimates do not terminate the turn or consume more than the existing budget.');
  assert.equal(draft.image,null);
  const {modelId,...compareScenario}=scenario;
  const comparison={...compareScenario,action:'pricing.compare' as const,prompt:'Warmer light',baselineModelId:modelId,candidateModelIds:[modelId]};
  const compared=await execute(comparison);
  assert.equal(compared.ok,true);
  if(!compared.ok||compared.action!=='pricing.compare')throw new Error('Expected a comparison');
  assert.equal(compared.data.options.length,1);
  assert.equal(compared.data.options[0].price.amountCents,167);
  let compareCalls=0;
  const compareDirector=createStudioConversationDirector({createResponse:async()=>{
    compareCalls++;
    const {action,...args}=comparison;
    return {id:`compare-${compareCalls}`,model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,
      output_text:compareCalls===2?JSON.stringify({reply:'Here is the compatible price; choose before a fresh quote.'}):'',
      output:compareCalls===1?[{type:'function_call',name:'pricing_compare',call_id:'compare',arguments:JSON.stringify(args)}]:[]};
  }});
  const comparedDraft=await compareDirector({message:'Compare before creating',history:[],references:[],project:{name:'Creative work',revision:0,memory:{revision:0,brief:'',decisions:[]}},checkpoint:async(_,create)=>create(),execute:async(_,action)=>execute(action)});
  assert.equal(compareCalls,2,'A single comparison leaves a reply inside the existing response allowance.');
  assert.equal(comparedDraft.image,null);
  const readsBeforeDenials=pricingReads;
  const unattached=await createStudioActionExecutor(actor,{...dependencies,attachedImageIds:[]})(scenario);
  assert.equal(unattached.ok,false);
  if(!unattached.ok)assert.equal(unattached.error.code,'REFERENCE_INVALID');
  const unattachedComparison=await createStudioActionExecutor(actor,{...dependencies,attachedImageIds:[]})(comparison);
  assert.equal(unattachedComparison.ok,false);
  if(!unattachedComparison.ok)assert.equal(unattachedComparison.error.code,'REFERENCE_INVALID');
  const foreign=await createStudioActionExecutor({...actor,userId:foreignFixtureId},dependencies)(scenario);
  assert.equal(foreign.ok,false);
  await pg.pool.query(`UPDATE media_assets SET user_id='${foreignFixtureId}' WHERE id='ref'`);
  const revoked=await execute(scenario);
  assert.equal(revoked.ok,false);
  if(!revoked.ok)assert.equal(revoked.error.code,'REFERENCE_INVALID');
  assert.equal(pricingReads,readsBeforeDenials);
  assert.deepEqual((await pg.pool.query('SELECT * FROM mcp_generation_quotes WHERE quote_id=$1',[prepared.quoteId])).rows,quoteBefore);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS count FROM mcp_generation_quotes')).rows[0].count,1);
  assert.equal((await pg.pool.query("SELECT count(*)::int AS count FROM app_receipts WHERE type='charge'")).rows[0].count,0);
  assert.equal((await pg.pool.query('SELECT count(*)::int AS count FROM media_assets')).rows[0].count,1);
});
