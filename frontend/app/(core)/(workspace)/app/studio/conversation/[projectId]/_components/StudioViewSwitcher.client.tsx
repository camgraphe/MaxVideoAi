'use client';
import {useId,useLayoutEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {ArrowUpRight,RotateCcw} from 'lucide-react';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {editClock} from '../_lib/conversation-cut';
import {montageOverview,soundColor} from '../_lib/conversation-overview';
import {ideaCopy,type IdeaLocale} from '../_lib/conversation-ideas';
import styles from '../conversation-overview.module.css';

// Only the latest verified change has a result in the chat. The shortcut
// follows that result, never a keyword, attachment, or pre-existing project.
export function useEditReturn(log:RefObject<HTMLDivElement|null>,requestId:string|undefined,open:boolean) {
  const [outside,setOutside]=useState<string>();
  const visible=!open&&!!requestId&&outside===requestId;
  const transferFocus=useRef(false);
  useLayoutEffect(()=>{
    // The thread may move while the viewer is open. If its trigger
    // switches size on return, keyboard focus follows the visible button.
    if(!transferFocus.current)return;
    transferFocus.current=false;
    const active=document.activeElement;
    if(open||!requestId||(active!==document.body&&!active?.hasAttribute('data-milo-result')))return;
    const target=visible?'[data-edit-return]':'[data-milo-result]';
    log.current?.closest('#milo-conversation')?.querySelector<HTMLButtonElement>(target)?.focus({preventScroll:true});
  },[log,requestId,open,visible]);
  useLayoutEffect(()=>{
    if(!requestId||open)return;
    const root=log.current;
    const card=root?.querySelector<HTMLButtonElement>('[data-milo-result]');
    if(!root||!card)return;
    const observer=new IntersectionObserver(entries=>{
      const entry=entries.at(-1);
      if(!entry||!card.hasAttribute('data-milo-result'))return;
      // Leave enough of the card visible to actually hit it. A small gap
      // between thresholds avoids toggling at the edge while scrolling.
      const pin=entry.intersectionRatio<0.4;
      if(!pin&&entry.intersectionRatio<0.6)return;
      const tab=root.closest('#milo-conversation')?.querySelector('[data-edit-return]');
      if(!!tab===pin)return;
      transferFocus.current=document.activeElement===(tab??card);
      setOutside(pin?requestId:undefined);
    },{root,threshold:[0,0.4,0.6,1]});
    observer.observe(card);
    return ()=>observer.disconnect();
  },[log,requestId,open]);
  return visible;
}

// Both sizes use the exact same frames and tracks from the current revision.
export function MontageResult({locale,open,timeline,posters,onReview,tab=false}:{
  locale:IdeaLocale;open:boolean;timeline:StudioConversationTimeline;tab?:boolean;
  posters?:ReadonlyMap<string,string>;onReview:()=>void;
}) {
  const t=ideaCopy(locale);
  const summaryId=useId();
  const {end,shots,audio,pictures,sounds}=useMemo(()=>montageOverview(timeline),[timeline]);
  if(open)return <button type="button" className={styles.review} aria-controls="milo-edit" onClick={onReview}>
    <RotateCcw size={14}/>{t('Review the edit','Revoir la modification','Revisar el cambio')}
  </button>;
  if(!end)return null;
  const title=tab?t('View edit','Voir le montage','Ver montaje'):t('Review the edit','Voir le montage','Ver montaje');
  const summary=[
    editClock(end/timeline.fps,locale),
    shots?shots+' '+(shots===1?t('shot','plan','plano'):t('shots','plans','planos')):null,
    audio?audio+' '+(audio===1?t('sound','son','sonido'):t('sounds','sons','sonidos')):null,
  ].filter(Boolean).join(' · ');
  return <button type="button" className={tab?styles.tab:styles.result} aria-describedby={summaryId}
      data-milo-result={!tab||undefined} data-edit-return={tab||undefined}
      aria-label={tab?t('View edit for this project','Voir le montage du projet','Ver montaje del proyecto'):title}
      aria-expanded={false} aria-controls="milo-edit" onClick={onReview}>
    <span className={styles.sketch} aria-hidden="true">
      {pictures.map(lane=><span className={styles.frames} key={lane.track}>
        {lane.clips.map(c=><span key={c.id} data-shot={c.shot}
            style={{left:c.left+'%',width:c.width+'%'}}>
          {posters?.get(c.id)&&c.width>=1&&<img key={posters.get(c.id)} src={posters.get(c.id)} alt="" loading="lazy"
            decoding="async" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true;}}/>}
        </span>)}
      </span>)}
      {sounds.map(lane=><span key={lane.track} className={styles.lane} data-tint={soundColor(lane.track)}>
        {lane.clips.map(c=><span key={c.id} data-quiet={c.quiet||undefined}
          style={{left:c.left+'%',width:c.width+'%'}}/>)}
      </span>)}
    </span>
    <span className={styles.words}>
      <strong>{title}</strong>
      <small id={summaryId} hidden={tab}>{summary}</small>
    </span>
    <ArrowUpRight size={tab?14:17}/>
  </button>;
}
