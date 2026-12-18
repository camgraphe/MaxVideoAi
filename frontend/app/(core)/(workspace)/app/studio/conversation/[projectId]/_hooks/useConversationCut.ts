'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import type {ImageConversationTurn} from '@/lib/studio/image-conversation-contract';
import {reviewTarget,confirmedMiloCut,availableCut, reversibleCut, timelineScale, type CutHistory} from '../_lib/conversation-cut';
import type {ConversationTimelineCommand} from '@/lib/studio/conversation-timeline-editing';
import type {useConversationTimeline} from './useConversationTimeline';

export function useConversationCut(timeline:ReturnType<typeof useConversationTimeline>,trial:boolean,last?:ImageConversationTurn) {
  const {view,edit}=timeline;
  const [history,setHistory]=useState<CutHistory|null>(null);
  const [milo,setMilo]=useState<CutHistory|null>(null);
  useEffect(()=>{
    let current=true;
    const target=trial&&view&&last&&reviewTarget(last,view.data);
    if(view&&last?.clipChange&&target){
      void confirmedMiloCut(view,{...target,revision:target.beforeRevision},last.clipChange)
        .then(value=>{if(current)setMilo(value);}).catch(()=>{if(current)setMilo(null);});
    }else setMilo(null);
    return ()=>{current=false;};
  },[last,view,trial]);
  const commit=useCallback(async(command:ConversationTimelineCommand['edit'], replay?:CutHistory)=>{
    if(!view||!trial)return edit(command);
    const reversible=reversibleCut(view,command);
    if(replay && (!reversible || !availableCut(view,replay)))return;
    await edit(command,revision=>{
      if(!reversible)setHistory(null);
      else if(replay)setHistory({...replay,expected:reversible.expected,revision,direction:replay.direction==='undo'?'redo':'undo'});
      else setHistory({...reversible,revision,direction:'undo'});
    });
  },[edit,trial,view]);
  const current=trial&&!timeline.error ? availableCut(view,history)??availableCut(view,milo) : null;
  return {commit,history:current,replay:()=>{if(current)void commit(current[current.direction],current);}};
}

export function useTimelineScale(trial:boolean,expanded:boolean,duration:number,playhead:number,playing:boolean) {
  const scroll=useRef<HTMLDivElement>(null);
  const [viewport,setViewport]=useState(0);
  const [fit,setFit]=useState(true);
  useEffect(()=>{
    const element=scroll.current;
    if(!element||!trial||!expanded)return;
    const measure=()=>setViewport(element.clientWidth);
    const observer=new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return ()=>observer.disconnect();
  },[trial,expanded]);
  const overview=timelineScale(duration,viewport,trial&&fit);
  const scale=trial&&!fit&&duration>0?Math.max(34,2*viewport/duration):overview.scale;
  const width=trial&&!fit?Math.max(viewport,duration*scale+40):overview.width;
  const tick=scale===overview.scale?overview.tick:1;
  useEffect(()=>{
    const element=scroll.current;
    if(!element||!trial||!expanded)return;
    const position=playhead*scale;
    if(fit)element.scrollLeft=0;
    else if(position<element.scrollLeft || position>element.scrollLeft+viewport-8)
      element.scrollLeft=Math.max(0,position-viewport*(playing?0.12:0.5));
  },[trial,fit,expanded,playhead,playing,scale,viewport]);
  return {scroll,fit,toggle:()=>setFit(value=>!value),scale,width,tick:trial?tick:5};
}
