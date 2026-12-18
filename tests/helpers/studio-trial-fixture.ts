import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {startStudioIntegrationRuntime} from './studio-integration-runtime';
import {initializeStudioConnectedFixture,STUDIO_CONNECTED_MONTAGE_INPUT,STUDIO_CONNECTED_ASSET_IDS} from './studio-connected-fixture-data';
import {STUDIO_FIXTURE_OWNERS} from './studio-auth-fixture';
import {postStudioMcpRequest,readStudioMcpResponse} from './studio-mcp-http-fixture';
import {getDb} from '../../frontend/src/lib/db';
import {ensureBillingReceiptsSchema} from '../../frontend/src/lib/schema/billing-receipts-schema';
import {studioAssistancePolicy} from '../../frontend/src/server/studio/assistance-policy';
import {runStudioTaskWorkerOnce} from '../../frontend/src/server/studio/tasks/worker';
import {createStudioImageGenerationService} from '../../frontend/src/server/studio/image-generation-service';
import type {StudioResponseCreator} from '../../frontend/src/server/studio/conversation-director';
import type {ImageGenerationFactory} from '../../frontend/src/server/studio/image-conversation-service';

export const trialAuxiliary = new Map<string,unknown>([
  ['/api/member-status',{tier:'Member'}],['/api/wallet',{balance:0,balanceCents:0,currency:'USD'}],
  ['/api/admin/access',{ok:false}],['/api/legal/reconsent',{ok:true,needsReconsent:false,documents:[]}],
  ['/api/legal/cookies/version',{ok:true,version:'studio-trial',publishedAt:null}],['/api/legal/cookies',{ok:true,version:'studio-trial'}]
]);

// The same public test images as the native Studio suite. No call to the CDN.
export const trialSound={assetId:'ma_'+'a'.repeat(32),name:'Ambiance',durationSec:28,url:'https://cdn.maxvideoai.com/studio-local-fixture/ambient.wav',file:'studio/demo-ambient.wav'};
export const trialVoice={assetId:'ma_'+'b'.repeat(32),name:'Voix',durationSec:10.370612,url:'https://cdn.maxvideoai.com/studio-local-fixture/voice.wav',file:'assets/tools/creator-results/lip-voice-reference-51d39cbf98ce.wav'};
export const trialAudio=[trialSound,trialVoice];
export const trialImages=[
  {name:'Montre',file:'media/mcp/project-demo/watch-static.webp'},
  {name:'Nuit',file:'assets/app-starters/night-shift-9f91929fe7da.webp'},
].map((image,index)=>({...image,url:'https://cdn.maxvideoai.com/studio-local-fixture/reference-'+index+'.webp'}));

/** Same checked-out app, test DB, synthetic member and offline provider seam as the existing browser suites. */
export async function startStudioTrialFixture(trial=true) {
  const previous=process.env.DATABASE_URL;
  const previousFlag=process.env.STUDIO_MILO_TRIAL;
  const runtime=await startStudioIntegrationRuntime({mcp:{studioMontageCreation:true},privateStorage:true,
    conversation:true,conversationTasks:true,conversationTrial:trial,initializeDatabase:async db=>{
      await initializeStudioConnectedFixture(db,{libraryPicker:true});
      // Exercise the real listing and selection queries, not a mock successful picker.
      await db.pool.query(`
        ALTER TABLE user_assets ADD COLUMN width integer, ADD COLUMN height integer, ADD COLUMN size_bytes bigint, ADD COLUMN source text;
        ALTER TABLE media_assets ADD COLUMN source text DEFAULT 'upload';
        ALTER TABLE job_outputs ADD COLUMN width integer, ADD COLUMN height integer, ADD COLUMN thumb_url text,
          ADD COLUMN preview_url text, ADD COLUMN position integer, ADD COLUMN duration_sec numeric;
        ALTER TABLE app_jobs ADD COLUMN prompt text, ADD COLUMN aspect_ratio text, ADD COLUMN duration_sec numeric, ADD COLUMN surface text;
      `);
      for(const [index,image] of trialImages.entries()) {
        await db.pool.query(`INSERT INTO media_assets (id,public_id,user_id,kind,url,mime_type,status,original_name,metadata,source)
          VALUES ($1,$2,$3,'image',$4,'image/webp','ready',$5,$6::jsonb,'import')`,[
            '20000000-0000-4000-8000-00000000000'+(index+5),'ma_'+(index?'f':'e').repeat(32),
            STUDIO_FIXTURE_OWNERS[0],image.url,image.name,JSON.stringify({originalName:image.name}),
          ]);
      }
      // The unmeasured duplicate is only for the negative tests of the original fixture.
      await db.pool.query('UPDATE media_assets SET deleted_at=now() WHERE public_id=$1',[STUDIO_CONNECTED_ASSET_IDS.unmeasured]);
      for(const [index,sound] of trialAudio.entries()) {
        await db.pool.query(`INSERT INTO media_assets (id,public_id,user_id,kind,url,mime_type,status,original_name,metadata,source)
          VALUES ($1,$2,$3,'audio',$4,$7,'ready',$5,$6::jsonb,'import')`,[
            '20000000-0000-4000-8000-'+String(7+index).padStart(12,'0'),sound.assetId,STUDIO_FIXTURE_OWNERS[0],sound.url,sound.name,
            JSON.stringify({originalName:sound.name,mediaFacts:{source:'probe',durationSec:sound.durationSec,hasAudio:true}}),sound.file.endsWith('.mp3')?'audio/mpeg':'audio/wav',
          ]);
      }
      for(const name of ['00_create_profiles.sql','01_legal_documents.sql','02_user_consents.sql','04_profiles_timestamps.sql','12_app_settings.sql','30_mcp_paid_generation.sql','39_mcp_quote_lifetime.sql','49_studio_generation_scope.sql','50_studio_image_conversation.sql','51_studio_image_model_usage.sql','52_studio_conversation_runs.sql','53_studio_media_generation_scope.sql','54_studio_assistance_ledger.sql','62_studio_assistance_resolutions.sql','63_studio_assistance_credits.sql','65_studio_task_budgets.sql','67_studio_luna_reasoning.sql','86_milo_three_levels.sql','87_milo_runtime_bounds.sql','88_milo_task_profiles.sql','96_milo_lite_output_allowance.sql','94_studio_conversation_reply_envelope.sql'])await db.pool.query(await readFile('neon/migrations/'+name,'utf8'));
      await db.pool.query('ALTER TABLE app_jobs ADD COLUMN status text, ADD COLUMN message text, ADD COLUMN settings_snapshot jsonb, ADD COLUMN payment_status text');
      await db.pool.query('ALTER TABLE media_assets ADD COLUMN width integer, ADD COLUMN height integer, ADD COLUMN size_bytes bigint');
      await db.pool.query('CREATE TABLE user_account_restrictions(user_id text PRIMARY KEY,reason text NOT NULL,message text,active boolean NOT NULL DEFAULT true,restricted_at timestamptz NOT NULL DEFAULT clock_timestamp())');
    }});
  process.env.DATABASE_URL=runtime.database.databaseUrl;
  process.env.STUDIO_MILO_TRIAL=String(trial);
  async function close() {
    await getDb().end();
    if(previous===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=previous;
    if(previousFlag===undefined)delete process.env.STUDIO_MILO_TRIAL;else process.env.STUDIO_MILO_TRIAL=previousFlag;
    await runtime.close();
  }
  try {
    await ensureBillingReceiptsSchema();
    await runtime.database.pool.query('DELETE FROM user_roles');
    const session=runtime.auth.createSession(STUDIO_FIXTURE_OWNERS[0],{clientId:'studio-trial-fixture',expiresIn:3600});
    const created=await postStudioMcpRequest(runtime,{jsonrpc:'2.0',id:1,method:'tools/call',
      params:{name:'create_studio_montage',arguments:{...STUDIO_CONNECTED_MONTAGE_INPUT,title:'Milo · Studio'}}},
      {token:session.access_token}).then(readStudioMcpResponse);
    assert.notEqual(created.result.isError,true,JSON.stringify(created.result));
    const projectId:string=created.result.structuredContent.projectId;
    const generationFactory=((actor,options)=>({
      resolveReferences:createStudioImageGenerationService(actor,options).resolveReferences,
      walletSummary:async()=>({balanceCents:0,currency:'USD'}),catalog:async()=>[],getQuote:async()=>null,
    })) as ImageGenerationFactory;
    async function run(createActionResponse:StudioResponseCreator) {
      assert.equal(process.env.DATABASE_URL,runtime.database.databaseUrl);
      return runStudioTaskWorkerOnce({enabled:true,assistancePolicy:studioAssistancePolicy({STUDIO_ASSISTANCE_ENABLED:'true'}),
        serviceOptions:{generationFactory,editingEnabled:true,mediaEnabled:true,countInputTokens:async()=>100,createActionResponse}});
    }
    return {runtime,session,projectId,run,close,audioLibrary:trialAudio};
  }catch(error){await close();throw error;}
}

// No fallback provider or generation. Tests decide exactly which native tool calls to exercise.
export function offlineStudioResponse(model:string, result:string | {name:string;args:unknown}) {
  const id=randomUUID();
  return {id,model,status:'completed' as const,service_tier:'default',
    usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:50},
    output_text:typeof result==='string'?JSON.stringify({reply:result}):'',
    output:typeof result==='string'?[]:[{type:'function_call' as const,name:result.name,call_id:id,arguments:JSON.stringify(result.args)}]};
}
