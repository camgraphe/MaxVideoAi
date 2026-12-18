'use client';

import {useCallback, useMemo, useRef, useState, type PointerEvent} from 'react';
import {Check} from 'lucide-react';
import {applyConversationTimelineEdit, type ConversationTimelineEdit} from '@/lib/studio/conversation-timeline-editing';
import type {WorkspaceTimelineItem} from '../../../_shared/_lib/workspace-types';
import type {ConversationTimelineView} from '../_hooks/useConversationTimeline';
import {lockedTracks, reversibleCut} from '../_lib/conversation-cut';
import styles from '../conversation-timeline.module.css';

type Edge = 'start' | 'end';
type Trim = Extract<ConversationTimelineEdit, {kind:'trim'}>;
type Draft = {clip:string; revision:number; sequence:string; edge:Edge; seconds:string};
type Translate = (en:string,fr:string)=>string;
const seconds = (frames:number,fps:number)=>String(Number((frames/fps).toFixed(3)));

// Only an explicit Apply saves a trial trim. Track bounds and linked audio
// are resolved with the same frame-based operation used by the server.
export function useConversationTrim(view:ConversationTimelineView|null, selected:string|null, enabled:boolean) {
  const [draft,setDraft] = useState<Draft|null>(null);
  const drag = useRef<{x:number;frames:number;scale:number;edge:Edge;pointer:number}|null>(null);
  const clip = view?.items.find(item=>item.id===selected);
  const fps = view?.settings.fps??30;
  const original = Math.round((clip?.durationSec??0)*fps);
  const active = enabled && view && clip && draft && draft.clip===clip.id &&
    draft.sequence===view.data.sequenceId && draft.revision===view.data.revision ? draft : null;
  const frames = Math.round(Number(active?.seconds.replace(',','.'))*fps);
  const edit = useMemo<Trim|null>(()=> active && Number.isSafeInteger(frames) && frames>=fps && frames<original
    ? {kind:'trim',clipId:active.clip,edge:active.edge,durationFrames:frames} : null,[active,frames,fps,original]);
  const preview = useMemo(()=>{
    if(!edit || !view || !reversibleCut(view,edit)) return null;
    const items = applyConversationTimelineEdit(view.items,edit,fps,lockedTracks(view));
    const target = items.find(item=>item.id===edit.clipId);
    return target && Math.round(target.durationSec*fps)===edit.durationFrames ? items : null;
  },[edit,view,fps]);
  function start(item:WorkspaceTimelineItem) {
    if(!view||view.data.lockedTracks?.includes(item.track))return;
    setDraft({clip:item.id,revision:view.data.revision,sequence:view.data.sequenceId,edge:'end',
      seconds:seconds(Math.round(item.durationSec*fps),fps)});
  }
  const cancel=useCallback(()=>{drag.current=null;setDraft(null);},[]);
  function grab(event:PointerEvent<HTMLButtonElement>,edge:Edge,scale:number) {
    if(!active || !event.isPrimary || event.button!==0 || !Number.isFinite(scale) || scale<=0)return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current={x:event.clientX,frames:preview&&edge===active.edge?frames:original,scale,edge,pointer:event.pointerId};
  }
  function move(event:PointerEvent<HTMLButtonElement>) {
    const held=drag.current;
    if(!held||!active||event.pointerId!==held.pointer)return;
    const delta=Math.round((event.clientX-held.x)*fps/held.scale);
    const duration=Math.max(fps,Math.min(original,held.frames+(held.edge==='start'?-delta:delta)));
    setDraft({...active,edge:held.edge,seconds:seconds(duration,fps)});
  }
  function release(){drag.current=null;}
  const invalid=!!active && (frames!==original && !preview || !active.seconds.trim());
  return {active,original,fps,invalid,edit:preview?edit:null,preview,start,cancel,grab,move,release,
    change:(patch:Partial<Pick<Draft,'edge'|'seconds'>>)=>{if(active)setDraft({...active,...patch});}};
}

export function ConversationTrim({trim,t,busy,onApply}:{
  trim:ReturnType<typeof useConversationTrim>;t:Translate;busy:boolean;onApply:(edit:Trim)=>void;
}) {
  const draft=trim.active;
  if(!draft)return null;
  return <form className={styles.trim} onKeyDown={event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();trim.cancel();}
  }} onSubmit={event=>{
    event.preventDefault();
    if(trim.edit&&!busy)onApply(trim.edit);
  }}>
    <div className={styles.edges} role="group" aria-label={t('Shorten from','Raccourcir par')}>
      {(['start','end'] as const).map(edge=><button type="button" key={edge} disabled={busy}
        aria-pressed={draft.edge===edge} onClick={()=>trim.change({edge})}>
        {edge==='start'?t('Start','Début'):t('End','Fin')}
      </button>)}
    </div>
    <label><span>{t('New length','Durée finale')}</span>
      <input type="text" inputMode="decimal" autoComplete="off" disabled={busy}
        aria-label={t('Clip duration in seconds','Durée du clip en secondes')} aria-invalid={trim.invalid}
        value={draft.seconds} onFocus={event=>event.target.select()}
        onKeyDown={event=>{
          if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
          event.preventDefault();
          const frames=Math.round(Number(draft.seconds.replace(',','.'))*trim.fps);
          const step=(event.shiftKey?trim.fps:1)*(event.key==='ArrowUp'?1:-1);
          trim.change({seconds:seconds(Math.max(trim.fps,Math.min(trim.original,frames+step)),trim.fps)});
        }}
        onChange={event=>{const seconds=event.target.value;if(/^\d{0,6}([.,]\d{0,3})?$/.test(seconds))trim.change({seconds});}}/>
      s
    </label>
    <div className={styles.decide}>
      <button type="button" disabled={busy} onClick={trim.cancel}>{t('Cancel','Annuler')}</button>
      <button type="submit" disabled={busy||!trim.edit}><Check size={14}/>{t('Apply','Appliquer')}</button>
    </div>
    {trim.invalid&&<small role="status">{trim.original>trim.fps && Number(draft.seconds.replace(',','.'))>=1 && Number(draft.seconds.replace(',','.'))<trim.original/trim.fps ?
      t('This would affect a protected clip.','Cette coupe toucherait un plan protégé.') :
      t('Keep at least 1 s, up to the original length.','Garde au moins 1 s, sans dépasser la durée initiale.')}</small>}
  </form>;
}
