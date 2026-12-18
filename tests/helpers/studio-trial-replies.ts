import type {startStudioTrialFixture} from './studio-trial-fixture';
import {offlineStudioResponse} from './studio-trial-fixture';
import type {ImageTurnInput} from '../../frontend/src/lib/studio/image-conversation-contract';
import {focusTimelineClip,timelineFocusMatches} from '../../frontend/src/lib/studio/conversation-focus';
import {readStudioConversationTimeline} from '../../frontend/src/server/studio/conversation-timeline';
import {STUDIO_FIXTURE_OWNERS} from './studio-auth-fixture';

type Fixture=Awaited<ReturnType<typeof startStudioTrialFixture>>;

/**
 * An explicitly scripted, credential-free provider for a human QA session.
 * The product never imports this file. Only exact, affirmative test commands
 * can ask the real local worker to edit an owned clip or place test audio.
 */
export async function answerTrialRequest(fixture:Fixture) {
  const {runtime,run,audioLibrary:trialAudio}=fixture;
  const task=(await runtime.database.pool.query<{project_id:string;input_json:ImageTurnInput}>(
    "SELECT project_id,input_json FROM studio_tasks WHERE user_id=$1 AND state='queued' ORDER BY created_at LIMIT 1",
    [STUDIO_FIXTURE_OWNERS[0]])).rows[0];
  if(!task)return;
  const {timelineFocus:focus,message}=task.input_json;
  const words=message.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/’/g,"'").trim().replace(/[.!]+$/,'');
  const actor={userId:STUDIO_FIXTURE_OWNERS[0],projectId:task.project_id};
  // This is a fixed QA script, never the product's interpretation of a message.
  const data=(await readStudioConversationTimeline(actor)).data;
  const shots=data.clips.filter(item=>item.kind!=='audio').sort((a,b)=>a.startFrame-b.startFrame);
  const number=/(?:le|du) (?:plan (\d+)|(premier|deuxieme|second|dernier) plan)/.exec(words);
  const index=number?.[1]?Number(number[1]):number?.[2]==='premier'?1:number?.[2]==='dernier'?shots.length:number?2:0;
  const namedSound=/^(?:mets|baisse|regle|monte) (?:la musique|la voix|le declic(?: photo)?|le carillon|l'ambiance) a (\d{1,3})\s*%$/.exec(words);
  const title=namedSound&&(words.includes('musique')?'Musique':words.includes('voix')?'Voix':
    words.includes('declic')?'Déclic photo':words.includes('carillon')?'Carillon':'Ambiance');
  const matches=title?data.clips.filter(c=>c.kind==='audio'&&c.title===title):[];
  const explicit=namedSound?matches.length===1?matches[0]:undefined:number?shots[index-1]:undefined;
  const clip=focus?data.clips.find(item=>item.id===focus.clipId):explicit;
  const instruction=number?words.replace(number[0],number[0].startsWith('le ')?'ce plan':'').replace(/  +/g,' '):words;
  const trim=/^(?:raccourcis|coupe|retire|enleve)(?: ce plan| la fin| le plan| ce clip)?(?: d[' ]| )(une|un|[1-4]) (?:s|secondes?)(?: a la fin)?$/.exec(instruction);
  const volume=namedSound??/^(?:(?:mets|baisse|regle) (?:ce son|le son|le volume) a |volume )(\d{1,3})\s*%$/.exec(instruction);
  const seconds=trim?Number(trim[1])||1:0;
  const selected=clip&&(!focus||timelineFocusMatches(focus,data))&&(!(number||namedSound)||explicit?.id===clip.id);
  const edit=selected && seconds && clip.durationFrames>=data.fps*(seconds+1) ?
    {kind:'trim',edge:'end',durationFrames:clip.durationFrames-data.fps*seconds,clipId:clip.id} :
    selected && volume && Number(volume[1])<=100 ?
      {kind:'gain',volume:Number(volume[1]),clipId:clip.id} : null;
  const addOne=/^ajoute (?:ce son|cette voix|cette musique|cette piste|cette ambiance) au montage$/.test(words);
  const addPair=/^ajoute (?:ces deux sons|les deux sons|ces deux pistes|les deux pistes) au montage$/.test(words);
  const sounds=trialAudio.filter(sound=>task.input_json.attachments?.some(ref=>
    ref.type==='asset'&&ref.kind==='audio'&&ref.assetId===sound.assetId));
  const visualEnd=shots.reduce((end,item)=>Math.max(end,item.startFrame+item.durationFrames),0);
  const clips=sounds.map(sound=>({
    ref:{type:'asset',assetId:sound.assetId,kind:'audio'},startFrame:0,sourceInFrame:0,
    durationFrames:Math.min(Math.floor(sound.durationSec*data.fps),visualEnd||Infinity),
  }));
  let step=0;
  await run(async params=>{
    const reply=(text:string)=>offlineStudioResponse(params.model!,text);
    if(focus && !timelineFocusMatches(focus,data))return reply('Le montage a changé. Sélectionne à nouveau le plan à corriger.');
    if(namedSound&&!explicit)return reply('Choisis le son dans le montage pour préciser lequel.');
    if(focus&&namedSound&&!selected)return reply('Le son cité diffère de ta sélection. Choisis le son à modifier.');
    if(focus&&number&&!selected)return reply('Le plan nommé et le plan sélectionné sont différents. Choisis celui que tu veux modifier.');
    if(addOne||addPair){
      if(focus)return reply('Retire la sélection avec × près du message avant d’ajouter une piste au montage entier.');
      if(sounds.length!==(addPair?2:1)||sounds.length!==task.input_json.attachments?.length)return reply('Joins le ou les sons avec + avant de les ajouter au montage.');
      if(sounds.some(sound=>data.clips.some(item=>item.ref?.type==='asset'&&item.ref.assetId===sound.assetId)))return reply('Ce son figure déjà dans le montage. Je garde les pistes en place.');
      step++;
      if(step===1)return offlineStudioResponse(params.model!,{name:'timeline_read',args:{}});
      if(step===2)return offlineStudioResponse(params.model!,{name:'timeline_edit',args:{
        sequenceId:data.sequenceId,expectedRevision:data.revision,
        edit:addPair?{kind:'assemble',clips}:{kind:'insert',...clips[0]}}});
      const saved=(await readStudioConversationTimeline(actor)).data;
      const verified=saved.revision===data.revision+1&&clips.every(sound=>saved.clips.some(other=>
        other.ref?.type==='asset'&&other.ref.assetId===sound.ref.assetId&&other.startFrame===0&&other.durationFrames===sound.durationFrames));
      if(!verified)return reply('Je n’ai pas pu vérifier l’ajout. Regarde les pistes avant de réessayer.');
      return reply(addPair?'La voix et l’ambiance démarrent ensemble sur deux pistes. Les plans restent en place.':
        'J’ai ajouté « '+sounds[0].name+' » au début du montage. Les plans restent en place.');
    }
    if(edit&&data&&clip) {
      step++;
      if(step===1)return offlineStudioResponse(params.model!,{name:'timeline_read',args:{}});
      if(step===2)return offlineStudioResponse(params.model!,{name:'timeline_edit',args:{sequenceId:data.sequenceId,expectedRevision:data.revision,edit}});
      const saved=(await readStudioConversationTimeline(actor)).data;
      const item=saved.clips.find(other=>other.id===clip.id);
      if(saved.revision!==data.revision+1||!item)return reply('Je n’ai pas pu vérifier la modification. Rouvre le montage.');
      const position=focusTimelineClip(saved,item.id);
      if(edit.kind==='trim'&&item.durationFrames===edit.durationFrames)return reply('J’ai raccourci '+(item.kind==='audio'?'le son ':'le plan ')+position?.position+' à la fin. Il dure maintenant '+(item.durationFrames/saved.fps).toLocaleString('fr')+' s.');
      if(edit.kind==='gain'&&item.volume===edit.volume&&item.kind==='audio'&&item.title)
        return reply('J’ai réglé « '+item.title+' » à '+item.volume+' %. Les autres éléments du montage sont inchangés.');
      if(edit.kind==='gain'&&item.volume===edit.volume)return reply('Le volume '+(item.kind==='audio'?'du son '+position?.position:'du plan '+position?.position)+' est maintenant à '+item.volume+' %.');
      return reply('Le réglage demandé n’a pas été confirmé.');
    }
    if(selected&&seconds)return reply('Ce plan doit garder au moins une seconde. Tu peux aussi essayer « Mets le volume à 30 % ».');
    if(focus)return reply('Pour cet essai, écris « Raccourcis ce plan d’une seconde » ou « Mets le volume à 30 % ». Tu pourras annuler la modification.');
    if(number&&(seconds||volume)&&!explicit)return reply('Je ne trouve pas ce plan dans le montage. Vérifie son numéro.');
    if(words==='comment ameliorer le rythme du montage ?'||words==='comment ameliorer le rythme du montage?'){
      const shot=shots.find(item=>item.durationFrames>=2*data.fps);
      if(!shot)return reply('Le montage ne comporte pas de plan de deux secondes à raccourcir. Je garde les durées actuelles.');
      const suggestion=focusTimelineClip(data,shot.id);
      return reply('Le plan '+suggestion?.position+' dure '+(shot.durationFrames/data.fps).toLocaleString('fr')+' s. Je testerais une coupe d’une seconde à la fin. Pour essayer, écris « Raccourcis le plan '+suggestion?.position+' d’une seconde ».');
    }
    if(words==='aide-moi a ajouter une piste son a ce montage')return reply('Avec +, choisis Audio puis Voix ou Ambiance. Écris « Ajoute ce son au montage ». Si tu joins les deux, écris « Ajoute ces deux sons au montage ».');
    if(words==='aide-moi a ecrire un prompt'||words==='aide-moi a ecrire un prompt pour une image')return reply('Que veux-tu montrer ? Donne-moi le sujet et le détail qui doit attirer le regard.');
    if(words.includes('planche illustree'))return reply('Cet essai local ne prépare aucun achat. Dans Studio connecté, le devis précède la création des images.');
    if(words.includes('storyboard'))return reply('Storyboard de démonstration\n\n1. Sur une terrasse déserte, une femme enfile ses écouteurs.\n2. À la première note, sa veste prend la couleur du ciel.\n3. Gros plan sur son sourire. Elle retire un écouteur et tend l’autre à la caméra.\n\nJe peux aussi préparer une version en images.');
    if(words.includes('photo'))return reply('Pour guider une animation, joins une photo nette. Veux-tu faire bouger le sujet ou déplacer la caméra autour de lui ?');
    return reply('Dans cet essai hors ligne, tu peux écrire « Fais un storyboard » ou « Raccourcis le plan 2 d’une seconde ».');
  });
}
