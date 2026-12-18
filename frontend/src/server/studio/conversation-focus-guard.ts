import {createHash} from 'node:crypto';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {timelineCutSignature,clipChangeSchema,savedEditSchema,timelineFocusMatches,type SavedEdit,type ClipChange,type ConversationFocus} from '@/lib/studio/conversation-focus';
import type {StudioActionRequest, StudioActionResult} from '@/lib/studio/conversation-action-contract';
import {AgentApiError} from '@/server/agent-api/errors';

type Edit = Extract<StudioActionRequest,{action:'timeline.edit'}>;

/**
 * Scope this turn to the selected clip. Only receipts for our own successful
 * writes advance the cursor. A concurrent change never silently retargets it.
 * The command still enforces ownership, locks, idempotency and expectedRevision.
 */
export function createTimelineFocusGuard(focus: ConversationFocus | undefined,projectId:string,reportSavedEdit=false) {
  let revision = focus?.revision;
  let lastRead: StudioConversationTimeline | undefined;
  let change: ClipChange | undefined;
  let saved: SavedEdit | undefined;
  let checked = false;
  function targetsSelection(action: Edit) {
    return !!focus && action.sequenceId === focus.sequenceId && action.expectedRevision === revision &&
      'clipId' in action.edit && action.edit.clipId === focus.clipId;
  }
  function receipt(action:Edit, revision:number) {
    const edit=action.edit;
    if(!('clipId' in edit)||!lastRead||lastRead.revision!==action.expectedRevision||lastRead.sequenceId!==action.sequenceId)return;
    const clip=lastRead.clips.find(item=>item.id===edit.clipId);
    if(!clip)return;
    const restore=edit.kind==='trim'?{kind:edit.kind,edge:edit.edge,durationFrames:clip.durationFrames}:
      edit.kind==='move'?{kind:edit.kind,startFrame:clip.startFrame}:
      edit.kind==='gain'?{kind:edit.kind,volume:clip.volume??100}:null;
    if(!restore)return;
    return clipChangeSchema.safeParse({revision,restore,
      beforeHash:createHash('sha256').update(timelineCutSignature(lastRead.clips)).digest('hex')}).data;
  }
  return {
    change:()=>change,
    savedEdit:()=>saved,
    assertEdit(action: Edit) {
      if (focus && (!checked || !targetsSelection(action))) {
        throw new AgentApiError('PARAMETER_INVALID',
          'Read the selected clip at the requested revision. If it changed or another clip is needed, stop and ask the client to reselect.');
      }
    },
    observe<T extends StudioActionResult>(action: StudioActionRequest, result: T): T {
      // Only a successful command in this turn can open a preview. This is
      // independent from the selection guard and confers no write permission.
      if(reportSavedEdit && action.action==='timeline.edit' && result.ok && result.action==='timeline.edit'
        && result.data.projectId===projectId && result.data.sequenceId===action.sequenceId && result.data.changed
        && (!focus||checked&&targetsSelection(action))) {
        const {clip,revision,sequenceId}=result.data;
        saved=clip && (!('clipId' in action.edit)||action.edit.clipId===clip.id)
          ? savedEditSchema.safeParse({sequenceId,clipId:clip.id,revision,beforeRevision:action.expectedRevision}).data : undefined;
        if(!focus)change=saved?receipt(action,revision):undefined;
      }
      if (!focus) {
        if(reportSavedEdit && action.action==='timeline.read'){
          lastRead=result.ok&&result.action==='timeline.read'&&result.data.projectId===projectId?result.data:undefined;
        }
        if(action.action==='timeline.edit')lastRead=undefined;
        return result;
      }
      if (action.action === 'timeline.read') {
        checked = result.ok && result.action === 'timeline.read' && result.data.projectId === projectId &&
          (revision === focus.revision ? timelineFocusMatches(focus, result.data) :
            result.data.sequenceId === focus.sequenceId && result.data.revision === revision &&
            result.data.clips.some(clip => clip.id === focus.clipId));
        lastRead=checked && result.ok && result.action==='timeline.read'?result.data:undefined;
      }
      if (action.action === 'timeline.edit') {
        if (checked && targetsSelection(action) && result.ok && result.action === 'timeline.edit' &&
          result.data.projectId === projectId && result.data.sequenceId === focus.sequenceId &&
          (result.data.changed ? result.data.revision > action.expectedRevision : result.data.revision === action.expectedRevision)) {
          if(result.data.changed)change=receipt(action,result.data.revision);
          revision = result.data.revision;
        }
        checked = false;lastRead=undefined;
      }
      return result;
    },
  };
}
