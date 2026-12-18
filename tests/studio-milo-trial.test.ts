import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {studioConversationTrialEnabled, trialDirection} from '../frontend/src/server/studio/conversation-trial';
import {createTimelineFocusGuard} from '../frontend/src/server/studio/conversation-focus-guard';
import {createStudioConversationDirector} from '../frontend/src/server/studio/conversation-director';
import {imageTurnInputSchema,imageTurnRetryInput} from '../frontend/src/lib/studio/image-conversation-contract';
import {timelineFocusLabel,timelineSelectionLabel,focusTimelineClip,timelineFocusMatches,timelineClock} from '../frontend/src/lib/studio/conversation-focus';
import {montageOverview,soundColor} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_lib/conversation-overview';
import {conversationIdeas} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_lib/conversation-ideas';
import {audioAfterPicture,reviewTarget,editClock, availableCut, confirmedMiloCut, reversibleCut, timelineScale} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_lib/conversation-cut';
import type {ConversationTimelineView} from '../frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/_hooks/useConversationTimeline';
import {applyConversationTimelineEdit} from '../frontend/lib/studio/conversation-timeline-editing';

function viewFixture(): ConversationTimelineView {
  const clips=[['last','video',90],['sound','audio',0],['first','video',0]] as const;
  const settings={fps:30,aspectRatio:'16:9',resolution:'1080p'} as const;
  return {settings,data:{...settings,projectId:'mine',sequenceId:'main',sequenceName:'Sequence',updatedAt:'',revision:4,
    clips:clips.map(([id,track,startFrame])=>({id,track,title:'Never put the file name in the selection',startFrame,durationFrames:90,sourceInFrame:0,kind:track}))},
    items:clips.map(([id,track,startFrame])=>({id,track,title:id,mediaKind:track,startSec:startFrame/30,durationSec:3,
      sourceDurationSec:6,sourceStartSec:0,audioMix:{volume:100,muted:false}}))} as ConversationTimelineView;
}
const data=viewFixture().data;
const focus=focusTimelineClip(data,'last')!;
const trim={action:'timeline.edit',sequenceId:'main',expectedRevision:4,edit:{kind:'trim',clipId:'last',edge:'end',durationFrames:60}} as const;
const read={action:'timeline.read'} as const;

test('The small edit preview follows actual intervals, overlaps, silences and clip identities',()=>{
  const {data:sequence}=viewFixture();
  const [picture,sound]=sequence.clips;
  const clips=[
    {...picture,id:'a',startFrame:0,durationFrames:150},
    {...picture,id:'b',startFrame:150,durationFrames:150},
    {...sound,id:'voice',startFrame:15,durationFrames:267},
    {...sound,id:'music',track:'audio-2',startFrame:0,durationFrames:300,volume:20},
    {...sound,id:'click',track:'audio-3',startFrame:133,durationFrames:45},
    {...sound,id:'bell',track:'audio-4',startFrame:150,durationFrames:45,volume:0},
  ] as typeof sequence.clips;
  const mix={...sequence,clips};
  const overview=montageOverview(mix);
  assert.deepEqual([overview.end,overview.shots,overview.audio],[300,2,4]);
  assert.deepEqual(overview.pictures[0].clips.map(c=>[c.left,c.width]),[[0,50],[50,50]]);
  assert.deepEqual(overview.pictures[0].clips.map(c=>c.shot),[1,2]);
  const reversed=montageOverview({...mix,clips:[...clips].reverse()});
  assert.deepEqual(reversed.pictures[0].clips.map(c=>[c.id,c.shot]),[['a',1],['b',2]]);
  assert.deepEqual(overview.sounds.map(lane=>soundColor(lane.track)),['teal','violet','gold','sky']);
  assert.deepEqual(overview.sounds.map(lane=>lane.clips[0].width),[89,100,15,15]);
  assert.equal(overview.sounds[2].clips[0].left,13300/300);
  assert.deepEqual(overview.sounds[3].clips[0],{id:'bell',left:50,width:15,quiet:true});
  assert.equal(montageOverview({...sequence,clips:[]}).end,0);
  const twoSounds=montageOverview({...sequence,mutedAudioTracks:['audio'],clips:[sound,{...sound,id:'late',startFrame:210}]});
  assert.equal(twoSounds.pictures.length,0);
  assert.equal(twoSounds.sounds.length,1);
  assert.equal(twoSounds.audio,2);
  assert.ok(twoSounds.sounds[0].clips.every(c=>c.quiet));
  assert.equal(twoSounds.sounds[0].clips[1].left,70);
  const selected=focusTimelineClip(mix,'bell')!;
  assert.match(timelineSelectionLabel(selected,'fr',1.5,{volume:30},'Carillon'),/^Carillon · 1,5.*30/);
});

test('The small poster stays bounded for a long sequence and leaves empty time unpainted',()=>{
  const {data:sequence}=viewFixture();
  const clips=Array.from({length:120},(_,i)=>({...sequence.clips[0],id:'shot-'+i,startFrame:90*i}));
  const timeline={...sequence,clips:[...clips].reverse()};
  const original=structuredClone(timeline);
  const preview=montageOverview(timeline);
  assert.equal(preview.shots,120);
  assert.ok(preview.pictures[0].clips.every(c=>c.shot===undefined),'a representative frame is not an individual shot');
  assert.equal(preview.end,120*90);
  assert.deepEqual(preview.pictures[0].clips.map(c=>[c.left,c.width]),[[0,20],[20,20],[40,20],[60,20],[80,20]]);
  assert.deepEqual(timeline,original);
  const spaced=montageOverview({...sequence,clips:clips.slice(0,10).map((clip,i)=>({...clip,startFrame:i*180}))});
  assert.equal(spaced.pictures[0].clips.length,5);
  assert.ok(spaced.pictures[0].clips.every(c=>c.width===9000/spaced.end));
});

test('Show different picture and audio end times without changing another track',()=>{
  const {data:sequence}=viewFixture();
  const sound=sequence.clips.find(clip=>clip.kind==='audio')!;
  const endsAt=(end:number)=>({...sequence,clips:[...sequence.clips,{...sound,id:'music',startFrame:90,durationFrames:end-90}]});
  assert.equal(audioAfterPicture(undefined,'fr'),null);
  assert.equal(audioAfterPicture(sequence,'fr'),null);
  assert.equal(audioAfterPicture({...sequence,clips:[sound]},'fr'),null);
  assert.equal(audioAfterPicture(endsAt(180),'fr'),null);
  assert.deepEqual(audioAfterPicture(endsAt(181),'fr'),{picture:'0:06',audio:'0:06,03'});
  assert.deepEqual(audioAfterPicture(endsAt(300),'en'),{picture:'0:06',audio:'0:10'});
});

test('Trial distinguishes attaching from explicit placement and requests changes in chat',()=>{
  const guidance=trialDirection(true,true);
  assert.doesNotMatch(trialDirection(false,false),/Add to edit|Trim previews/);
  assert.match(guidance,/\+ in the chat attaches references/);
  assert.match(guidance,/Add to edit beside an attachment/);
  assert.match(guidance,/Select a shot or sound to link it to the message/);
  assert.match(guidance,/Hide edit keeps the draft/);
  assert.match(guidance,/Tools > Show edit/);
  assert.doesNotMatch(guidance,/thumbnail beside the message/);
  assert.match(guidance,/clear the clip/);
  assert.doesNotMatch(guidance,/layer owned sounds/);
  assert.match(trialDirection(false,true),/Overlapping audio is assigned to available tracks/);
  assert.doesNotMatch(trialDirection(false,false),/layer owned sounds|new track|Select a shot/);
  assert.match(guidance,/Trim previews a start or end cut until Apply/);
  assert.match(guidance,/Edit only that clip on explicit request/);
  assert.match(guidance,/Do not promise undo for every edit/);
  assert.match(guidance,/Preserve independent tracks/);
});

test('Development stays opt-in and a release preview follows the authenticated Studio view', t=>{
  const before=process.env;
  t.after(()=>{process.env=before;});
  process.env={};
  assert.equal(studioConversationTrialEnabled(),false);
  process.env.VERCEL_ENV='preview';
  assert.equal(studioConversationTrialEnabled(),false);
  const member=randomUUID();
  assert.equal(studioConversationTrialEnabled(member),true);
  process.env.STUDIO_MILO_TRIAL='false';
  assert.equal(studioConversationTrialEnabled(member),false);
  delete process.env.STUDIO_MILO_TRIAL;
  process.env.VERCEL_GIT_COMMIT_REF='codex/milo-studio-essai';
  assert.equal(studioConversationTrialEnabled(),false);
  assert.equal(studioConversationTrialEnabled(member),true);
  process.env.STUDIO_MILO_TRIAL='false';
  assert.equal(studioConversationTrialEnabled(),false);
  process.env.STUDIO_MILO_TRIAL='true';
  process.env.VERCEL_ENV='production';
  assert.equal(studioConversationTrialEnabled(),false);
});

test('Ideas rotate in threes, open an editable draft and stay aligned with capabilities',()=>{
  for(const locale of ['en','es','fr'] as const) {
    const ideas=conversationIdeas(locale,true,true);
    assert.equal(ideas.length%3,0);
    assert.equal(new Set(ideas.map(item=>item.id)).size,ideas.length);
    assert.ok(ideas.some(item=>item.id==='site'));
    assert.ok(!conversationIdeas(locale,false,true).some(item=>item.id==='site'));
    assert.ok(!conversationIdeas(locale,false,false).some(item=>item.id==='modify'));
  }
});

test('A selection labels visual and audio independently and survives exact retry without access URLs or titles',()=>{
  assert.equal(timelineFocusLabel(focus,'fr'),'Plan 2 à 0:03');
  assert.equal(timelineFocusLabel(focusTimelineClip(data,'sound')!,'fr'),'Son 1 à 0:00');
  assert.equal(timelineFocusLabel(focus,'en'),'Shot 2 at 0:03');
  assert.equal(timelineFocusLabel(focus,'es'),'Plano 2 en 0:03');
  assert.equal(timelineSelectionLabel(focus,'fr',4,{volume:30}),'Plan 2 · 4 s · Volume 30 %');
  assert.equal(timelineSelectionLabel(focus,'fr',4,{muted:true}),'Plan 2 · 4 s · Son coupé');
  assert.equal(timelineSelectionLabel(focus,'fr',4.5),'Plan 2 · 4,5 s');
  assert.equal(timelineSelectionLabel(focus,'en',4,{}),'Shot 2 · 4 s · Volume 100%');
  assert.equal(focusTimelineClip(data,'absent'),null);
  assert.equal(timelineFocusMatches({...focus,startFrame:100},data),false);
  assert.equal(JSON.stringify(focus).includes('Never'),false);
  const input={requestId:randomUUID(),timelineFocus:focus,message:'Raccourcis la fin.',references:[]};
  const turn={...input,reply:null,state:'failed' as const,retryable:true,quote:null,generation:null};
  assert.deepEqual(imageTurnInputSchema.parse(imageTurnRetryInput(turn)),input);
  assert.equal(imageTurnInputSchema.safeParse({...input,timelineFocus:{...focus,mediaUrl:'forbidden'}}).success,false);
});

test('Selected clip edits require a matching read, including after each successful write',()=>{
  const guard=createTimelineFocusGuard(focus,'mine');
  assert.throws(()=>guard.assertEdit(trim));
  guard.observe(read,{...read,ok:true,data});
  guard.assertEdit(trim);
  assert.throws(()=>guard.assertEdit({...trim,edit:{...trim.edit,clipId:'first'}}));
  assert.throws(()=>guard.assertEdit({...trim,sequenceId:'other'}));
  assert.throws(()=>guard.assertEdit({...trim,edit:{kind:'assemble',clips:[]}}));
  guard.observe(trim,{ok:true,action:'timeline.edit',data:{projectId:'mine',sequenceId:'main',revision:5,changed:true,totalFrames:150,clipCount:3,clip:null}});
  const again={...trim,expectedRevision:5};
  assert.throws(()=>guard.assertEdit(again));
  guard.observe(read,{...read,ok:true,data:{...data,revision:5}});
  guard.assertEdit(again);
  guard.observe(read,{...read,ok:true,data:{...data,revision:6}});
  assert.throws(()=>guard.assertEdit({...trim,expectedRevision:6}));
  createTimelineFocusGuard(undefined,'mine').assertEdit(trim);
});

test('Only the project that owns the requested cut can yield a receipt',()=>{
  const guard=createTimelineFocusGuard(focus,'mine');
  guard.observe(read,{...read,ok:true,data:{...data,projectId:'other'}});
  assert.throws(()=>guard.assertEdit(trim));
  guard.observe(read,{...read,ok:true,data});
  guard.assertEdit(trim);
  guard.observe(trim,{ok:true,action:'timeline.edit',data:{projectId:'other',sequenceId:'main',revision:5,changed:true,totalFrames:150,clipCount:3,clip:null}});
  assert.equal(guard.change(),undefined);
  guard.observe(read,{...read,ok:true,data:{...data,revision:5}});
  assert.throws(()=>guard.assertEdit({...trim,expectedRevision:5}));
});

test('A direct request can reveal only its own saved clip and never sets future selection',()=>{
  const saved={projectId:'mine',sequenceId:'main',revision:5,changed:true,totalFrames:150,clipCount:3,
    clip:{id:'last',startFrame:90,durationFrames:60,sourceInFrame:0}};
  const observe=(changes:Partial<typeof saved>,report=true)=>{
    const guard=createTimelineFocusGuard(undefined,'mine',report);
    guard.observe(read,{...read,ok:true,data});
    guard.observe(trim,{ok:true,action:'timeline.edit',data:{...saved,...changes}});
    return guard;
  };
  for(const invalid of [{changed:false},{sequenceId:'other'},{projectId:'other'},{revision:4},
    {clip:{...saved.clip,id:'first'}}]){
    const rejected=observe(invalid);
    assert.equal(rejected.savedEdit(),undefined);
    assert.equal(rejected.change(),undefined);
  }
  assert.equal(observe({},false).savedEdit(),undefined);
  const guard=observe({});
  assert.equal(guard.change()?.revision,5);
  const savedEdit=guard.savedEdit();
  assert.deepEqual(savedEdit,{sequenceId:'main',clipId:'last',revision:5,beforeRevision:4});
  const input={requestId:randomUUID(),message:'Shorten the second shot.',references:[]};
  const turn={...input,reply:'Done',state:'ready' as const,retryable:false,quote:null,generation:null,savedEdit,clipChange:guard.change()};
  assert.deepEqual(reviewTarget(turn,{...data,revision:5}),savedEdit);
  assert.equal(reviewTarget(turn,data),null);
  assert.equal(reviewTarget({...turn,state:'failed'},{...data,revision:5}),null);
  assert.equal(reviewTarget({...turn,timelineFocus:{...focus,clipId:'first'}},{...data,revision:5}),null);
  assert.equal(reviewTarget(turn,{...data,revision:5,clips:[]}),null);
  assert.equal(reviewTarget(turn,{...data,revision:6}),null);
  assert.deepEqual(imageTurnRetryInput(turn),input);
  assert.equal(imageTurnInputSchema.safeParse({...input,savedEdit}).success,false);
});

test('After reload, undo requires a matching receipt and every restored track',async()=>{
  const view=viewFixture();
  const guard=createTimelineFocusGuard(focus,'mine');
  guard.observe(read,{...read,ok:true,data});
  guard.assertEdit(trim);
  guard.observe(trim,{ok:true,action:'timeline.edit',data:{projectId:'mine',sequenceId:'main',revision:5,changed:true,totalFrames:150,clipCount:3,clip:null}});
  const receipt=guard.change();
  assert.ok(receipt);
  const items=applyConversationTimelineEdit(view.items,trim.edit,30,[]);
  const updated={...view,items,data:{...data,revision:5,clips:data.clips.map(clip=>clip.id==='last'?{...clip,durationFrames:60}:clip)}};
  assert.deepEqual((await confirmedMiloCut(updated,focus,receipt))?.undo,{...trim.edit,durationFrames:90});
  assert.equal(await confirmedMiloCut(updated,focus,{...receipt,beforeHash:'0'.repeat(64)}),null);
  assert.equal(await confirmedMiloCut(updated,{...focus,revision:5},receipt),null);
  assert.equal(await confirmedMiloCut(updated,focus,{...receipt,revision:6}),null);
  assert.equal(await confirmedMiloCut({...updated,items:items.map(item=>item.id==='sound'?{...item,startSec:1}:item)},focus,receipt),null);
});

test('Stale or forged clip hints never authorize writing another revision',()=>{
  for(const selection of [{...focus,position:1},{...focus,sequenceId:'other'},{...focus,revision:2},{...focus,kind:'audio' as const}]) {
    const guard=createTimelineFocusGuard(selection,'mine');
    guard.observe(read,{...read,ok:true,data});
    assert.throws(()=>guard.assertEdit(trim));
  }
});

test('Fit shows arbitrary durations without unbounded labels, zoom restores the editing scale',()=>{
  for(const duration of [0,1.25,45,210,900,3600,86400]){
    const {scale,width,tick}=timelineScale(duration,338,true);
    assert.ok(scale>0 && duration*scale<=width+1e-8);
    assert.ok(width/(tick*scale)<8);
  }
  assert.equal(timelineClock(210),'3:30');
  assert.equal(editClock(7.5,'fr'),'0:07,50');
  assert.equal(editClock(7+1/30,'en'),'0:07.03');
  assert.equal(editClock(46/24,'es',true),'0:01,92');
  assert.equal(editClock(60,'fr'),'1:00');
  assert.equal(editClock(60,'fr',true),'1:00,00');
  assert.equal(timelineScale(210,640,false).scale,34);
});

test('Undo uses only an exactly reversible cut and the acknowledged revision',()=>{
  const view=viewFixture();
  const cut=reversibleCut(view,trim.edit);
  assert.ok(cut);
  const history={...cut,revision:5,direction:'undo' as const};
  const changed={...view,items:applyConversationTimelineEdit(view.items,trim.edit,30,[]),data:{...data,revision:5}};
  assert.equal(availableCut(view,history),null);
  assert.equal(availableCut(changed,history),history);
  assert.equal(availableCut({...changed,data:{...changed.data,revision:6}},history),null);
  assert.equal(availableCut({...changed,data:{...changed.data,projectId:'other'}},history),null);
  assert.equal(availableCut({...changed,items:changed.items.slice(1)},history),null);
  assert.equal(reversibleCut({...view,data:{...data,lockedTracks:['video']}},trim.edit),null);
  assert.equal(reversibleCut(view,{kind:'remove',clipId:'last'}),null);
  assert.ok(reversibleCut(view,{kind:'gain',volume:25,clipId:'sound'}));
});

test('A focused correction goes to the director with a real selection, without forcing a film estimate',async()=>{
  const stop = new Error('offline stop');
  const direct = createStudioConversationDirector({mediaEnabled:true,editingEnabled:true,createResponse:async params=>{
    assert.match(String(params.instructions),/only that clip/);
    assert.match(JSON.stringify(params.input),/Selected timeline clip/);
    assert.doesNotMatch(JSON.stringify(params.input),/Never put/);
    assert.notDeepEqual(params.tool_choice,{type:'function',name:'pricing_compare'});
    throw stop;
  }});
  await assert.rejects(direct({message:'Que proposes-tu pour ce plan ?',timelineFocus:focus,references:[],history:[],
    project:{name:'Film',revision:4,memory:{revision:0,brief:'',decisions:[]}},
    checkpoint:async(_,create)=>create(),execute:async()=>{throw new Error('No action requested');}}),error=>error===stop);
});

test('The new chat gives a compact first answer without suggesting unavailable tools',()=>{
  for(const editing of [true,false]){
    const instructions=trialDirection(false,editing);
    assert.match(instructions,/short paragraphs instead of tables/);
    assert.match(instructions,/one concise timed entry per sequence/);
    assert.match(instructions,/one sentence per entry/);
    assert.match(instructions,/unless .*detail is requested/);
    assert.match(instructions,/visual storyboard separately/);
    assert.match(instructions,/never claim.*without evidence/i);
    assert.doesNotMatch(instructions,/Mac preview|paid media generation.*disabled here/i);
  }
});

test('Production opens to each authenticated Studio account with no list or client opt-in',t=>{
  const before=process.env;
  t.after(()=>{process.env=before;});
  for(const runtime of [{VERCEL_ENV:'production'},{NODE_ENV:'production'}]){
    process.env={...runtime};
    const first=randomUUID(),second=randomUUID();
    assert.equal(studioConversationTrialEnabled(first),true);
    assert.equal(studioConversationTrialEnabled(second),true);
    for(const invalid of [undefined,'','guest','*',first+'-invalid']){
      assert.equal(studioConversationTrialEnabled(invalid),false);
    }
    for (const disabled of ['false','0','', 'invalid']) {
      process.env.STUDIO_MILO_TRIAL=disabled;
      assert.equal(studioConversationTrialEnabled(first),false);
      assert.equal(studioConversationTrialEnabled(second),false);
    }
  }
});

test('An optional operations restriction cannot widen access and the off switch wins',t=>{
  const before=process.env;
  t.after(()=>{process.env=before;});
  const owner=randomUUID(),other=randomUUID(),listed=randomUUID();
  process.env={VERCEL_ENV:'production',STUDIO_MILO_TRIAL:'true',VERCEL_GIT_COMMIT_REF:'codex/milo-studio-essai'};
  assert.equal(studioConversationTrialEnabled(owner),true);
  for(const entry of ['*','all',owner.slice(1),owner+'-suffix',owner+',*',owner+',',owner+';'+other,'']){
    process.env.STUDIO_MILO_ROLLOUT_IDS=entry;
    assert.equal(studioConversationTrialEnabled(owner),false,'A malformed list must stay closed');
  }
  process.env.STUDIO_MILO_ROLLOUT_IDS=listed+', '+owner.toUpperCase();
  assert.equal(studioConversationTrialEnabled(),false);
  assert.equal(studioConversationTrialEnabled(other),false);
  assert.equal(studioConversationTrialEnabled(''),false);
  assert.equal(studioConversationTrialEnabled(owner),true);
  assert.equal(studioConversationTrialEnabled(listed),true);
  process.env.STUDIO_MILO_TRIAL='false';
  assert.equal(studioConversationTrialEnabled(owner),false);
  delete process.env.STUDIO_MILO_TRIAL;
  delete process.env.STUDIO_MILO_ROLLOUT_IDS;
  assert.equal(studioConversationTrialEnabled(owner),true);
});

test('The server carries its view into the assistant without exposing identifiers or changing the tools',async t=>{
  const before=process.env;
  t.after(()=>{process.env=before;});
  const owner=randomUUID();
  process.env={VERCEL_ENV:'production',STUDIO_MILO_ROLLOUT_IDS:owner};
  const seen:string[][]=[];
  for(const trialView of [true,false]){
    const stop=new Error('offline inspection');
    const direct=createStudioConversationDirector({trialView,mediaEnabled:true,editingEnabled:true,createResponse:async params=>{
      assert.equal(String(params.instructions).includes('one concise timed entry per sequence'),trialView);
      assert.doesNotMatch(JSON.stringify(params),new RegExp(owner));
      seen.push((params.tools??[]).map(tool=>tool.type==='function'?tool.name:tool.type).sort());
      throw stop;
    }});
    await assert.rejects(direct({message:'Aide-moi à préparer un storyboard pour mon café.',references:[],history:[],
      project:{name:'Café',revision:4,memory:{revision:0,brief:'',decisions:[]}},
      checkpoint:async(_,create)=>create(),execute:async()=>{throw new Error('No action requested');}}),error=>error===stop);
  }
  assert.ok(seen[0].length>0);
  assert.deepEqual(seen[0],seen[1]);
});

test('a production worker without Vercel metadata uses the same restrictions as the site',t=>{
  const before=process.env;
  t.after(()=>{process.env=before;});
  const owner=randomUUID(),other=randomUUID();
  process.env={NODE_ENV:'production',STUDIO_MILO_TRIAL:'true'};
  assert.equal(studioConversationTrialEnabled(),false);
  assert.equal(studioConversationTrialEnabled(owner),true);
  process.env.STUDIO_MILO_ROLLOUT_IDS=owner;
  assert.equal(studioConversationTrialEnabled(owner),true);
  assert.equal(studioConversationTrialEnabled(other),false);
});
