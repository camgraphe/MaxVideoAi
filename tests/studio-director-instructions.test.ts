import assert from 'node:assert/strict';
import test from 'node:test';
import {STUDIO_CONVERSATION_REPLY_MAX_CHARS} from '../frontend/src/lib/studio/conversation-reply';
import {MILO_LEVELS} from '../frontend/src/lib/studio/assistance-contract';
import {mentionsPersonToPreserve} from '../frontend/src/server/studio/conversation-video-edit-preference';
import {createStudioConversationDirector, type StudioDirectorContext} from '../frontend/src/server/studio/conversation-director';
import {offerCompatibleEdit, recoverPortraitEdit} from '../frontend/src/server/studio/conversation-edit-recovery';
import {AgentApiError} from '../frontend/src/server/agent-api/errors';
import {buildStudioDirectorInstructions} from '../frontend/src/server/studio/conversation-director-instructions';
import {MILO_SCOPE_INSTRUCTIONS} from '../frontend/src/server/studio/milo-scope';

test('legacy assistance explains its introductory allowance while export help follows the session capability', () => {
  const instructions = buildStudioDirectorInstructions({mediaEnabled:true,editingEnabled:true,exportsEnabled:false,assistanceCreditsEnabled:false});
  assert.match(instructions, /limited one-time introductory allowance/);
  assert.doesNotMatch(instructions, /preview allowance/);
  assert.match(instructions, /authorize an assistance spending limit/);
  assert.match(instructions, /Lite.*limited allowance/);
  assert.match(instructions, /Export tools are unavailable in this session/);
  assert.doesNotMatch(instructions, /export_prepare may prepare/);
});

test('mobile Studio guides people to the phone workspaces and identifies web Studio actions', () => {
  const instructions = buildStudioDirectorInstructions({clientSurface:'mobile'});
  assert.match(instructions, /Add references.*if grouped, Photos\/Videos → camera, Phone gallery or MaxVideoAI library/);
  assert.match(instructions, /Audio → file, mic or library/);
  assert.match(instructions, /Older menu: Choose a video \/ Choose a photo by type, or Library if shown/);
  assert.match(instructions, /× Remove \[name\] keeps draft text; \+ attach new file, then send. No copy, screenshot or model needed/);
  assert.doesNotMatch(instructions, /Add to conversation/);
  assert.match(instructions, /Video, Image or Audio/);
  assert.match(instructions, /Modify edits a clip, Extend continues/);
  assert.match(instructions, /confirm price via generation button if shown/);
  assert.match(instructions, /else same project in web Studio/);
  assert.match(instructions, /Join\/export\/specialized recipes: web only/);
  assert.doesNotMatch(instructions, /drag to Message Milo/);
});

test('Studio extension guidance follows this project’s timeline and export tools on web and phone', async () => {
  for (const clientSurface of [undefined, 'mobile'] as const) {
    for (const editingEnabled of [false, true]) {
      for (const exportsEnabled of [false, true]) {
        const director = createStudioConversationDirector({
          clientSurface, mediaEnabled: true, editingEnabled, exportsEnabled, assistanceCreditsEnabled: true,
          createResponse: async params => {
            const rules = String(params.instructions);
            const tools = params.tools?.flatMap(tool => tool.type === 'function' ? [tool.name] : []) ?? [];
            assert.ok(rules.replace(MILO_SCOPE_INSTRUCTIONS, '').length < 8500, 'Keep extension help within the existing director budget.');
            assert.match(rules, /model_details.*extend mode, extensionOutput=continuation returns only the new clip.*absent means unverified/);
            assert.equal(tools.includes('timeline_read'), editingEnabled);
            assert.equal(tools.includes('timeline_edit'), editingEnabled);
            assert.equal(tools.includes('export_prepare'), exportsEnabled);
            assert.equal(rules.includes('check the same project’s web timeline'), editingEnabled);
            assert.equal(rules.includes('already be placed. Add only missing clips in order'), editingEnabled);
            assert.equal(rules.includes('Do not suggest assembling clips'), !editingEnabled);
            assert.equal(rules.includes('offer a web export once the saved sequence contains the requested clips'), exportsEnabled);
            assert.equal(rules.includes('Do not offer a sequence export'), !exportsEnabled);
            if (clientSurface === 'mobile') {
              assert.match(rules, /Save copies only this file to your chosen folder/);
              assert.match(rules, /Share downloads it and opens the system share sheet/);
              assert.match(rules, /Options vary. Never assume Photos, Gallery or Downloads/);
              assert.match(rules, /Join\/export\/specialized recipes: web only/);
            } else {
              assert.doesNotMatch(rules, /Save copies only this file|system share sheet|Older menu|Phone gallery/);
            }
            return {id: 'extension-help', model: 'gpt-6-luna', status: 'completed', service_tier: 'default',
              usage: null, output: [], output_text: '{"reply":"Fixture reply."}'};
          },
          model: 'gpt-6-luna',
        });
        const result = await director({
          message: 'Por ahora solo quiero guardar la continuación. Si pulso Save en su ficha de Library, ¿qué archivo se guarda y dónde?',
          project: {name: 'Wan 3', revision: 1, memory: {revision: 0, brief: '', decisions: []}},
          history: [{message: '¿Puedo guardar el original y la continuación de Wan 3 en un solo vídeo?', reply: 'Son dos clips en el proyecto.'}],
          references: [], checkpoint: async (_, create) => create(),
          execute: async () => { throw new Error('This guidance fixture cannot change the project.'); },
        });
        assert.equal(result.reply, 'Fixture reply.');
      }
    }
  }
});

// These are the request-envelope contracts, not a claim to test artistic judgment.
test('director sends creative purpose, current help and live quote rules with its gated tools', async () => {
  for (const enabled of [false,true]) {
    let calls=0;
    const director=createStudioConversationDirector({assistanceCreditsEnabled:true,mediaEnabled: enabled,editingEnabled: enabled,exportsEnabled: enabled,createResponse: async params=> {
      calls++;
      const instructions=String(params.instructions);
      assert.match(instructions,/creative partner/i);
      assert.match(instructions,/prompt.*asset.*edit/i);
      assert.match(instructions,/check.*explain.*only.*read-only/i);
      assert.match(instructions,/never.*timeline_edit.*test.*support/i);
      assert.match(instructions,/editorialGuidance/);
      assert.match(instructions,/priorityByMode \(1 first\)/);
      assert.match(instructions,/Once fulfilled, stop without a follow-up/);
      assert.match(instructions,/reviewStatus/);
      assert.match(instructions,/Vary.*shot.*subject.*continuity/);
      assert.match(instructions,/approved music-video track\/excerpt.*no truncation\/substitute/i);
      assert.match(instructions,/exact beats need measured timings/i);
      if (enabled) {
        assert.match(instructions,/sung takes.*keep each take’s audio with its picture/i);
        assert.match(instructions,/never double vocals.*guide/i);
        assert.match(instructions,/honor the chosen recording.*only if unclear/i);
        assert.match(instructions,/background music.*preserving voice/i);
      } else {
        assert.doesNotMatch(instructions,/sung takes|free audio lane|available audio lane/i);
      }
      assert.match(instructions,/MaxVideoAI.*quote/i);
      const audioTool = params.tools?.find((tool) => tool.type === 'function' && tool.name === 'audio_prepare');
      if (enabled) {
        assert.ok(audioTool?.type === 'function');
        assert.match(audioTool.description ?? '', /excludes source dialogue and singing/);
        assert.match(audioTool.description ?? '', /music and scripted voice-over as separate options/);
        assert.match(audioTool.description ?? '', /text-only exclusions in the exact prompt/);
      } else {
        assert.equal(audioTool, undefined);
      }
      assert.match(instructions,/competitor|provider prices/i);
      assert.match(instructions,/Projects opens/);
      assert.doesNotMatch(instructions,/My projects/);
      assert.match(instructions,/Milo modes.*Lite: prompts\/tools.*Standard: scripts\/shots.*Max: continuity\/pacing.*Studio assistance/);
      assert.doesNotMatch(instructions,/Milo modes[^\n]*\b(?:Astra|Terra|Luna|Sol|GPT)\b/i);
      assert.match(instructions,/monthly free credits.*before purchased/);
      assert.match(instructions,/purchase debits.*once.*usage consumes.*credits/);
      assert.match(instructions,/Lite.*no monthly quota.*one active message/);
      assert.match(instructions,/cannot read current credits.*wallet.*tariff/);
      assert.match(instructions,/assistance.*separate.*generation/i);
      assert.match(instructions,/Studio help/);
      assert.match(instructions,/account.*billing.*wallet transfer/i);
      assert.match(instructions,/\[Support\]\(https:\/\/maxvideoai\.com\/contact\)/);
      assert.match(instructions,/Open library.*Import.*Add to conversation and send/);
      assert.doesNotMatch(instructions,/Choose a photo or Library/);
      assert.ok(instructions.replace(MILO_SCOPE_INSTRUCTIONS,'').length<8500,`Keep creative guidance within its existing budget; received ${instructions.replace(MILO_SCOPE_INSTRUCTIONS,'').length} characters, exact model facts belong in tools.`);
      assert.ok(MILO_SCOPE_INSTRUCTIONS.length<800,'The shared product boundary has its own bounded budget.');
      assert.ok(instructions.length<9300,'Keep the combined permanent guidance bounded.');
      assert.doesNotMatch(instructions,/seedance|kling|wan-3|pika|\$\d|€\d/i);
      const names=params.tools?.filter(tool=>tool.type==='function').map(tool=>tool.name) ?? [];
      assert.equal(names.includes('video_prepare'),enabled);
      assert.equal(names.includes('timeline_read'),enabled);
      assert.equal(names.includes('export_prepare'),enabled);
      if (enabled) {
        assert.match(instructions,/Timeline.*collapse/i);
        assert.match(instructions,/Ask once before preparation if context leaves a frame or image trade-off undecided/i);
        assert.match(instructions,/extension.*edits/i);
        assert.match(instructions,/voice cloning.*owned sample/i);
        assert.match(instructions,/songs.*effects.*ambience.*soundtracks/i);
        assert.match(instructions,/attached saved media.*exact kinds.*roles/i);
        assert.match(instructions,/sound-only.*source video.*soundtrack.*preserv/i);
        assert.match(instructions,/missing.*audio.*framing.*model_details/i);
        assert.match(instructions,/always_generated.*sound/i);
        assert.match(instructions,/formattedAmount/);
        assert.match(instructions,/explain.*model.*chang/i);
      }
      else assert.match(instructions,/Timeline editing is unavailable/i);
      assert.ok(!names.some(name=>/confirm|purchase|shell/.test(name)));
      return {id:'creative-reply',model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,output_text:JSON.stringify({reply:'A paper city unfolds in morning light.'}),output:[]};
    }});
    const result=await director({message:'Help shape a prompt. No generation.',references:[],history:[],project:{name:'Creative work',revision:0,memory:{revision:0,brief:'',decisions:[]}},checkpoint:async(_,create)=>create(),execute:async()=>{throw new Error('A reply cannot prepare or spend.');}});
    assert.equal(result.image,null);
    assert.equal(calls,1);
  }
});

test('the final response knows its remaining budget without losing executable tools',async()=>{
  let calls=0;
  const director=createStudioConversationDirector({createResponse:async params=>{
    calls++;
    assert.equal(String(params.instructions).includes('This is the last Response'),calls===4);
    assert.equal(params.tools?.some(tool=>tool.type==='function' && tool.name==='project_remember'),calls<3);
    assert.ok(params.tools?.some(tool=>tool.type==='function' && tool.name==='image_prepare'));
    return {id:'r'+calls,model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,
      output_text:calls===4?JSON.stringify({reply:'Here is the price and a useful next step.'}):'',
      output:calls===4?[]:[{type:'function_call' as const,name:'project_read',arguments:'{}',call_id:'call'+calls}]};
  }});
  const project={name:'Budget study',revision:0,memory:{revision:0,brief:'',decisions:[]}};
  const result=await director({message:'What can I make within my budget?',references:[],history:[],project,
    checkpoint:async(_,create)=>create(),execute:async()=>({ok:true,action:'project.read',data:project})});
  assert.equal(calls,4);
  assert.equal(result.reply,'Here is the price and a useful next step.');
});

test('all Milo levels receive the scoped creative offer rule and the conversation on web and mobile', async () => {
  const titles = {message:'Give the three shots short titles text only', reply:'Cold Sparks · Blue Ice · First Light'};
  const offer = {message:'Give the first shot a darker look', reply:'Keep the ice in shadow. Shall I prepare a quote for Cold Sparks?'};
  const project = {name:'Fireflies', revision:1, memory:{revision:0, brief:'', decisions:[]}};
  const pendingQuote = {quoteId:'first-firefly-quote', surface:'video', quoteState:'prepared', jobId:null, status:null};
  for (const {model} of Object.values(MILO_LEVELS)) {
    for (const clientSurface of [undefined, 'mobile'] as const) {
      for (const {message, history, generations = []} of [
        {message:offer.message, history:[]},
        {message:offer.message, history:[titles]},
        {message:'Yes, please.', history:[titles, offer]},
        {message:'Yes, please.', history:[{message:'Help with the audio.', reply:'Shall I write a voiceover for the opening shot?'}]},
        {message:'Yes, please.', history:[{message:'Change the mood.', reply:'Shall I explore a warmer version of the scene?'}]},
        {message:'No quote, thanks.', history:[offer]},
        {message:offer.message, history:[{message:'Keep this whole project text only.', reply:'Understood.'}]},
        {message:'Remind me of the direction for the quoted shot.', history:[offer], generations:[pendingQuote]},
      ]) {
        let checked = false;
        const director = createStudioConversationDirector({model, clientSurface, mediaEnabled:true, createResponse:async params => {
          assert.equal(params.model, model);
          const rules = String(params.instructions);
          assert.match(rules, /answer first, then ask one natural next-step question tied to this project/);
          assert.match(rules, /explore, write, develop visuals or help produce/);
          assert.match(rules, /Quote only when pricing or production fits the client's intent/);
          assert.match(rules, /Respect text-only, refusals, closing remarks and existing quotes/);
          assert.match(rules, /Generation needs separate client confirmation/);
          assert.equal(params.text?.format?.type, 'json_schema');
          if (params.text?.format?.type === 'json_schema')
            assert.deepEqual(params.text.format.schema.required, ['reply', 'nextStepOffer']);
          const input = params.input as Array<{role?:string;content?:unknown}>;
          const facts = input.find(item => item.role === 'developer' && typeof item.content === 'string' && item.content.startsWith('Current project facts'));
          assert.ok(facts && typeof facts.content === 'string');
          assert.deepEqual(JSON.parse(facts.content.slice(facts.content.indexOf('{'))).generations, generations);
          if (history.length) {
            assert.equal(input.at(-2)?.role, 'developer');
            assert.match(String(input.at(-2)?.content), /Earlier text-only requests for particular deliverables are fulfilled/);
            assert.match(String(input.at(-2)?.content), /give the new direction and ask a small creative follow-up/);
            assert.match(String(input.at(-2)?.content), /write the offered text, explore the offered variation, or prepare the offered quote/);
            assert.match(String(input.at(-2)?.content), /After delivering an accepted suggestion, let the result stand/);
          }
          const previousTurns = input.slice(0, -1).filter(item => item.role === 'user' || item.role === 'assistant');
          assert.deepEqual(previousTurns, history.flatMap(turn => [
            {role:'user', content:turn.message}, {role:'assistant', content:turn.reply},
          ]));
          assert.deepEqual(input.at(-1), {role:'user', content:[{type:'input_text', text:message}]});
          const tools = params.tools?.flatMap(tool => tool.type === 'function' ? [tool.name] : []) ?? [];
          assert.ok(tools.includes('video_prepare'));
          assert.ok(!tools.some(name => /confirm|purchase/.test(name)));
          checked = true;
          return {id:'creative-turn', model, status:'completed', service_tier:'default', usage:null, output:[], output_text:'{"reply":"Fixture reply."}'};
        }});
        await director({message, history, project:{...project, generations}, references:[], checkpoint:async (_, create) => create(),
          execute:async () => { throw new Error('No tool call in this envelope fixture.'); }});
        assert.ok(checked);
      }
    }
  }
});

test('Studio delivers the offer in conversation text, preserves legacy replies and keeps a complete answer at the limit', async () => {
  const direction = 'Frame the opening shot at ice level.';
  const question = 'Should I price that opening shot?';
  const full = 'x'.repeat(STUDIO_CONVERSATION_REPLY_MAX_CHARS);
  for (const [envelope, expected] of [
    [{reply:direction, nextStepOffer:question}, direction + '\n\n' + question],
    [{reply:direction, nextStepOffer:null}, direction],
    [{reply:direction}, direction],
    [{reply:full, nextStepOffer:question}, full],
  ] as const) {
    const director = createStudioConversationDirector({createResponse:async () => ({
      id:'result', model:'gpt-6.1-sol', status:'completed', service_tier:'default', usage:null, output:[], output_text:JSON.stringify(envelope),
    })});
    const result = await director({message:'Give the opening shot a darker look.', history:[], references:[],
      project:{name:'Ice', revision:1, memory:{revision:0, brief:'', decisions:[]}},
      checkpoint:async (_, create) => create(), execute:async () => { throw Error('Unexpected action'); }});
    assert.deepEqual(result, {reply:expected, image:null});
  }
});

test('Studio scopes the recognizable-person edit preference to compatible video edits and honors the named model',async()=>{
  const source={assetId:'ma_'+'a'.repeat(32),mediaKind:'video' as const,role:'source' as const,storageUrl:'https://cdn.maxvideoai.com/outline.mp4',mimeType:'video/mp4',width:1080,height:1920};
  for (const [message,refs] of [
    ['Change my jacket and keep my face recognizable.',[source]],
    ['Edit a shoe advertisement without a person.',[source]],
    ['Je préférerais utiliser Wan 3.',[source]],
    ['Write a text-only product pitch.',[]],
  ] as const) {
    const director=createStudioConversationDirector({mediaEnabled:true,createResponse:async params=>{
      const input=JSON.stringify(params.input);
      if(refs.length) {
        assert.match(input,/including a recognizable person, recommend HappyWan, then HappyWan Prime, then Wan 3/);
        assert.match(input,/HappyWan and HappyWan Prime inherit the source duration and framing/);
        assert.match(input,/only when available and compatible with the operation, source and requested settings/);
        assert.match(input,/Honor an explicit model choice/);
        assert.match(input,/does not apply to text-only or product\/ad shots without recognizable people/);
        assert.match(input,/including generated images/);
      } else assert.doesNotMatch(input,/recommend HappyWan/);
      return {id:'fixture',model:'gpt-6-luna',status:'completed',service_tier:null,usage:undefined,output:[],output_text:'{"reply":"Fixture reply."}'};
    }});
    await director({message,references:[...refs],history:[],project:{name:'Review',revision:1,memory:{revision:0,brief:'',decisions:[]}},
      checkpoint:async(_index,create)=>create(),execute:async()=>{throw Error('No generations');}});
  }
});

test('the quote fallback uses the recognizable-person order only with positive evidence in the saved edit',()=>{
  for(const brief of ['Keep my face recognizable.', 'Garde mon visage et change la veste.', 'Mantén mi cara.'])
    assert.equal(mentionsPersonToPreserve(brief),true,brief);
  for(const brief of ['Light the shoe on a turntable.', 'Affiche publicitaire sans visage reconnaissable.', 'Show the watch face.',
    'Product shot without a recognizable person.', 'Anuncio sin personas.'])
    assert.equal(mentionsPersonToPreserve(brief),false,brief);
});

test('Studio portrait recovery respects HappyWan named in the conversation', async () => {
  const ref = { type: 'asset' as const, kind: 'video' as const, assetId: 'ma_' + 'a'.repeat(32) };
  const action = {
    action: 'creator.prepare' as const, toolId: 'product-video-editor', profileId: 'product-video-wan-v1',
    inputs: [{ role: 'source' as const, source: ref, segment: null }],
    settings: [{ name: 'instruction', value: 'Keep my face and change the jacket.' }],
    reply: 'Here is the edit.', keyterms: [],
  };
  const context: StudioDirectorContext = {
    message: '', history: [],
    references: [{ assetId: ref.assetId, mediaKind: 'video', role: 'source',
      storageUrl: 'https://cdn.maxvideoai.com/portrait.mp4', mimeType: 'video/mp4',
      width: 1080, height: 1920, durationSec: 4.132, fps: 24 }],
    project: { name: 'Edit', revision: 1, memory: { revision: 0, brief: '', decisions: [] } },
    checkpoint: async (_, create) => create(),
    validateRevision: async () => { throw Error('A named engine must keep its normal correction path.'); },
    execute: async () => { throw Error('Recovery cannot substitute a named engine.'); },
  };
  for (const message of ['Use HappyWan on my video.', 'Garde mon visage avec Happy-Wan Prime.']) {
    assert.equal(await recoverPortraitEdit(action, { ...context, message }, 'en'), undefined);
  }
  const rejected = {
    action: 'video.prepare' as const, mode: 'v2v' as const, modelId: 'minimax-h3',
    prompt: 'Change the light.', reply: 'Here is the edit.', source: null, aspectRatio: null,
    references: [{ role: 'source' as const, ref }], settings: [{ name: 'resolution', value: '720p' }],
  };
  const checkOffer = async (message: string, selectedModelId?: string) => {
    const checked: string[] = [];
    const result = await offerCompatibleEdit(rejected, {
      ...context, message, selectedModelId,
      validateRevision: async (candidate) => {
        assert.equal(candidate.action, 'video.prepare');
        assert.deepEqual(candidate.references, rejected.references);
        assert.deepEqual(candidate.settings, rejected.settings);
        checked.push(candidate.modelId!);
        return candidate.modelId === 'happywan' ? new AgentApiError('MODE_UNSUPPORTED', 'Mode unavailable.') : undefined;
      },
    }, 'en');
    return { checked, result };
  };
  const open = await checkOffer('Which model would work for this edit?');
  assert.deepEqual(open.checked, ['happywan', 'happywan-prime']);
  assert.match(open.result?.reply ?? '', /HappyWan Prime.*Would you like the quote/);
  for (const closed of [
    await checkOffer('Which model is cheapest?'),
    await checkOffer('Use MiniMax H3.'),
    await checkOffer('Please start preparing.', 'minimax-h3'),
  ]) {
    assert.deepEqual(closed.checked, ['wan-3']);
  }
});
