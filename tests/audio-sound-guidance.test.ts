import test from 'node:test';
import assert from 'node:assert/strict';
import { newAudioDraft, buildAudioCreationRequest, repairAudioCreationDraft } from '../frontend/src/lib/audio-creation';
import { audioQualityOptions } from '../frontend/src/lib/audio-quality-options';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { audioSoundGuide, changeDirection, selectedDirection, acrossMusicVariants } from '../frontend/app/(core)/(workspace)/app/audio/_lib/audio-sound-guide';
import { audioCreationReusePatch } from '../frontend/app/(core)/(workspace)/app/audio/_lib/audio-creation-reuse';

for (const locale of ['fr','en','es']) test(locale+' editable suggestions can be changed individually without replacing a user’s words or lyrics', () => {
  for(const intent of ['song','music','sfx','ambience'] as const) {
    const initial = 'Keep these words.\nAnd keep this cue.';
    const guide = audioSoundGuide(locale);
    const groups = guide.options[intent];
    let prompt = initial;
    for (const group of groups) {
      assert.ok(group.values.length > 1);
      const [first, second] = group.values;
      const one = changeDirection(prompt,group,first);
      assert.ok(one.includes(first.text));
      assert.equal(selectedDirection(one,group),first.id);
      assert.equal(changeDirection(one,group,first),prompt);
      const two = changeDirection(one,group,second);
      assert.ok(two.includes(second.text) && !two.includes(first.text));
      assert.equal(selectedDirection(two,group),second.id);
      assert.ok(two.startsWith(initial));
      const manual = one + ' with my own ending.';
      assert.ok(changeDirection(manual,group,second).includes(manual));
      prompt = two;
    }
    const draft = {...newAudioDraft(intent),prompt,lyrics:'Let it rain'};
    const plan = audioQualityOptions(intent,draft)!;
    for(const level of [plan.quality,plan.eco]) {
      const body = buildAudioCreationRequest(intent,{...draft,...level},locale);
      assert.equal(body.prompt,prompt);
      assert.equal(body.lyrics,intent==='song'?'Let it rain':undefined);
      assert.equal(validateAudioGenerateRequest(body).prompt,prompt);
    }
  }
});

test('a change of musical arrangement preserves style, length and quality without overwriting an existing song', () => {
  const guide=audioSoundGuide('fr');
  const group=guide.options.music[0];
  const instrumental={...newAudioDraft('music'),durationSec:60,musicModel:'pro' as const,prompt:changeDirection('Silence avant le refrain.',group,group.values[0])};
  const emptySong = newAudioDraft('song');
  const song = acrossMusicVariants('song',instrumental,emptySong);
  assert.equal(song.durationSec,60);
  assert.equal(song.soundModel,'ace-step');
  assert.equal(song.prompt,instrumental.prompt);
  assert.equal(song.lyrics,'');
  const original = {...song,lyrics:'Quietly',prompt:'An old style.',durationSec:45};
  assert.deepEqual(acrossMusicVariants('song',instrumental,original),original);
  const singer = guide.options.song[1];
  const singing = {...song,lyrics:'Line in the sand',prompt:changeDirection(song.prompt,singer,singer.values[0])};
  const silent = acrossMusicVariants('music',singing,newAudioDraft('music'));
  assert.equal(silent.prompt,instrumental.prompt,'a singing cue is never suggested for an instrumental');
  assert.equal(silent.musicModel,'pro');
  assert.equal(silent.lyrics,'');
  assert.equal(buildAudioCreationRequest('music',silent,'fr').lyrics,undefined);
  assert.equal(buildAudioCreationRequest('song',singing,'fr').lyrics,singing.lyrics);
});

test('instrumental energy travels to both routes and survives draft repair and take reuse',()=>{
  const base=newAudioDraft('music');
  for(const intensity of ['subtle','standard','intense'] as const) {
    const chosen=repairAudioCreationDraft('music',{...base,prompt:'Slow piano for morning',intensity});
    const options=audioQualityOptions('music',chosen)!;
    for(const level of [options.quality,options.eco]) {
      const voiceFree = buildAudioCreationRequest('music',{...chosen,...level},'en');
      assert.equal(validateAudioGenerateRequest(voiceFree).intensity,intensity);
      assert.equal(audioCreationReusePatch({pack:'music_only',intensity},base,'Ref').intensity,intensity);
    }
  }
  assert.equal(repairAudioCreationDraft('music',{...base,intensity:'fake' as any}).intensity,'standard');
});

test('standalone music follows the chosen style and energy with no automatic ambient instrumentation',async()=>{
  const { generateMusicTrack } = await import('../frontend/src/server/audio/providers/music');
  const { generateGoogleVertexLyria3Track } = await import('../frontend/src/server/audio/providers/google-vertex-lyria');
  const { buildMusicPrompt } = await import('../frontend/src/server/audio/providers/prompts');
  const base = { durationSec:60,mood:'dreamy' as const,musicBpm:130,standalone:true,prompt:'Pop trio, bass and drums.' };
  for (const intensity of ['subtle','standard','intense'] as const) {
    const prompts:string[]=[];
    await generateMusicTrack({...base,intensity,musicModel:'lyria-3.5'},{
      subscribe:async (model,input)=>{
        assert.equal(model,'google/lyria-3.5');
        prompts.push(String(input.prompt));
        return {data:{audio:{url:'https://example.test/composition.mp3'}}};
      },
    });
    const vertex = await generateGoogleVertexLyria3Track({...base,intensity,musicModel:'pro'},{
      env:{GOOGLE_VERTEX_PROJECT_ID:'demo-project',GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON:'{"client_email":"test@example.com","private_key":"unused"}'},
      getAccessTokenFn:async ()=>'fake',
      fetchFn:async (_url,init)=>{
        prompts.push(JSON.parse(String(init?.body)).input[0].text);
        return new Response(JSON.stringify({id:'step-music',status:'completed',steps:[
          {type:'user_input',content:[{type:'audio',data:'AQ=='}]},
          {type:'model_output',content:[{type:'text',text:'Instrumental'}]},
          {type:'model_output',content:[{type:'audio',data:'AA==',mime_type:'audio/mpeg'}]},
        ]}));
      },
    });
    assert.equal(vertex.url,'data:audio/mpeg;base64,AA==','use the generated track and ignore input media');
    assert.equal(prompts.length,2);
    for(const cue of prompts) {
      assert.match(cue,/Pop trio, bass and drums/);
      assert.match(cue,/dreamy/i);
      assert.match(cue,/Instrumental only/i);
      assert.match(cue,/130 BPM/);
      assert.match(cue,/60 seconds/);
      assert.doesNotMatch(cue,/ambient score|cinematic pads|cinematic mix/i);
      assert.match(cue,intensity==='subtle' ? /voice.over/i : intensity==='intense' ? /energetic/i : /balanced/i);
    }
  }
  assert.match(buildMusicPrompt('dreamy','standard',base.prompt),/cinematic pads/,'existing video scores keep their direction');
});

test('audio returned by the user or a failed Interactions request is never used as a completed take',async()=>{
  const { extractLyriaAudioDataUrl } = await import('../frontend/src/server/audio/providers/lyria-output');
  const content = [{type:'audio',data:'AA==',mime_type:'audio/mpeg'}];
  assert.equal(extractLyriaAudioDataUrl({status:'failed',outputs:content}),null);
  assert.equal(extractLyriaAudioDataUrl({steps:[{type:'user_input',content}]}),null);
  assert.equal(extractLyriaAudioDataUrl({status:'in_progress',steps:[{type:'model_output',content}]}),null);
  assert.equal(extractLyriaAudioDataUrl({status:'completed',outputs:content}),'data:audio/mpeg;base64,AA==');
});

test('one-click music examples have a compatible counterpart in the other arrangement',async()=>{
  const { audioCreationGuide } = await import('../frontend/app/(core)/(workspace)/app/audio/_lib/audio-creation-guide');
  for(const locale of ['en','fr','es']) {
    const { examples } = audioCreationGuide(locale);
    for(const from of ['music','song'] as const) {
      const to = from==='song'?'music':'song';
      for(const example of examples[from]) {
        const source = {...newAudioDraft(from),prompt:example.text,lyrics:example.lyrics??''};
        const target = acrossMusicVariants(to,source,newAudioDraft(to));
        assert.ok(target.prompt.length >= 10);
        assert.equal(target.lyrics,'');
        assert.doesNotMatch(target.prompt,/\b(vocals?|voice|voix|chant|chœur|voz|coro|voices|voces)\b/i);
        assert.ok(acrossMusicVariants(to,{...source,prompt:source.prompt+'\nSave my note.'},newAudioDraft(to)).prompt.endsWith('Save my note.'));
      }
    }
  }
});
