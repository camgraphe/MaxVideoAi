import { KLING_V4_PROMPT_MAX_CHARS } from '@/config/fal-engines/kling-v4';
import { KLING_V45_ID, KLING_V45_PROMPT_MAX_CHARS } from '@/config/fal-engines/kling-v4-5-preview';
import { isKlingV45PromptWithinLimit } from '@/lib/kling-v4-5-preview-controls';
import { FLUX_FAST_PROMPT_MAX_CHARS } from '@/lib/flux-ltx-operations';
import { normalizeVideoOperation, VIDEO_OPERATIONS } from '@/lib/video-operation';
import { klingOwnedElementsSchema, klingOwnedElementsProperty } from '@/lib/kling-owned-elements';
import {z} from 'zod';
import {toolAssetRefSchema} from '@/lib/toolbox/contract';
import {AUDIO_LANGUAGE_VALUES, AUDIO_MOOD_VALUES,AUDIO_PACK_VALUES} from '@/lib/audio-generation';
import {CANONICAL_VIDEO_GENERATION_MODES} from '@/server/agent-api/generation-types';
import {conversationAspectRatioPattern,conversationAspectRatioSchema,conversationSelectionFields,conversationSelectionProperties} from './conversation-creation-contract';
import {STUDIO_CONVERSATION_MAX_ATTACHMENTS,conversationPreparationReplyProperty,conversationCreationPromptProperty} from './conversation-creation-contract';

const reply = z.string().min(1).max(2400);
export const conversationMediaReferenceSchema=z.object({ref:toolAssetRefSchema,role:z.enum(['reference','source','first_frame','middle_frame','last_frame','mask']),slot:z.number().int().min(0).max(STUDIO_CONVERSATION_MAX_ATTACHMENTS-1).nullable().optional()}).strict();
const audioReferences=z.array(z.object({role:z.enum(['source_video','voice_sample']),asset:toolAssetRefSchema}).strict()).max(2).nullable().optional();
export const studioShotPlanSchema = z.array(z.object({prompt: z.string().trim().min(1).max(512), durationSec: z.number().int().min(1).max(30)}).strict()).min(1).max(30);
const studioSubjectSchema = z.discriminatedUnion('kind', [
  z.object({kind:z.literal('image'),frontalReferenceSlot:z.number().int().min(0).max(49),referenceSlots:z.array(z.number().int().min(0).max(49)).min(1).max(3)}).strict(),
  z.object({kind:z.literal('video'),referenceSlot:z.number().int().min(0).max(49)}).strict(),
]);
// Older strict tool calls used an empty string when the source supplied the framing.
const videoAspectRatio = z.preprocess(value => value === '' ? null : value, conversationAspectRatioSchema.nullable().default(null));
const videoAspectRatioProperty = {
  type: ['string', 'null'], pattern: conversationAspectRatioPattern.source,
  description: 'Read the selected operation or mode in model_details. Use null for inherited source framing. Otherwise use a supported aspectRatios value. Use auto only when listed.',
} as const;

export const studioVideoActionSchema = z.object({
  elements: klingOwnedElementsSchema.nullable().optional(),
  operation: z.enum(VIDEO_OPERATIONS).nullable().optional(),
  shotPlan: studioShotPlanSchema.nullable().optional(),
  subjects: z.array(studioSubjectSchema).min(1).max(7).nullable().optional(),
  action: z.literal('video.prepare'), reply, prompt: z.string().max(KLING_V45_PROMPT_MAX_CHARS).default(''),
  aspectRatio: videoAspectRatio, source: toolAssetRefSchema.nullable(),
  ...conversationSelectionFields, mode: z.enum(CANONICAL_VIDEO_GENERATION_MODES).nullable().optional(),
  references: z.array(conversationMediaReferenceSchema).max(STUDIO_CONVERSATION_MAX_ATTACHMENTS).nullable().optional(),
  assembleExtension:z.boolean().nullable().optional(),
}).strict();
export const studioVoiceActionSchema = z.object({
  action: z.literal('voice.prepare'), reply, script: z.string().trim().min(1).max(5000), language: z.enum(AUDIO_LANGUAGE_VALUES),
  ...conversationSelectionFields,references:audioReferences,
}).strict();
export const studioMusicActionSchema = z.object({
  action: z.literal('music.prepare'), reply, prompt: z.string().trim().min(1).max(2500), mood: z.enum(AUDIO_MOOD_VALUES),
  ...conversationSelectionFields,references:audioReferences,
}).strict();
export const studioAudioActionSchema=z.object({action:z.literal('audio.prepare'),reply,prompt:z.string().max(12000),mode:z.enum(AUDIO_PACK_VALUES),...conversationSelectionFields,references:audioReferences}).strict();
export function validateStudioVideoPrompt(value: {action: string; modelId?: string | null; mode?: string | null; prompt?: string; operation?: string | null; shotPlan?: unknown}, context: z.RefinementCtx) {
  if (value.action !== 'video.prepare') return;
  let operation;
  // Preparation infers an omitted mode from typed sources; do not invent t2v here.
  // Its canonical validation checks operation compatibility after that inference.
  try { operation = value.mode == null ? value.operation??undefined
    : normalizeVideoOperation(value.modelId??'',value.mode,value.operation??undefined); }
  catch { context.addIssue({code:z.ZodIssueCode.custom,path:['operation'],message:'Choose a supported operation for this model and mode.'}); return; }
  const prompt = value.prompt ?? '';
  if (value.modelId === KLING_V45_ID ? !isKlingV45PromptWithinLimit(prompt) : prompt.length > KLING_V4_PROMPT_MAX_CHARS) {
    context.addIssue({code:z.ZodIssueCode.custom,path:['prompt'],message:'Shorten the prompt for the selected video model.'});
    return;
  }
  if(value.shotPlan!=null) {
    if(value.modelId==='kling-v4'&&['t2v','i2v','ref2v'].includes(value.mode??'t2v')&&!prompt.trim())return;
    context.addIssue({code:z.ZodIssueCode.custom,path:['shotPlan'],message:'Use one V4 shot plan or a single prompt.'});return;
  }
  if (value.modelId === 'kling-v4-flash' && value.mode === 'i2v') return;
  const promptUnsupported = ['h3-relight','ltx23-reframe','flux-draft-enhance'].includes(operation??'');
  if (promptUnsupported ? Boolean(prompt.trim()) : operation === 'h3-recast' ? prompt.length > 2000 : !prompt.trim()
    || (operation === 'flux-fast-edit' && prompt.length > FLUX_FAST_PROMPT_MAX_CHARS))
    context.addIssue({code:z.ZodIssueCode.custom,path:['prompt'],message:promptUnsupported ? 'This operation does not accept a prompt.' : 'Provide a valid prompt for the selected operation.'});
}
export const studioMediaIntentSchema = z.discriminatedUnion('action', [studioVideoActionSchema, studioVoiceActionSchema, studioMusicActionSchema,studioAudioActionSchema]).superRefine(validateStudioVideoPrompt);
export type StudioMediaIntent = z.infer<typeof studioMediaIntentSchema>;

export function conversationMediaRefProperties(jobOutputs=true,kinds:readonly string[]=['image','video','audio']) {return {anyOf:kinds.flatMap(kind=>[
  {type:'object',additionalProperties:false,required:['type','assetId','kind'],properties:{type:{type:'string',enum:['asset']},assetId:{type:'string'},kind:{type:'string',enum:[kind]}}},
  ...(jobOutputs?[{type:'object',additionalProperties:false,required:['type','jobId','outputId','kind'],properties:{type:{type:'string',enum:['job-output']},jobId:{type:'string'},outputId:{type:'string'},kind:{type:'string',enum:[kind]}}}]:[]),
])};}
export function conversationMediaReferencesProperties(jobOutputs=true){return {type:['array','null'],maxItems:STUDIO_CONVERSATION_MAX_ATTACHMENTS,items:{type:'object',additionalProperties:false,required:['ref','role','slot'],properties:{ref:conversationMediaRefProperties(jobOutputs),role:{type:'string',enum:['reference','source','first_frame','middle_frame','last_frame','mask']},slot:{type:['integer','null'],minimum:0,maximum:STUDIO_CONVERSATION_MAX_ATTACHMENTS-1,description:'Use an ordered zero-based slot only when model_details permits ordered source/reference media; otherwise null.'}}}};}
const shotPlanProperties={type:['array','null'],minItems:1,maxItems:30,description:'Only when model_details exposes multiPrompt: explicit ordered shots. Set prompt to an empty string. Whole-second durations must total the requested duration; model-specific bounds still apply. Use null for a single prompt.',items:{type:'object',additionalProperties:false,required:['prompt','durationSec'],properties:{prompt:{type:'string',minLength:1,maxLength:512},durationSec:{type:'integer',minimum:1,maximum:30}}}};
const subjectsProperties={type:['array','null'],minItems:1,maxItems:7,description:'Only when model_details exposes subjects. Ordered subjects tied to zero-based role=reference positions in references. Use owned attached assets or ready project outputs. Voice bindings are unavailable.',items:{anyOf:[
  {type:'object',additionalProperties:false,required:['kind','frontalReferenceSlot','referenceSlots'],properties:{kind:{type:'string',enum:['image']},frontalReferenceSlot:{type:'integer',minimum:0,maximum:49},referenceSlots:{type:'array',minItems:1,maxItems:3,items:{type:'integer',minimum:0,maximum:49}}}},
  {type:'object',additionalProperties:false,required:['kind','referenceSlot'],properties:{kind:{type:'string',enum:['video']},referenceSlot:{type:'integer',minimum:0,maximum:49}}},
]}};
const source={anyOf:[...conversationMediaRefProperties().anyOf,{type:'null'}]};
const audioReferenceProperties={type:['array','null'],maxItems:2,items:{type:'object',additionalProperties:false,required:['role','asset'],properties:{role:{type:'string',enum:['source_video','voice_sample']},asset:conversationMediaRefProperties(true,['video','audio'])}}};
export const STUDIO_MEDIA_DIRECTOR_TOOLS = [
  {action: 'media.read', name: 'media_read', description: 'Read ready outputs generated in this project and their exact owned identities. No generation or charge.', properties: {}},
  {action: 'video.prepare', name: 'video_prepare', description: 'Prepare one exact video quote using an executable model, mode, settings and typed owned references from model_details. Supports creation, first/last frames, references, clip editing, extension, audio-to-video, retake and reframing when the selected model exposes that mode. Use durationSec, never duration; source-derived duration and temporal ranges must match measured media facts. Select exact attached assets or ready project outputs from media_read; never supply URLs. References guide generation. When model_details exposes keyframeIndexes, images can be pinned to frames within the generated clip; this does not edit the project timeline. Source is a single-input shortcut (image first frame, video/audio source); keep it null with explicit references. Success ends this turn, awaiting client confirmation.', properties: {reply: conversationPreparationReplyProperty, prompt: {...conversationCreationPromptProperty,maxLength:KLING_V45_PROMPT_MAX_CHARS,description:conversationCreationPromptProperty.description+' For H3 Relight, LTX 2.3 Reframe and Draft Enhance use an empty string. H3 Recast accepts an optional prompt of at most 2000 characters.'}, shotPlan:shotPlanProperties, subjects:subjectsProperties, aspectRatio: videoAspectRatioProperty, source, ...conversationSelectionProperties, elements: klingOwnedElementsProperty, operation: {type: ['string','null'], enum: [...VIDEO_OPERATIONS,null], description: 'Use the operation in model_details. Omit inherited timing and framing from settings. To retain the original soundtrack, use the operation’s supported source-audio setting (such as keepAudio). Without one, explain the limitation.'}, mode: {type: ['string','null'],enum: [...CANONICAL_VIDEO_GENERATION_MODES,null]}, references: conversationMediaReferencesProperties(),assembleExtension:{type:['boolean','null'],description:'For extend, true/null prepares safe automatic assembly of an original plus separate continuation after confirmation and completion. Use false when the client wants only the continuation or no timeline change. Other modes ignore this field.'}}},
  {action: 'voice.prepare', name: 'voice_prepare', description: 'Write narration and choose an available voice variant and supported settings from model_details. Duration follows the script. A supported voice_sample reference selects an exact owned attached sample or ready project output. For a new line in the same voice, retain the exact model and preset ID or reuse the same authorized sample with a compatible variant. Supply the actual target-language line. A sample guides speech, with no lip sync or automatic translation. Success ends this turn with a quote requiring explicit client confirmation.', properties: {reply: conversationPreparationReplyProperty, script: {type: 'string',description: 'Preserve the requested narration verbatim, including accents and punctuation, unless the client asks for a rewrite.'}, language: {type: 'string', enum: [...AUDIO_LANGUAGE_VALUES]}, ...conversationSelectionProperties,references:audioReferenceProperties}},
  {action: 'music.prepare', name: 'music_prepare', description: 'Write music direction and choose available duration and settings from model_details. Select source_video only when supported by this pack; it is measured video context, not continuation of an audio recording. Success ends this turn with an exact quote requiring explicit client confirmation.', properties: {reply: conversationPreparationReplyProperty, prompt: {type: 'string'}, mood: {type: 'string', enum: [...AUDIO_MOOD_VALUES]}, ...conversationSelectionProperties,references:audioReferenceProperties}},
  {action:'audio.prepare',name:'audio_prepare',description:'Prepare one exact Audio quote for an available pack: music, narration, sound effects, song, ambience, cinematic sound design or cinematic narration. Inspect model_details and audioWorkflow for exact settings and required, optional or unsupported source_video and voice_sample roles. Cinematic packs require source_video and preserve the picture. The effects track excludes source dialogue and singing. Present music and scripted voice-over as separate options and show the selected layers. Put requested text-only exclusions in the exact prompt. For a new video from an image or prompt, use video_prepare with supported generated audio. References must be currently attached owned media or ready project outputs; no URLs. Keep narration/lyrics exact in settings. Success ends this turn awaiting explicit client confirmation.',properties:{reply:conversationPreparationReplyProperty,prompt:{type:'string'},mode:{type:'string',enum:[...AUDIO_PACK_VALUES]},...conversationSelectionProperties,references:audioReferenceProperties}},
] as const;
