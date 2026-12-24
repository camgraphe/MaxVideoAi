import assert from 'node:assert/strict';
import test from 'node:test';
import { mountStoryboard } from './helpers/storyboard-workspace-fixture';

const generated = {ok:true,mode:'i2i',jobId:'A-board',images:[{url:'https://example.invalid/A-board.png',width:1920,height:1080}],pricing:{totalCents:42,currency:'USD'}};

test('Storyboard discards private brief, selected media and history on A to B and logout', async()=>{
  const f=await mountStoryboard();
  try{
    await f.edit('Private A brief');
    await f.w.fx.act(async()=>f.w.resultPanel.onSelectRecentOutput(f.w.resultPanel.recentOutputs[0]));
    await f.auth('account-B');
    assert.equal(f.w.builder.prompt.subject,'');
    assert.equal(f.w.resultPanel.selectedImage,null);
    assert.deepEqual(Array.from(f.w.resultPanel.recentOutputs,(x:any)=>x.id),['account-B-output']);
    assert.ok(f.w.frames.filter((x:any)=>x.user==='account-B').every((x:any)=>!x.subject&&!x.history.includes('account-A-output')&&!x.selected));
    await f.edit('B brief');await f.auth(null);
    assert.equal(f.w.builder.prompt.subject,'');assert.equal(f.w.resultPanel.selectedImage,null);
    assert.equal(f.w.resultPanel.recentOutputs.length,0);
  }finally{await f.close();}
});

test('a late A history response cannot populate B or clear the newer B loading state', async()=>{
  const f=await mountStoryboard({holdHistory:true});
  try{
    const a=f.w.requests.find((x:any)=>x.url.includes('recent-outputs'));
    await f.auth('account-B');
    await f.respond(a,{ok:true,outputs:[{id:'A',jobId:'A',url:'https://example.invalid/A.png'}]});
    assert.equal(f.w.resultPanel.recentOutputs.length,0);
    assert.equal(f.w.resultPanel.recentOutputsLoading,true);
    const b=f.w.requests.filter((x:any)=>x.url.includes('recent-outputs')).at(-1);
    await f.respond(b,{ok:true,outputs:[{id:'B',jobId:'B',url:'https://example.invalid/B.png'}]});
    assert.deepEqual(Array.from(f.w.resultPanel.recentOutputs,(x:any)=>x.id),['B']);
    assert.equal(new Headers(a.init.headers).get('Authorization'),'Bearer token-account-A');
    assert.equal(a.init.signal.aborted,true);
  }finally{await f.close();}
});

test('a late board cannot populate B or start another image request when Kling is selected', async()=>{
  const f=await mountStoryboard();
  try{
    await f.edit('A scene');await f.w.fx.act(async()=>f.w.resultPanel.onDestinationChange('kling-v4'));
    await f.w.fx.act(async()=>f.w.builder.submission.onGenerate());
    const a=f.w.requests.find((x:any)=>x.url==='/api/images/generate');assert.ok(a);
    await f.auth('account-B');await f.respond(a,generated);
    assert.equal(f.w.resultPanel.selectedImage,null);
    assert.equal(f.w.requests.filter((x:any)=>x.url==='/api/images/generate').length,1);
    assert.equal(new Headers(a.init.headers).get('Authorization'),'Bearer token-account-A');
    assert.equal(a.init.signal.aborted,true);
  }finally{await f.close();}
});

test('token refresh preserves the draft and selection but the next action uses the current explicit token',async()=>{
  const f=await mountStoryboard();
  try{
    await f.edit('Same-account brief');await f.w.fx.act(async()=>f.w.resultPanel.onSelectRecentOutput(f.w.resultPanel.recentOutputs[0]));
    const reads=f.w.requests.length;
    await f.auth('account-A',false,'refreshed-A');
    assert.equal(f.w.builder.prompt.subject,'Same-account brief');assert.ok(f.w.resultPanel.selectedImage);
    assert.equal(f.w.requests.length,reads);
    await f.w.fx.act(async()=>f.w.builder.submission.onGenerate());
    const a=f.w.requests.find((x:any)=>x.url==='/api/images/generate');
    assert.equal(new Headers(a.init.headers).get('Authorization'),'Bearer refreshed-A');
    await f.respond(a,generated);assert.equal(f.w.resultPanel.selectedImage.url,'https://example.invalid/A-board.png');
  }finally{await f.close();}
});

test('upload preparation started by A is not dispatched under B',async()=>{
  const f=await mountStoryboard();
  try{
    let prepared:(file:File)=>void=()=>{};f.w.prepareUpload=()=>new Promise(resolve=>prepared=resolve);
    const file=new f.w.File(['image'],'A.png',{type:'image/png'});let upload:Promise<void>;
    await f.w.fx.act(async()=>{upload=f.w.builder.references.onFile(f.w.builder.references.field,file,0);});
    await f.auth('account-B');await f.w.fx.act(async()=>prepared(file));await f.tick();
    const uploads=f.w.requests.filter((x:any)=>x.url==='/api/uploads/image');
    if(uploads.length)await f.respond(uploads[0],{ok:true,asset:{url:'https://example.invalid/A.png'}});
    await upload!;assert.equal(uploads.length,0);
    assert.equal(f.w.builder.references.assets[f.w.builder.references.field.id][0],null);
  }finally{await f.close();}
});


test('apply to generator writes a handoff only in the confirmed account namespace',async()=>{
  const f=await mountStoryboard();
  try{
    await f.w.fx.act(async()=>f.w.resultPanel.onSelectRecentOutput(f.w.resultPanel.recentOutputs[0]));
    await f.w.fx.act(async()=>f.w.resultPanel.onDestinationChange('seedance-2-6'));
    await f.w.fx.act(async()=>f.w.resultPanel.onApplyToGenerator());
    const base='maxvideoai.storyboard.generatorHandoff.v1';
    assert.equal(f.w.sessionStorage.getItem(base),null);
    assert.equal(JSON.parse(f.w.sessionStorage.getItem(base+':account-A')).imageUrl,'https://example.invalid/account-A.png');
    await f.auth('account-B');assert.equal(f.w.resultPanel.selectedImage,null);
    assert.equal(f.w.sessionStorage.getItem(base+':account-B'),null);
  }finally{await f.close();}
});


test('a Kling preset is a prompt choice and cannot start, hide or debit another image',async()=>{
  const f=await mountStoryboard();
  try{
    await f.edit('Kling scene');
    const before = f.w.requests.filter((x:any)=>x.url==='/api/images/estimate').length;
    await f.w.fx.act(async()=>f.w.resultPanel.onDestinationChange('kling-v4'));
    assert.equal(f.w.requests.filter((x:any)=>x.url==='/api/images/estimate').length,before);
    await f.w.fx.act(async()=>f.w.builder.submission.onGenerate());
    const board=f.w.requests.find((x:any)=>x.url==='/api/images/generate');
    const input=JSON.parse(board.init.body);
    assert.deepEqual(input.metadata.storyboard,{role:'board'});
    assert.equal(input.numImages,1);
    assert.equal(input.engineId,'gpt-image-2-6-sunburst');
    await f.respond(board,generated);
    assert.equal(f.w.resultPanel.klingFirstFrame,null);
    assert.equal(f.w.localStorage.length,0);
    assert.equal(f.w.requests.filter((x:any)=>x.init.method==='PATCH').length,0);
    assert.equal(f.w.builder.submission.running,false);
    await f.w.fx.act(async()=>f.w.resultPanel.onApplyToGenerator(false,false));
    const handoff=JSON.parse(f.w.sessionStorage.getItem('maxvideoai.storyboard.generatorHandoff.v1:account-A'));
    assert.equal(handoff.engineId,'kling-v4');
    assert.equal(handoff.mode,'ref2v');
    assert.equal(handoff.imageUrl,generated.images[0].url);
    assert.equal(handoff.startFrameImageUrl,null);
    assert.equal(f.w.requests.filter((x:any)=>x.url==='/api/images/generate').length,1);
  }finally{await f.close();}
});

test('a universal board can be written and saved but cannot dispatch a default engine',async()=>{
  const f=await mountStoryboard();
  try {
    await f.edit('A boat on a canal');
    await f.w.fx.act(async()=>f.w.resultPanel.brief.setDuration(12));
    await f.w.fx.act(async()=>f.w.builder.output.onLengthPresetSelect('long'));
    assert.equal(f.w.resultPanel.durationSec,12);
    assert.equal(f.w.resultPanel.script.cuts.at(-1),12);
    assert.equal(f.w.resultPanel.script.cuts.length,9);
    await f.w.fx.act(async()=>f.w.builder.submission.onGenerate());
    const board=f.w.requests.find((x:any)=>x.url==='/api/images/generate');
    await f.respond(board,generated);
    assert.equal(f.w.resultPanel.destination,'universal');
    assert.equal(f.w.resultPanel.durationSec,12);
    await f.w.fx.act(async()=>{assert.equal(await f.w.resultPanel.onApplyToGenerator(),false);});
    assert.equal(f.w.sessionStorage.getItem('maxvideoai.storyboard.generatorHandoff.v1:account-A'),null);
    assert.equal(f.w.requests.filter((x:any)=>x.url==='/api/images/generate').length,1);
  }finally{await f.close();}
});

test('an edit on a historical board sends its original to Sunburst with the displayed quote', async () => {
  const f = await mountStoryboard();
  try {
    const original = f.w.resultPanel.recentOutputs[0];
    await f.w.fx.act(async () => f.w.resultPanel.onSelectRecentOutput(original));
    assert.equal(Boolean(f.w.resultPanel.editRate(0).pricing), true);
    await f.w.fx.act(async () => f.w.resultPanel.onApplyEdit({ instruction: 'Make the jacket blue' }, f.w.resultPanel.script));
    const request = f.w.requests.find((x: { url: string }) => x.url === '/api/images/generate');
    const payload = JSON.parse(request.init.body);
    assert.equal(payload.engineId, 'gpt-image-2-6-sunburst');
    assert.equal(payload.source, 'storyboard_edit');
    assert.deepEqual(payload.imageUrls, [original.url]);
    assert.match(payload.prompt, /Make the jacket blue/);
    await f.respond(request, generated);
    assert.notEqual(f.w.resultPanel.selectedImage.url, original.url);
  } finally {
    await f.close();
  }
});

test('a recovered board stays a single paid image even with a Kling destination', async () => {
  const f = await mountStoryboard();
  try {
    await f.edit('Kling scene');
    await f.w.fx.act(async () => f.w.resultPanel.onDestinationChange('kling-v4'));
    await f.w.fx.act(async () => f.w.builder.submission.onGenerate());
    const submissions = () => f.w.requests.filter((r: { url: string }) => r.url === '/api/images/generate');
    const jobId = JSON.parse(submissions()[0].init.body).jobId;
    await f.respond(submissions()[0], {
      ok: false, jobId, error: { code: 'provider_outcome_ambiguous', message: 'Awaiting recovery' },
    }, 503);
    const lookup = f.w.requests.find((r: { url: string }) => r.url === `/api/jobs/${jobId}`);
    assert.ok(lookup);
    assert.equal(new Headers(lookup.init.headers).get('Authorization'), 'Bearer token-account-A');
    assert.equal(submissions().length, 1);
    await f.respond(lookup, { ok: true, jobId, status: 'completed', imageRenders: generated.images, pricing: generated.pricing });
    assert.equal(submissions().length, 1);
    assert.equal(f.w.builder.submission.running, false);
    assert.equal(f.w.resultPanel.selectedImage.url, generated.images[0].url);
  } finally {
    await f.close();
  }
});

test('a save started under A keeps its token and ignores a late failure under B',async()=>{
  const f=await mountStoryboard();
  try{
    await f.w.fx.act(async()=>f.w.resultPanel.onSelectRecentOutput(f.w.resultPanel.recentOutputs[0]));
    await f.w.fx.act(async()=>f.w.resultPanel.onSave());
    const save=f.w.requests.find((x:any)=>x.url==='/api/media-library/ensure');
    assert.equal(new Headers(save.init.headers).get('Authorization'),'Bearer token-account-A');
    await f.auth('account-B');await f.respond(save,{ok:false,error:'A save failed'},500);
    assert.equal(f.w.builder.submission.error,null);assert.equal(f.w.resultPanel.saving,false);
  }finally{await f.close();}
});

test('token renewal during board generation reaches the next same-account save',async()=>{
  const f=await mountStoryboard();try{
    await f.edit('Kling scene');await f.w.fx.act(async()=>f.w.resultPanel.onDestinationChange('kling-v4'));
    await f.w.fx.act(async()=>f.w.builder.submission.onGenerate());
    const board=f.w.requests.find((x:any)=>x.url==='/api/images/generate');
    await f.auth('account-A',false,'renewed-board-A');await f.respond(board,generated);
    assert.equal(f.w.requests.filter((x:any)=>x.url==='/api/images/generate').length,1);
    await f.w.fx.act(async()=>f.w.resultPanel.onSave());
    const save=f.w.requests.find((x:any)=>x.init.method==='POST' && !x.url.includes('/api/images'));
    assert.ok(save);
    assert.equal(new Headers(save.init.headers).get('Authorization'),'Bearer renewed-board-A');
    await f.respond(save,{ok:true});assert.equal(f.w.builder.submission.running,false);
  }finally{await f.close();}
});

test('upload dispatch after local preparation uses the renewed token of the same account',async()=>{
  const f=await mountStoryboard();try{
    let prepared:(file:File)=>void=()=>{};f.w.prepareUpload=()=>new Promise(resolve=>prepared=resolve);
    const file=new f.w.File(['image'],'reference.png',{type:'image/png'});let pending:Promise<void>;
    await f.w.fx.act(async()=>{pending=f.w.builder.references.onFile(f.w.builder.references.field,file,0);});
    await f.auth('account-A',false,'renewed-upload-A');await f.w.fx.act(async()=>prepared(file));await f.tick();
    const upload=f.w.requests.find((x:any)=>x.url==='/api/uploads/image');
    assert.equal(new Headers(upload.init.headers).get('Authorization'),'Bearer renewed-upload-A');
    await f.respond(upload,{ok:true,asset:{url:'https://example.invalid/reference.png'}});await pending!;
    assert.equal(f.w.builder.references.assets[f.w.builder.references.field.id][0].status,'ready');
  }finally{await f.close();}
});


test('unresolved authentication does not double initial estimates or retire a same-account draft during refresh',async()=>{
  const f=await mountStoryboard({userId:null,loading:true});try{
    const estimates=()=>f.w.requests.filter((r:any)=>r.url==='/api/images/estimate');
    assert.equal(estimates().length,0,'the loading shell must not mount guest pricing');
    await f.auth('account-A');
    assert.equal(estimates().length,5,'three board options and non-binding estimates for one or two retouches');
    const edits = estimates().map((entry: any) => JSON.parse(entry.init.body)).filter((body: any) => body.source === 'storyboard_edit');
    assert.deepEqual(Array.from(edits, (e: any) => e.storyboardSelection), [{ frameCount: 6, quantity: 1 }, { frameCount: 6, quantity: 2 }]);
    assert.deepEqual(edits[0].referenceImageSizes, [{ width: 2560, height: 2160 }]);
    assert.equal(Boolean(f.w.resultPanel.editRate(1).pricing), false);
    await f.edit('Keep the current owned draft');
    await f.auth('account-A',true,'renewed-A');await f.auth('account-A',false,'renewed-A');
    assert.equal(f.w.builder.prompt.subject,'Keep the current owned draft');
    assert.equal(estimates().length,5,'same-account refresh must not remount pricing');
  }finally{await f.close();}
});

test('example is reversible, does not upload demo assets, and preserves each cut while switching shot counts', async () => {
  const f = await mountStoryboard({ userId: null });
  try {
    await f.edit('Keep this initial brief');
    await f.w.fx.act(async () => f.w.resultPanel.onToggleExample());
    assert.match(f.w.builder.prompt.subject, /courier/);
    await f.w.fx.act(async () => f.w.resultPanel.onDirectionChange(1, 'Pan left past the clock'));
    await f.w.fx.act(async () => f.w.builder.output.onLengthPresetSelect('long'));
    assert.equal(f.w.resultPanel.plan.shots.length, 8);
    assert.ok(f.w.resultPanel.plan.shots.every((shot: { direction: string }) => shot.direction));
    await f.w.fx.act(async () => f.w.builder.output.onLengthPresetSelect('medium'));
    assert.equal(f.w.resultPanel.plan.shots[1].direction, 'Pan left past the clock');
    await f.w.fx.act(async () => f.w.resultPanel.onToggleExample());
    assert.equal(f.w.builder.prompt.subject, 'Keep this initial brief');
    const publicCostsOnly = () => {
      assert.ok(f.w.requests.length >= 3);
      for (const request of f.w.requests) {
        assert.equal(request.url, '/api/images/estimate');
        assert.doesNotMatch(request.init?.body ?? '', /initial brief|Pan left|imageUrls|high-tide|tide-0/);
      }
    };
    publicCostsOnly();
    await f.w.fx.act(async () => f.w.builder.submission.onGenerate());
    publicCostsOnly();
    assert.ok(f.w.document.querySelector('[role=dialog]'));
  } finally { await f.close(); }
});

test('a completed board keeps its own shot directions and dialogue across video targets with no new charge', async () => {
  const f = await mountStoryboard();
  try {
    await f.edit('The last train');
    await f.w.fx.act(async () => f.w.resultPanel.onDirectionChange(3, 'Pan left past the clock'));
    await f.w.fx.act(async () => f.w.builder.prompt.onDialogueChange('Wait for me!'));
    await f.w.fx.act(async () => f.w.builder.submission.onGenerate());
    const renders = () => f.w.requests.filter((entry: { url: string }) => entry.url === '/api/images/generate');
    const body = JSON.parse(renders()[0].init.body);
    assert.deepEqual(body.metadata.storyboard, { role: 'board' });
    assert.match(body.prompt, /Shot 4 direction: Pan left past the clock/);
    assert.equal(body.imageUrls.length, 1, 'only a blank layout is sent without user references');
    await f.respond(renders()[0], generated);
    await f.edit('New unrelated brief');
    await f.w.fx.act(async () => f.w.builder.prompt.onDialogueChange('Private new words'));
    for (const id of ['happywan', 'wan-3', 'kling-v4', 'seedance-2-6']) {
      await f.w.fx.act(async () => f.w.resultPanel.onDestinationChange(id));
      await f.w.fx.act(async () => f.w.resultPanel.onApplyToGenerator());
      const saved = JSON.parse(f.w.sessionStorage.getItem('maxvideoai.storyboard.generatorHandoff.v1:account-A'));
      assert.equal(saved.engineId, id);
      assert.equal(saved.startFrameImageUrl, null);
      assert.match(saved.prompt, /Pan left past the clock/);
      assert.match(saved.prompt, /Wait for me!/);
      assert.doesNotMatch(saved.prompt, /Private new words|unrelated brief/);
    }
    assert.equal(renders().length, 1);
    await f.w.fx.act(async () => f.w.resultPanel.onSelectRecentOutput(f.w.resultPanel.recentOutputs[0]));
    await f.w.fx.act(async () => f.w.resultPanel.onDestinationChange('happywan'));
    await f.w.fx.act(async () => f.w.resultPanel.onApplyToGenerator());
    const saved = JSON.parse(f.w.sessionStorage.getItem('maxvideoai.storyboard.generatorHandoff.v1:account-A'));
    assert.doesNotMatch(saved.prompt, /Private new words|unrelated brief|Wait for me|clock/);
  } finally { await f.close(); }
});

test('one-use guest storyboard continuation restores text and settings without files, automatic generation or account leakage', async () => {
  const { stageGuestCreation } = await import('../frontend/lib/guest-creation-continuation');
  const f = await mountStoryboard({ userId: null });
  const scene = { subject: 'A new guest scene', action: 'Starting on the platform', visualNotes: 'Teal', dialogue: 'All aboard',
    miloMessage: 'Show her looking back.',
    style: 'ugc', byLength: { 4: ['A', 'B', 'C', 'D'], 8: ['1','2','3','4','5','6','7','8'] } };
  const prompt = { base: 'Initial text', text: 'My edited script' };
  const draft = { brief: scene, miloSelection:[3], prompt, previous: null, length: 'short', orientation: 'portrait', tier: 'hd', bundle: 'kling', destination: 'kling-v4' };
  try {
    assert.equal(stageGuestCreation(f.w.sessionStorage, '/app/tools/storyboard', JSON.stringify(draft), 'single-token'), true);
    f.w.history.replaceState({}, '', '/app/tools/storyboard?continueDraft=single-token');
    await f.auth('account-A');
    assert.equal(f.w.builder.prompt.subject, scene.subject);
    assert.equal(f.w.builder.output.storyboardOrientation, 'portrait');
    assert.equal(f.w.builder.output.storyboardTier, 'hd');
    assert.equal(f.w.builder.target, undefined);
    assert.equal(f.w.resultPanel.brief.layout, 'visual');
    assert.equal(f.w.resultPanel.destination, 'kling-v4');
    assert.equal(f.w.resultPanel.review.current.prompts['kling-v4'].text, prompt.text);
    assert.equal(f.w.resultPanel.plan.shots[0].direction, 'A');
    assert.equal(f.w.resultPanel.plan.shots.length, 4);
    assert.equal(f.w.resultPanel.brief.miloMessage, scene.miloMessage);
    assert.deepEqual(Array.from(f.w.resultPanel.guestTarget.shots), [3]);
    await f.w.fx.act(async () => f.w.resultPanel.guestTarget.consume());
    assert.equal(f.w.resultPanel.guestTarget, undefined);
    await f.w.fx.act(async () => f.w.builder.output.onLengthPresetSelect('long'));
    assert.equal(f.w.resultPanel.review.current, undefined);
    assert.equal(f.w.resultPanel.plan.shots[7].direction, '8');
    assert.equal(f.w.location.search, '');
    assert.equal(f.w.requests.some((r: any) => r.url === '/api/images/generate'), false);
    await f.auth('account-B');
    assert.equal(f.w.builder.prompt.subject, '');
    f.w.history.replaceState({}, '', '/app/tools/storyboard?continueDraft=single-token');
    await f.auth('account-C');
    assert.equal(f.w.builder.prompt.subject, '');
    assert.equal(f.w.resultPanel.guestTarget, undefined);
    stageGuestCreation(f.w.sessionStorage, '/app/tools/storyboard', JSON.stringify({ ...draft, miloSelection: [6] }), 'invalid-target');
    f.w.history.replaceState({}, '', '/app/tools/storyboard?continueDraft=invalid-target');
    await f.auth('account-with-short-grid');
    assert.equal(f.w.resultPanel.guestTarget, undefined);
    assert.equal(f.w.resultPanel.brief.miloMessage, scene.miloMessage);
    const untrusted = { ...draft, imageUrl: 'https://private.invalid/other-account.jpg', pricingSnapshot: { totalCents: 0 } };
    stageGuestCreation(f.w.sessionStorage, '/app/tools/storyboard', JSON.stringify(untrusted), 'malformed');
    f.w.history.replaceState({}, '', '/app/tools/storyboard?continueDraft=malformed');
    await f.auth('account-D');
    assert.equal(f.w.builder.prompt.subject, '');
    assert.equal(f.w.resultPanel.selectedImage, null);
  } finally { await f.close(); }
});

test('selective edits and three linked sheets keep exact originals and independent, locally timed prompts', async () => {
  const f = await mountStoryboard();
  const renders = () => f.w.requests.filter((entry: { url: string }) => entry.url === '/api/images/generate');
  const request = (n: number) => JSON.parse(renders()[n].init.body);
  const act = f.w.fx.act;
  const finish = async (n: number) => f.respond(renders()[n], {
    ...generated, jobId: 'sheet-' + n, images: [{ url: 'https://example.invalid/sheet-' + n + '.png', width: 3840, height: 1600 }],
  });
  try {
    await f.edit('Courier at the station');
    await act(async () => f.w.resultPanel.onDirectionChange(5, 'Look out of the window'));
    await act(async () => f.w.builder.prompt.onDialogueChange('Wait for me!'));
    await act(async () => f.w.builder.submission.onGenerate());
    await finish(0);
    const cuts = [0, 1, 3.5, 5, 6.5, 8, 10];
    await act(async () => f.w.resultPanel.onApplyEdit({ instruction: 'Darken the sky', panels: [1, 5] }, { ...f.w.resultPanel.script, cuts }));
    assert.deepEqual(request(1).storyboardOperation, { kind: 'edit', parentJobId: 'sheet-0', panels: [1, 5], render: 'selection' });
    assert.match(request(1).prompt, /Only replace panel 1 \(row 1, column 1\), panel 5 \(row 2, column 2\)/);
    assert.deepEqual(request(1).imageUrls, ['https://example.invalid/sheet-0.png']);
    await finish(1);
    assert.deepEqual([...f.w.resultPanel.board.cuts], cuts);
    assert.equal(f.w.resultPanel.board.sequence.number, 1);
    await act(async () => f.w.resultPanel.onContinue());
    assert.equal(f.w.resultPanel.previous.jobId, 'sheet-1');
    assert.equal(f.w.builder.prompt.dialogue, '');
    assert.equal(f.w.builder.prompt.subject, '');
    await act(async () => f.w.resultPanel.onCancelContinue());
    assert.equal(f.w.resultPanel.selectedImage.url, 'https://example.invalid/sheet-1.png');
    assert.equal(f.w.builder.prompt.subject, 'Courier at the station');
    await act(async () => f.w.resultPanel.onContinue());
    await act(async () => f.w.builder.output.onLengthPresetSelect('long'));
    assert.equal(f.w.resultPanel.durationSec, 10, 'the grid no longer owns duration');
    await act(async () => f.w.resultPanel.brief.setDuration(15));
    await act(async () => f.w.resultPanel.onDestinationChange('happywan'));
    await f.edit('A storm moves over the train');
    assert.equal(renders().length, 2);
    await act(async () => f.w.builder.submission.onGenerate());
    assert.deepEqual(request(2).storyboardOperation, { kind: 'continue', parentJobId: 'sheet-1' });
    assert.match(request(2).imageUrls[0], /template-visual-8\.png$/);
    assert.equal(request(2).imageUrls[1], 'https://example.invalid/sheet-1.png');
    assert.match(request(2).prompt, /AFTER its last shot \(panel 6, bottom right\)/);
    assert.match(request(2).prompt, /Look out of the window/);
    assert.doesNotMatch(request(2).prompt, /Wait for me/);
    await finish(2);
    assert.equal(f.w.resultPanel.board.sequence.startSec, 10);
    assert.equal(f.w.resultPanel.board.sequence.number, 2);
    assert.equal(f.w.resultPanel.durationSec, 15);
    await act(async () => f.w.resultPanel.onApplyToGenerator(false, false, '[0–15 s] Exact custom text'));
    const saved = JSON.parse(f.w.sessionStorage.getItem('maxvideoai.storyboard.generatorHandoff.v1:account-A'));
    assert.equal(saved.prompt, '[0–15 s] Exact custom text');
    assert.equal(saved.imageUrl, 'https://example.invalid/sheet-2.png');
    assert.equal(saved.durationSec, 15);
    await act(async () => f.w.resultPanel.onContinue());
    await f.edit('She reaches the next station');
    await act(async () => f.w.builder.submission.onGenerate());
    await finish(3);
    assert.equal(f.w.resultPanel.board.sequence.startSec, 25);
    assert.equal(f.w.resultPanel.board.sequence.rootJobId, 'sheet-0');
    assert.equal(f.w.resultPanel.board.sequence.number, 3);
    assert.equal(request(3).imageUrls[1], 'https://example.invalid/sheet-2.png');
    await act(async () => f.w.resultPanel.onContinue());
    await f.auth('account-B');
    assert.ok(!f.w.resultPanel.previous);
    assert.ok(!f.w.resultPanel.board.sequence);
    assert.equal(f.w.builder.prompt.subject, '');
    assert.equal(renders().length, 4);
  } finally { await f.close(); }
});

test('Storyboard resolves a private Activity or Create return link once, including boards outside page one', async () => {
  for (const recent of [true, false]) {
    const f = await mountStoryboard({ holdHistory: true, search: '?lang=fr&job=older-board' });
    const output = { id: 'output', jobId: 'older-board', kind: 'image', url: 'https://example.invalid/older-board.png',
      width: 3840, height: 1600, storyboard: { frameCount: 6, durationSec: 10, orientation: 'landscape',
        subject: 'At the station', script: { cuts: [0,2.1,3.5,5,6.5,8,10], name: 'Board from Activity',
          destination: { target: 'happywan', opening: false, resolution: '1080p' } } } };
    try {
      const reads = () => f.w.requests.filter((row: any) => row.url.includes('recent-outputs'));
      await f.respond(reads()[0], { ok: true, outputs: recent ? [output] : [] });
      if (!recent) {
        assert.match(reads()[1].url, /kind=image&surface=storyboard&jobId=older-board/);
        assert.equal(reads()[1].init.headers.Authorization, 'Bearer token-account-A');
        await f.respond(reads()[1], { ok: true, outputs: [output] });
      }
      assert.equal(reads().length, recent ? 1 : 2);
      assert.equal(f.w.resultPanel.selectedImage.url, output.url);
      assert.equal(f.w.resultPanel.destination, 'happywan');
      assert.equal(f.w.resultPanel.script.name, 'Board from Activity');
      assert.equal(f.w.resultPanel.script.destination.resolution, '1080p');
      assert.equal(f.w.location.search, '?lang=fr');
      await f.w.fx.act(async () => f.w.resultPanel.onApplyToGenerator());
      assert.equal(f.w.location.search, '?lang=fr&job=older-board');
      assert.doesNotMatch(f.w.navigations.at(-1), /older-board|At.the.station|\.png/);
      assert.equal(f.w.requests.some((request: any) => request.url.includes('generate')), false);
    } finally { await f.close(); }
  }
});

test('Storyboard never substitutes another board for a missing deep link or starts a private lookup for a guest', async () => {
  const guest = await mountStoryboard({ userId: null, search: '?job=private' });
  try {
    assert.ok(!guest.w.requests.some((entry: any) => entry.url.includes('recent-outputs')));
    assert.equal(guest.w.resultPanel.selectedImage, null);
  } finally { await guest.close(); }
  const f = await mountStoryboard({ search: '?job=foreign-board&example=high-tide' });
  try {
    assert.equal(f.w.resultPanel.selectedImage, null);
    assert.match(f.w.builder.submission.error, /unavailable in this account/);
    assert.ok(!f.w.location.search.includes('job='));
    assert.equal(f.w.requests.filter((row: any) => row.url.includes('jobId=foreign-board')).length, 1);
  } finally { await f.close(); }
});

test('changing grid sizes keeps the most recent shots and dialogue even when skipping intermediate sizes', async () => {
  const f = await mountStoryboard({ userId:null });
  try {
    const resize = (size:string) => f.w.fx.act(async () => f.w.builder.output.onLengthPresetSelect(size));
    const direct = (shot:number, text:string) => f.w.fx.act(async () => f.w.resultPanel.onDirectionChange(shot - 1, text));
    const cue = { speaker:'Lou', line:'Let’s go.', sound:'', silent:false };
    await resize('long');
    await direct(5, 'High angle');
    await direct(8, 'Cut to black');
    await f.w.fx.act(async () => f.w.resultPanel.brief.onCues([null,null,null,null,cue,null,null,cue]));
    await resize('short');
    await direct(2, 'Reverse shot');
    await resize('medium');
    assert.equal(f.w.resultPanel.plan.shots[4].direction, 'High angle');
    assert.equal(f.w.resultPanel.brief.cues[4].line, cue.line);
    await direct(5, 'Low angle');
    await f.w.fx.act(async () => f.w.resultPanel.brief.onCues(Array(6).fill(null)));
    await resize('short');
    await resize('long');
    assert.equal(f.w.resultPanel.plan.shots[1].direction, 'Reverse shot');
    assert.equal(f.w.resultPanel.plan.shots[4].direction, 'Low angle');
    assert.equal(f.w.resultPanel.plan.shots[7].direction, 'Cut to black');
    assert.equal(f.w.resultPanel.brief.cues[4], null);
    assert.equal(f.w.resultPanel.brief.cues[7].line, cue.line);
  } finally { await f.close(); }
});

test('a public chapter opens the requested scene, keeps all three references and drops inherited directions on replacement', async () => {
  const f = await mountStoryboard({userId:null, search:'?example=high-tide&revision=rescue&film=45&orientation=portrait&board=2'});
  try {
    const current = () => f.w.resultPanel.brief;
    const select = (n: number) => f.w.fx.act(async () => current().openSample(n));
    assert.equal(current().sampleNumber, 2);
    assert.equal(current().canPreview, true);
    assert.equal(current().example.part, 'key');
    assert.equal(current().duration, 15);
    assert.equal(current().samplePages.length, 3);
    assert.equal(new Set(current().samplePages.map((p: any) => p.visualNotes)).size, 3);
    assert.equal(f.w.builder.output.storyboardOrientation, 'portrait');
    await select(1);
    assert.equal(current().example.rescue, true);
    await select(3);
    assert.equal(current().example.part, 'gate');
    assert.doesNotMatch(current().prompt.visualNotes, /station/i);
    await f.w.fx.act(async () => current().setDirection(3, 'Keep my own shot'));
    await f.edit('Two strangers cross a desert');
    assert.deepEqual([...current().directions], ['', '', '', 'Keep my own shot', '', '']);
    assert.equal(current().prompt.visualNotes, '');
    assert.equal(current().canPreview, false);
    await f.w.fx.act(async () => f.w.resultPanel.onNewBoard());
    assert.equal(f.w.location.search, '');
    assert.equal(current().samplePages.length, 0);
    assert.equal(current().sampleNumber, 1);
    assert.ok(f.w.requests.every((r:any) => r.url === '/api/images/estimate'));
  } finally { await f.close(); }
});
