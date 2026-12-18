import assert from 'node:assert/strict';
import test from 'node:test';
import {studioExplicitFilmDuration} from '../frontend/src/server/studio/conversation-intent';
import {createStudioConversationDirector} from '../frontend/src/server/studio/conversation-director';

test('Milo resolves one whole runtime, including spoken French and compound minutes', () => {
  for (const [phrase, expected] of [
    ['Je veux une vidéo de 3 min 30', 210],
    ['Fais-moi un film de trois minutes et demie', 210],
    ['Fais un film de 3 minutes 30 secondes en 16:9', 210],
    ['Fais une vidéo de 1m05s', 65],
    ['Je veux une vidéo de 3 mn 07', 187],
    ['Je voudrais une vidéo de deux minutes quinze', 135],
    ['Je veux une vidéo de 3:30 pour mon site', 210],
    ['Je veux un film de 1,5 minute', 90],
    ['Quel prix pour un film de 2 minutes et 45 secondes ?', 165],
    ['Fais une vidéo de 2 minutes avec des plans de 5 secondes', 120],
    ['Quiero un video de 2 minutos y 10 segundos', 130],
    ['Make a video of 2 minutes and 5 seconds', 125],
    ['I want a 90-second film using 5-second clips', 90],
    ['Je veux un film de 20 min 00', 1200],
    ['Combien me coûterait une vidéo de trois minutes et demie ?', 210],
    ['Fais moi une vidéo de trois minutes trente stp.', 210],
    ['J’aimerais une vidéo de 2 minutes 15 secondes', 135],
    ['Peux-tu me faire un film de 1 min 05 ?', 65],
    ['Crée-moi une vidéo de 2 min 30 s', 150],
    ['Je veux une vidéo de 2 minutes et 1 seconde', 121],
  ] as const) assert.equal(studioExplicitFilmDuration(phrase), expected, phrase);
});

test('ranges, choices, edit intervals and ratios cannot force a whole-film price', () => {
  for (const phrase of [
    'Fais une vidéo de 3 à 4 minutes', 'Je veux une vidéo entre 2 et 5 minutes',
    'Fais une vidéo de trois ou quatre minutes', 'Fais une vidéo de 3 min à 4 min',
    'Je veux un film de 3–4 min', 'Make a film of 2 to 3 minutes',
    'Quiero un video de entre 3 y 4 minutos', 'Fais un film de 60 à 90 secondes',
    'Je veux un film de 3 ou 4 minutes', 'Je veux une vidéo de 3 minutes maximum',
    'Fais une vidéo de 9:16', 'Fais un film de 01:15 à 01:28',
    'Fais une vidéo avec des plans de 45 secondes', 'Fais un film de 3:90',
    'Fais un film de 2 min 80', 'Fais un film de 20 minutes et 1 seconde',
    'Je veux une vidéo de deux trois minutes', 'Je veux une vidéo de 2, 3 minutes',
    'Fais une vidéo de 3 à 4 minutes avec un essai de 5 secondes',
    'Fais une vidéo de 3 minutes environ', 'Fais une vidéo de 3 min ou 4',
    'Je veux une vidéo de 1 minute à 1 minute 30',
    'Fais un film de 30 secondes', 'Je veux un film de 1 h 3 min',
    'Fais une vidéo de 3 minutes ou de 5 minutes', 'Je veux une vidéo de 2 minutes 10 secondes ou 4 minutes',
    'Fais un film pour mon site', 'Fais un film à partir de cette prise de 45 secondes',
    'Je veux une vidéo de 2 minutes à 3 minutes', 'Make a video of between 2 and 3 minutes',
  ]) assert.equal(studioExplicitFilmDuration(phrase), null, phrase);
});

test('comparison preserves the total through the director and leaves intervals open', async () => {
  for (const [message, fixed, expected] of [
    ['Je veux une vidéo de 3 min 30',true,210],
    ['Combien coûterait une vidéo de deux minutes et quinze secondes ?',true,135],
    ['Fais une vidéo de 3 à 4 minutes',false,210],
  ] as const) {
    const stop = new Error('Stop before pricing');
    const direct = createStudioConversationDirector({mediaEnabled:true,createResponse:async params=>{
      if (fixed) assert.deepEqual(params.tool_choice,{type:'function',name:'pricing_compare'});
      else assert.notDeepEqual(params.tool_choice,{type:'function',name:'pricing_compare'});
      const args = {surface:'video',mode:'t2v',prompt:'La ville au petit matin',settings:[{name:'durationSec',value:5}],
        filmDurationSec:fixed ? 180 : 210,references:[],baselineModelId:null,candidateModelIds:null,outputCount:1};
      return {id:'test',model:'gpt-6.1-sol',status:'completed',service_tier:'default',usage:null,output_text:'',
        output:[{type:'function_call',name:'pricing_compare',call_id:'test',arguments:JSON.stringify(args)}]};
    }});
    await assert.rejects(direct({message,references:[],history:[],project:{name:'Film',revision:0,memory:{revision:0,brief:'',decisions:[]}},
      checkpoint:async(_,create)=>create(),execute:async(_,action)=>{
        assert.equal(action.action,'pricing.compare');
        assert.equal((action as {filmDurationSec?:number}).filmDurationSec,expected);
        assert.deepEqual((action as {settings:unknown}).settings,[{name:'durationSec',value:5}]);
        throw stop;
      }}), error=>error===stop);
  }
});
