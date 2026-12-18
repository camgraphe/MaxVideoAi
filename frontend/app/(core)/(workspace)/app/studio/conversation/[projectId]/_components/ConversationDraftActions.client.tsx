'use client';
import {Image as Picture, PenLine, X, Clapperboard, Music2} from 'lucide-react';
import type {ImageConversationTurn} from '@/lib/studio/image-conversation-contract';
import {timelineClock, timelineFocusLabel, type ConversationFocus} from '@/lib/studio/conversation-focus';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {ideaCopy, type IdeaLocale} from '../_lib/conversation-ideas';
import styles from '../image-conversation.module.css';

export function TrialWelcome({locale,drafting}:{locale:IdeaLocale;drafting:boolean}) {
  const t=ideaCopy(locale);
  return <div className={styles.welcome} data-drafting={drafting}>
    <h2>{t('What would you like to','Qu’as-tu envie de','¿Qué quieres')} <span>{t('do?', 'faire ?', 'hacer?')}</span></h2>
    {!drafting && <p>{t('Share an idea, attach files or ask a question.', 'Partage une idée, joins tes fichiers ou pose une question.', 'Comparte una idea, adjunta archivos o haz una pregunta.')}</p>}
  </div>;
}

export function ConversationMessage({turn,locale,onRevise}:{turn:ImageConversationTurn;locale:IdeaLocale;onRevise?:()=>void}) {
  const t=ideaCopy(locale);
  const label=t('Revise the text of my last message','Reformuler mon dernier message','Reformular mi último mensaje');
  return <>
    <div className={styles.messageLine}>
      {onRevise && <button type="button" aria-label={label} title={label} onClick={onRevise}><PenLine size={14}/></button>}
      <p className={styles.userMessage}>{turn.message}</p>
    </div>
    {turn.timelineFocus && <span className={styles.referenceNote}>{timelineFocusLabel(turn.timelineFocus,locale)}</span>}
  </>;
}

export function ConversationDraftContext({locale,focus,stale,revising,onClear,onCancel,timeline,onDraft,onReselect,onPreview,thumbnail}:{
  timeline?:StudioConversationTimeline;thumbnail?:string;onDraft?:(text:string)=>void;onReselect?:()=>void;onPreview?:()=>void;
  locale:IdeaLocale;focus?:ConversationFocus;stale:boolean;revising:boolean;onClear:()=>void;onCancel:()=>void;
}) {
  const t=ideaCopy(locale);
  const clip=focus && !stale ? timeline?.clips.find(item=>item.id===focus.clipId) : undefined;
  const name=focus ? (focus.kind==='audio'?t('Audio ','Son ','Audio '):t('Shot ','Plan ','Plano '))+focus.position : '';
  const audioTitle=focus?.kind==='audio'?clip?.title:undefined;
  const reviewName=audioTitle?t('Show '+audioTitle,'Revoir '+audioTitle,'Ver '+audioTitle):t('Show '+name, 'Revoir le '+name.toLocaleLowerCase('fr'), 'Ver '+name);
  const suggest=onDraft&&focus&&clip&&timeline&&!timeline.lockedTracks?.includes(clip.track);
  const shorter=!!(suggest&&clip.durationFrames>=2*timeline.fps&&focus.kind==='visual');
  const quieter=!!(suggest&&clip.audio?.canAdjustVolume&&!clip.muted&&!timeline.mutedAudioTracks?.includes(clip.track)&&(clip.volume??100)>30);
  return <>
    {revising && <div className={styles.trialContext}>
      <PenLine size={13}/>{t('New message from the previous text','Nouveau message à partir du texte précédent','Nuevo mensaje a partir del texto anterior')}
      <button type="button" className={styles.trialAction} onClick={onCancel}>{t('Cancel','Annuler','Cancelar')}</button>
    </div>}
    {focus && <div className={styles.cutContext} role="status">
      <div className={styles.target} data-kind={focus.kind}>
        {clip && onPreview ?
          <button type="button" className={styles.previewTarget} aria-label={reviewName}
            title={reviewName+' · '+timelineFocusLabel(focus,locale)} onClick={onPreview}>
            {thumbnail ? <img src={thumbnail} key={thumbnail} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true;}}/> :
              focus.kind==='audio'?<Music2 size={16}/>:<Clapperboard size={16}/>}
            <span>{audioTitle||name}</span>
            {audioTitle&&focus ? <small>{timelineClock(focus.startFrame/focus.fps)}</small> :
              clip.title && clip.title!==name && <small>{clip.title}</small>}
          </button>
          : <span>{timelineFocusLabel(focus,locale)}</span>}
        <button type="button" className={styles.trialAction} onClick={onClear}
          aria-label={t('Clear clip selection','Retirer la sélection du montage','Quitar la selección del montaje')}><X size={15}/></button>
      </div>
      {stale && <div className={styles.suggest}>
        <span>{t('The edit changed.', 'Le montage a changé.', 'El montaje cambió.')}</span>
        {onReselect && <button type="button" onClick={onReselect}>{t('Select again','Resélectionner','Volver a seleccionar')}</button>}
      </div>}
      {!stale && (shorter||quieter) && <div className={styles.suggest}>
        {shorter && <button type="button" onClick={()=>onDraft?.(t('Shorten this clip by one second.', 'Enlève une seconde à la fin.', 'Acorta este plano un segundo.'))}>
          {t('Shorten by 1 s','Raccourcir de 1 s','Acortar 1 s')}</button>}
        {quieter && <button type="button" onClick={()=>onDraft?.(t('Set the volume to 30%.', 'Mets le volume à 30 %.', 'Baja el volumen al 30 %.'))}>
          {t('Lower volume to 30%','Baisser le son à 30 %','Bajar el volumen al 30 %')}</button>}
      </div>}
    </div>}
  </>;
}

export function VisualStoryboardAction({turn,locale,onDraft}:{turn:ImageConversationTurn;locale:IdeaLocale;onDraft:(value:string)=>void}) {
  const t=ideaCopy(locale);
  if (!turn.reply || turn.state!=='ready' || turn.quote || turn.generation || turn.creatorQuote || turn.exportQuote || turn.analysisQuote) return null;
  if (!/\b(?:story[- ]?board|guion gr[aá]fico|scénarimage)\b/i.test(turn.message+' '+turn.reply) ||
    (turn.reply.match(/^\s*(?:\*\*)?(?:(?:plan|shot|plano|scène|scene|escena)\s+\d+|\d+[.)])/gim)?.length??0)<2) return null;
  return <button type="button" className={styles.trialAction}
    onClick={()=>onDraft(t('Prepare a quote for a visual storyboard based on this written sequence.',
      'Prépare un devis pour une planche illustrée à partir de ce storyboard écrit.',
      'Prepara un presupuesto para ilustrar este storyboard escrito.'))}>
    <Picture size={15}/>{t('Storyboard in images','Storyboard en images','Storyboard en imágenes')}
  </button>;
}
