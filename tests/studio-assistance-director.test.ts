import assert from 'node:assert/strict';
import test from 'node:test';
import {createStudioConversationDirector} from '../frontend/src/server/studio/conversation-director';
import {MILO_ASTRA,MILO_LAUNCH_VERSION} from '../frontend/src/lib/studio/assistance-contract';

test('Astra only sends read tools for a writing brief and keeps all preparation tools for a mixed brief',async()=>{
  const {studioTaskProfileForModel,STUDIO_CONVERSATION_TASK_BUDGET}=await import('../frontend/src/lib/studio/task-budget-contract');
  for(const [model,reasoning] of [['gpt-6.1-terra','medium'],['gpt-6.1-sol','high']] as const){
    const profile=studioTaskProfileForModel(STUDIO_CONVERSATION_TASK_BUDGET,model);
    for (const [message,drafting] of [['Écris deux prompts détaillés pour ce plan.',true],['Écris deux prompts détaillés et prépare un devis.',false]] as const) {
      const director=createStudioConversationDirector({model,mediaEnabled:true,editingEnabled:true,taskExecution:{profile,maxCalls:4} as never,
        runtimePolicy:{version:MILO_LAUNCH_VERSION,provider:MILO_ASTRA,reasoning,startedAt:'2026-12-14T01:00:00Z',maxOutputTokens:6000},
        createResponse:async params=>{
          assert.equal(params.model,MILO_ASTRA);
          assert.equal(params.reasoning?.effort,reasoning);
          const names=params.tools?.flatMap(tool=>tool.type==='function'?[tool.name]:[])??[];
          assert.ok(names.includes('model_details'));
          assert.equal(names.includes('pricing_compare'),!drafting);
          assert.equal(names.some(name=>name.endsWith('_prepare')||name==='timeline_edit'),!drafting);
          return {id:'fixture',model:MILO_ASTRA,status:'completed',service_tier:'default',usage:null,output:[],output_text:JSON.stringify({reply:'Premier plan, dans la gare.'})};
        }});
      await director({message,references:[],history:[],project:{name:'Film',revision:0,memory:{revision:0,brief:'',decisions:[]},generations:[]},checkpoint:(_index,create)=>create(),execute:async()=>{throw new Error('Unexpected action')}});
    }
  }
});

test('an explicit Luna handoff keeps the full action tools and passes the identical standard-tier payload to its reservation checkpoint',async()=>{
 let sent:unknown,checkpointed:unknown;
 const director=createStudioConversationDirector({model:'gpt-6-luna',createResponse:async params=>{sent=params;return {id:'luna',model:'gpt-6-luna',status:'completed',service_tier:'default',usage:null,output:[],output_text:JSON.stringify({reply:'Let us plan the next scene.'})};}});
 const result=await director({message:'Plan the next scene',references:[],history:[],project:{name:'Film',revision:0,memory:{revision:0,brief:'Preserve warm light',decisions:[]},generations:[]},execute:async()=>{throw new Error('No tool action expected');},checkpoint:async(index,create,params)=>{assert.equal(index,0);checkpointed=params;return create();}});
 assert.equal((sent as {reasoning:{effort:string}}).reasoning.effort,'high');
 assert.equal((sent as {model:string}).model,'gpt-6-luna');assert.equal((sent as {service_tier:string}).service_tier,'default');assert.equal(sent,checkpointed);
 assert.match(JSON.stringify(sent),/Preserve warm light/);assert.match(JSON.stringify(sent),/image_prepare/);assert.equal(result.reply,'Let us plan the next scene.');
});

test('token preflight preserves every token-bearing request field without response-only API arguments',async()=>{
 const preflight=await import('../frontend/src/server/studio/assistance-token-count').catch(()=>null);
 assert.ok(preflight,'Native token count needs its documented request projection');
 const params={model:'gpt-6.1-sol',input:[{role:'user' as const,content:'Hello'}],instructions:'Be useful',tools:[],tool_choice:'auto' as const,parallel_tool_calls:false,reasoning:{effort:'medium' as const},text:{format:{type:'json_object' as const}},max_output_tokens:2200,store:false,service_tier:'default' as const,include:['reasoning.encrypted_content' as const]};
 const projected=preflight.studioTokenCountInput(params);
 assert.equal(projected.input,params.input);assert.equal(projected.tools,params.tools);assert.equal(projected.text,params.text);assert.equal(projected.instructions,'Be useful');
 assert.equal(projected.model,'gpt-6.1-sol');assert.equal('max_output_tokens' in projected,false);assert.equal('store' in projected,false);assert.equal('service_tier' in projected,false);
});

test('adaptive Max assigns medium effort to explicit long text-only drafting while preserving analytical Max work and old offers',async()=>{
  const {studioTaskProfileForModel,STUDIO_CONVERSATION_TASK_BUDGET}=await import('../frontend/src/lib/studio/task-budget-contract');
  for(const [message,adaptive,expected] of [
    ['Rédige huit prompts vidéo détaillés. Texte seulement.',true,'medium'],
    ['Write eight long prompts, text only.',true,'medium'],
    ['Redacta ocho prompts detallados, solo texto.',true,'medium'],
    ['Écris huit prompts détaillés pour ma vidéo.',true,'medium'],
    ['Write eight long prompts and then generate the movie.',true,'xhigh'],
    ['Compare the long prompts and prepare the best video.',true,'xhigh'],
    ['Write eight long prompts, text only.',false,'xhigh'],
  ] as const){
    const profile=studioTaskProfileForModel(STUDIO_CONVERSATION_TASK_BUDGET,'gpt-6.1-sol',adaptive?'adaptive':'original');
    const director=createStudioConversationDirector({model:'gpt-6.1-sol',taskExecution:{profile,maxCalls:4} as never,createResponse:async params=>{
      assert.equal(params.reasoning?.effort,expected);assert.equal(params.max_output_tokens,6000);
      return {id:'fixture',model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,output:[],output_text:JSON.stringify({reply:'All requested prompts.'})};
    }});
    await director({message,references:[],history:[],project:{name:'Film',revision:0,memory:{revision:0,brief:'',decisions:[]},generations:[]},checkpoint:(_index,create)=>create(),execute:async()=>{throw new Error('Unexpected action')}});
  }
});
