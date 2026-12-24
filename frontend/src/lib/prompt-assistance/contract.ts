import {storyboardContextSchema} from './storyboard';
import {z} from 'zod';
import {promptWorkflowSchema,promptWorkflows} from './session';
import {toolAssetRefSchema} from '@/lib/toolbox/contract';
import {MAX_GENERATION_REFERENCES} from '@/lib/generation-reference-limits';
import {studioAssistantModelSchema,type StudioAssistanceStatus,type AssistanceNextAction} from '@/lib/studio/assistance-contract';
import {PROMPT_ASSISTANCE_TEXT_MAX_CHARS} from './limits';
import {promptReferenceLocationSchema,promptAnalysisRequestSchema} from './analysis-request';
export {promptReferenceLocationSchema} from './analysis-request';

const setting = z.union([z.string().max(5000),z.number().finite(),z.boolean(),z.null()]);
export type PromptReferenceLocation = z.infer<typeof promptReferenceLocationSchema>;
export const promptAssistanceDraftSchema = z.object({
  surface:z.enum(['video','image','audio']), engineId:z.string().min(1).max(100), mode:z.string().min(1).max(60),
  workflow:promptWorkflowSchema.optional(),
  storyboard:storyboardContextSchema.optional(),
  target:z.enum(['prompt','script','lyrics']), text:z.string().max(PROMPT_ASSISTANCE_TEXT_MAX_CHARS),
  settings:z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(80),setting).refine(value=>Object.keys(value).length<=60),
  readOnlyText:z.object({negativePrompt:z.string().max(5000).optional(),lyrics:z.string().max(3500).optional(),musicalDirection:z.string().max(2000).optional()}).strict().optional(),
  references:z.array(promptReferenceLocationSchema.extend({label:z.string().max(40),ref:toolAssetRefSchema.nullable()})).max(MAX_GENERATION_REFERENCES),
}).strict().refine(value=>!value.workflow||(promptWorkflows[value.surface] as readonly string[]).includes(value.workflow),'Workflow does not belong to this generator.')
  .refine(draft => draft.workflow === 'storyboard'
    ? Boolean(draft.storyboard && draft.target === 'prompt' && !draft.readOnlyText
      && (!(draft.storyboard.editShots || draft.storyboard.voice || draft.storyboard.editor) || draft.surface === 'image'))
    : !draft.storyboard, 'Storyboard context only belongs to the storyboard editor.')
  .refine(draft => {
    if (draft.workflow === 'soundtrack' || draft.workflow === 'soundtrack-voice') {
      const voice = draft.workflow === 'soundtrack-voice';
      return draft.mode === (voice ? 'cinematic_voice' : 'cinematic') && draft.target === (voice ? 'script' : 'prompt')
        && !draft.readOnlyText && draft.references.length === 0;
    }
    return true;
  }, 'Invalid soundtrack editor.')
  .refine(draft => {
    // The style and lyrics chats have distinct scopes. Neither can restore or edit the other's proposal.
    if (draft.workflow === 'song-lyrics') {
      return draft.surface === 'audio' && draft.mode === 'song' && draft.target === 'lyrics'
        && Object.keys(draft.readOnlyText ?? {}).every(key => key === 'musicalDirection');
    }
    return draft.readOnlyText?.musicalDirection === undefined;
  }, 'Invalid song editor or companion text.');
// Navigation hints describe visible controls only. Media admission still uses draft.references.
const pickerRole = z.enum(['image', 'startImage', 'endImage', 'guideImage', 'mask', 'video', 'sourceVideo', 'audio']);
export type PromptPickerRole = z.infer<typeof pickerRole>;
export const promptAssistanceRequestSchema = z.object({
  sessionId:z.string().uuid(),requestId:z.string().uuid(),draftRevision:z.number().int().nonnegative(),
  assistanceModel:studioAssistantModelSchema.optional(),assistanceRevision:z.number().int().nonnegative().optional(),
  locale:z.enum(['en','fr','es']),message:z.string().trim().min(1).max(PROMPT_ASSISTANCE_TEXT_MAX_CHARS),draft:promptAssistanceDraftSchema,
  referencePicker:z.array(pickerRole).max(pickerRole.options.length).optional(),
  activeSuggestion:z.string().trim().min(1).max(PROMPT_ASSISTANCE_TEXT_MAX_CHARS).optional(),
}).strict().refine(value=>(value.assistanceModel===undefined)===(value.assistanceRevision===undefined),'Model and assistance revision must be provided together.');
export type PromptAssistanceDraftContext = Omit<z.infer<typeof promptAssistanceDraftSchema>,'text'|'target'>;
export type PromptAssistanceRequest = z.infer<typeof promptAssistanceRequestSchema>;
export const promptAssistanceReplySchema = z.object({reply:z.string().trim().min(1).max(PROMPT_ASSISTANCE_TEXT_MAX_CHARS),text:z.string().trim().min(1).max(PROMPT_ASSISTANCE_TEXT_MAX_CHARS).nullable(),analysisRequest:promptAnalysisRequestSchema.optional()}).strict();
export type PromptAssistanceReply = z.infer<typeof promptAssistanceReplySchema>;
export type PromptAssistanceResult = {
  sessionId:string;requestId:string;draftRevision:number;target:PromptAssistanceRequest['draft']['target'];message:string;
  state:'pending'|'unknown'|'complete'|'failed';phase?:'queued'|'preparing'|'calling'|'recovering';deadlineAt?:string; reply?:PromptAssistanceReply; error?:string;
  unavailableReference?:PromptReferenceLocation;
  assistance:StudioAssistanceStatus; safeToRetry?:boolean; nextAction?:AssistanceNextAction;
};
export const PROMPT_ASSISTANCE_LIVE = process.env.NEXT_PUBLIC_PROMPT_ASSISTANCE_LIVE === '1';
