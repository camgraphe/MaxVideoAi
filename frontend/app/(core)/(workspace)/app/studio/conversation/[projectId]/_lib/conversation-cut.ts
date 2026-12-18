import type {ImageConversationTurn} from '@/lib/studio/image-conversation-contract';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {timelineClock,timelineCutSignature,type ClipChange,type ConversationFocus} from '@/lib/studio/conversation-focus';
import {applyConversationTimelineEdit, type ConversationTimelineCommand} from '@/lib/studio/conversation-timeline-editing';
import type {WorkspaceTimelineItem} from '../../../_shared/_lib/workspace-types';
import type {ConversationTimelineView} from '../_hooks/useConversationTimeline';

type Command = ConversationTimelineCommand['edit'];
export type CutHistory = {
  revision:number; sequenceId:string; projectId:string; expected:string;
  undo: Command; redo: Command; direction: 'undo'|'redo';
};

export function lockedTracks(view: ConversationTimelineView) {
  return Array.from(new Set(view.items.map(item => item.track).filter(track=>view.data.lockedTracks?.includes(track))));
}

// Compare the saved cut, including linked/adjacent tracks. Expiring preview
// grants, titles and media URLs never enter the undo record.
export function cutSignature(items: WorkspaceTimelineItem[], fps:number) {
  return timelineCutSignature(items.map(item=>({
    id:item.id,track:item.track,startFrame:Math.round(item.startSec*fps),
    durationFrames:Math.round(item.durationSec*fps),sourceInFrame:Math.round((item.sourceStartSec??0)*fps),
    volume:item.audioMix?.volume,muted:item.audioMix?.muted,subtitle:item.subtitle,
  })));
}

export function reversibleCut(view:ConversationTimelineView, edit:Command) {
  if (edit.kind!=='trim' && edit.kind!=='gain' && edit.kind!=='move') return null;
  const clip=view.data.clips.find(item=>item.id===edit.clipId);
  if (!clip) return null;
  const undo:Command=edit.kind==='trim' ? {...edit,durationFrames:clip.durationFrames} :
    edit.kind==='gain' ? {...edit,volume:clip.volume??100} : {...edit,startFrame:clip.startFrame};
  const fps=view.settings.fps;
  try {
    const locks=lockedTracks(view);
    const next=applyConversationTimelineEdit(view.items,edit,fps,locks);
    const before=cutSignature(view.items,fps);
    const expected=cutSignature(next,fps);
    if(before===expected || cutSignature(applyConversationTimelineEdit(next,undo,fps,locks),fps)!==before)return null;
    return {projectId:view.data.projectId,sequenceId:view.data.sequenceId,expected,undo,redo:edit};
  } catch {return null;}
}

export function availableCut(view:ConversationTimelineView|null, history:CutHistory|null) {
  return history && view && view.data.revision===history.revision &&
    view.data.sequenceId===history.sequenceId && view.data.projectId===history.projectId &&
    cutSignature(view.items,view.settings.fps)===history.expected ? history : null;
}

export function timelineScale(seconds:number,viewport:number,fit:boolean) {
  const available=Math.max(1,viewport-12);
  const scale=fit && seconds>0 && viewport>12 ? available/seconds : 34;
  const width=fit && viewport>12 ? available : Math.max(viewport || 520,seconds*scale+40);
  const tick=[1,2,5,10,15,30,60,120,300,600,900,1800,3600].find(step=>step*scale>=62) ??
    Math.max(3600,Math.ceil(62/scale/3600)*3600);
  return {scale,width,tick};
}

// This points the viewer at a saved result. It never sets the target of a future message.
export function reviewTarget(turn:ImageConversationTurn,timeline?:StudioConversationTimeline) {
  if(!timeline||turn.state!=='ready')return null;
  const saved=turn.savedEdit;
  const target=saved??(turn.timelineFocus&&turn.clipChange?{
    sequenceId:turn.timelineFocus.sequenceId,clipId:turn.timelineFocus.clipId,
    revision:turn.clipChange.revision,beforeRevision:turn.timelineFocus.revision,
  }:null);
  if(!target||target.revision!==timeline.revision||target.sequenceId!==timeline.sequenceId||
      target.beforeRevision>=target.revision||!timeline.clips.some(item=>item.id===target.clipId))return null;
  if(turn.timelineFocus&&(target.sequenceId!==turn.timelineFocus.sequenceId||target.clipId!==turn.timelineFocus.clipId))return null;
  return target;
}

// Verify the inverse against every affected track before making it available.
// Either another revision or an imperfect round trip removes the shortcut.
export async function confirmedMiloCut(view:ConversationTimelineView, focus:Pick<ConversationFocus,'clipId'|'sequenceId'|'revision'>, change:ClipChange):Promise<CutHistory|null> {
  const {revision,sequenceId,projectId}=view.data;
  if(sequenceId!==focus.sequenceId || revision!==change.revision || revision<=focus.revision || !globalThis.crypto?.subtle)return null;
  const undo={...change.restore,clipId:focus.clipId};
  const cut=reversibleCut(view,undo);
  if(!cut)return null;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cut.expected));
  const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  if(hash!==change.beforeHash)return null;
  return {projectId,sequenceId,revision,expected:cutSignature(view.items,view.settings.fps),direction:'undo',undo,redo:cut.undo};
}

/** A trimmed sequence can end partway through a second. Avoid a one-second jump on rounding. */
export function editClock(seconds:number,locale:string,precise=false) {
  const ticks=Math.round(Math.max(0,seconds)*100);
  const fraction=ticks%100;
  const clock=timelineClock(Math.floor(ticks/100));
  if(!precise&&!fraction)return clock;
  return clock+(locale==='fr'||locale==='es'?',':'.')+String(fraction).padStart(2,'0');
}

// A shorter picture cut need not shorten a voice or music track. Report
// the two saved end points in frames, independently of selection or playback.
export function audioAfterPicture(data: StudioConversationTimeline | undefined, locale: string) {
  if (!data) return null;
  let picture = 0;
  let audio = 0;
  for (const clip of data.clips) {
    const end = clip.startFrame + clip.durationFrames;
    if (clip.kind === 'audio') audio = Math.max(audio, end);
    else picture = Math.max(picture, end);
  }
  if (!picture || audio <= picture) return null;
  return {picture: editClock(picture / data.fps, locale), audio: editClock(audio / data.fps, locale)};
}
