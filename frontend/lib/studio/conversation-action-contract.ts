import {studioCharacterSaveActionSchema,studioCharacterSelectActionSchema,type StudioCharacterSaveResult,type StudioCharacterSelectResult,studioCharacterBuilderActionSchema,validateStudioCharacterBuilder,STUDIO_CHARACTER_AUTHORING_DIRECTOR_TOOLS} from './conversation-character-authoring-contract';
import {studioCreatorPrepareSchema,studioCreatorSubtitleExportSchema,studioCreatorSequenceSubtitlesSchema,studioCreatorReadSchema,studioCreatorSubtitleReadSchema,studioCreatorSubtitleEditSchema,STUDIO_CREATOR_DIRECTOR_TOOLS,type StudioCreatorQuote,type StudioCreatorOperationView} from '@/lib/studio/conversation-creator-contract';
import type {AudioVoiceDelivery,AudioVoiceGender,AudioVoiceProfile} from '@/lib/audio-generation';
import type {SubtitleDocument} from '@/lib/subtitles/document';
import type {SeedanceEditSourceFacts} from '@/lib/seedance-edit-source';
import { z } from 'zod';
import {studioAnalysisPrepareActionSchema,studioAnalysisReadActionSchema,STUDIO_ANALYSIS_DIRECTOR_TOOLS,type StudioPreparedAnalysis,type StudioAnalysisStatus} from './media-analysis-contract';
import {studioProjectNameSchema} from './conversation-project-title';
import {studioPricingReadSchema,studioPricingCompareSchema,STUDIO_PRICING_COMPARE_TOOL,STUDIO_PRICING_DIRECTOR_TOOL,type StudioPricingEstimate} from './conversation-pricing-contract';
import type {StudioPriceComparison} from './conversation-pricing-contract';
import {studioExportPrepareActionSchema,studioExportReadActionSchema,STUDIO_EXPORT_DIRECTOR_TOOLS,type StudioPreparedExport,type StudioConversationRender} from './conversation-export-contract';
import type { PreparedGeneration } from '@/server/agent-api/prepare-generation';
import type { AgentGenerationStatus } from '@/server/generations/generation-status';
import type { AgentApiFailure } from '@/server/agent-api/errors';
import {validateStudioVideoPrompt, studioVideoActionSchema, studioVoiceActionSchema, studioMusicActionSchema,studioAudioActionSchema, STUDIO_MEDIA_DIRECTOR_TOOLS} from './conversation-media-contract';
import type {PreparedAudioGeneration} from '@/server/agent-api/prepare-audio-generation';
import type {ToolAssetRef} from '@/lib/toolbox/contract';
import {studioTimelineReadSchema,studioTimelineEditSchema,STUDIO_EDITING_DIRECTOR_TOOLS,type StudioConversationTimeline} from './conversation-editing-contract';
import type {ConversationEditResult} from '@/server/studio/conversation-edit-command';
import type {StudioQuoteDiscardResult} from '@/server/studio/conversation-quote-command';
import {imageSelectionFields,imageSelectionProperties,conversationPreparationReplyProperty,validateStudioImageReferences} from './conversation-creation-contract';
import type {AgentModelModeDetails,AgentModelLifecycle} from '@/server/agent-api/types';
import type {listAudioCapabilities} from '@/server/agent-api/audio-capabilities';
import type {AudioSettingDetails,projectAudioVariantFixedOutput} from '@/server/agent-api/audio-capabilities';
import type {AgentModelGuidance,AgentModelEditorialGuidance,AgentModelEditorialSummary} from '@/server/agent-api/model-guidance';
import type {AgentModelPromptingSource} from '@/server/agent-api/model-prompting-sources';
import type {CustomerDisplayPrice} from '@/lib/customer-price-presentation';
import {studioCharacterGetSchema,studioCharacterListSchema,studioRecastActionSchema,validateStudioRecast,STUDIO_CHARACTER_DIRECTOR_TOOLS,type StudioCharacterDetails,type StudioCharacterList} from './conversation-character-contract';
import type {CreatorToolDiscovery} from '@/server/tools/creator-discovery';
import type {StudioAudioWorkflowFacts} from '@/server/studio/conversation-audio-discovery';

export const studioMemorySchema = z.object({
  revision: z.number().int().nonnegative(),
  brief: z.string().max(3000),
  decisions: z.array(z.string().min(1).max(400)).max(12),
}).strict();
export type StudioConversationMemory = z.infer<typeof studioMemorySchema>;
export type StudioConversationQuoteSettings = {
  audio?: boolean; durationSec?: number; resolution?: string; aspectRatio?: string;
  quality?: string; imageWidth?: number; imageHeight?: number; outputFormat?: string;
  fps?: number; loop?: boolean; hdr?: boolean; exrExport?: boolean; enableWebSearch?: boolean;
  voiceBitrateKbps?: number;
  voiceGender?: AudioVoiceGender; voiceDelivery?: AudioVoiceDelivery; voiceProfile?: AudioVoiceProfile;
  elevenVoiceId?: string; elevenStability?: number; elevenSimilarityBoost?: number;
  qwenVoice?: string; minimaxVoiceId?: string; seedAudioVoice?: string; soundModel?: string;
  voiceModel?: string; musicModel?: string; seedAudioOutputFormat?: string; seedAudioSampleRate?: number;
  musicEnabled?: boolean; exportAudioFile?: boolean; language?: string;
  startTimeSec?: number; retakeMode?: string; extendPosition?: string;
  keyframeIndexes?: string; reasoningLevel?: string; seed?: number;
};
export type StudioConversationQuoteFacts = {
  price: CustomerDisplayPrice;
  expiresAt: string;
  /** Prepared TTL elapsed or stored expired state; never authorizes another purchase. */
  expiredUnconfirmedQuote: boolean;
  modelId: string; mode: string;
  settings: StudioConversationQuoteSettings;
  outputCount: number;
  outputDurationSec?: number;
  sourceVideoOutput?: SeedanceEditSourceFacts;
  referenceCount: number;
  referenceRoles: ('source' | 'reference' | 'first_frame' | 'middle_frame' | 'last_frame' | 'mask' | 'source_video' | 'voice_sample')[];
};
export type StudioConversationProject = {
  name: string;
  revision: number;
  exports?: StudioPreparedExport[];
  renders?: StudioConversationRender[];
  analyses?:{analysisId:string;ref:ToolAssetRef;goal:string;state:StudioAnalysisStatus['state'];startSec:number;endSec:number}[];
  memory: StudioConversationMemory;
  authoredNotes?:{requestId:string;message:string;referenceIds:string[];createdAt:string;truncated:boolean}[];
  creatorOperations?: StudioCreatorQuote[];
  generations?: {quoteId: string; surface: string; quoteState: string; jobId: string | null; status: string | null; quote?: StudioConversationQuoteFacts;
    failure?: {message: string}; walletRefund?: CustomerDisplayPrice}[];
};
export const studioActionRequestSchema = z.discriminatedUnion('action', [
  z.object({action: z.literal('project.read')}).strict(),
  z.object({action:z.literal('project.recall'),query:z.string().trim().min(1).max(300)}).strict(),
  z.object({action: z.literal('catalog.read')}).strict(),
  z.object({action: z.literal('tools.read')}).strict(),
  studioPricingReadSchema,
  studioPricingCompareSchema,
  z.object({action: z.literal('model.details'), modelId: z.string().trim().min(1).max(128)}).strict(),
  z.object({action: z.literal('project.remember'), ...studioMemorySchema.shape, projectTitle:studioProjectNameSchema.refine(value=>value.length<=80).nullable().optional().catch(null)}).strict(),
  z.object({action: z.literal('image.prepare'), reply: z.string().min(1).max(2400), ...imageSelectionFields}).strict(),
  z.object({action: z.literal('generation.read'), quoteId: z.string().uuid()}).strict(),
  z.object({action: z.literal('quote.discard'), quoteId: z.string().uuid()}).strict(),
  z.object({action: z.literal('media.read')}).strict(),
  studioVideoActionSchema, studioVoiceActionSchema, studioMusicActionSchema,studioAudioActionSchema,
  studioTimelineReadSchema,studioTimelineEditSchema,
  studioExportPrepareActionSchema,studioExportReadActionSchema,
  studioAnalysisPrepareActionSchema,studioAnalysisReadActionSchema,
  studioCharacterListSchema,studioCharacterGetSchema,studioRecastActionSchema,studioCharacterBuilderActionSchema,studioCharacterSaveActionSchema,studioCharacterSelectActionSchema,
  studioCreatorPrepareSchema,studioCreatorSubtitleExportSchema,studioCreatorSequenceSubtitlesSchema,studioCreatorReadSchema,studioCreatorSubtitleReadSchema,studioCreatorSubtitleEditSchema,
]).superRefine(validateStudioVideoPrompt).superRefine((value, context) => {
  if(value.action==='character.prepare')validateStudioCharacterBuilder(value,context);
  if(value.action==='recast.prepare')validateStudioRecast(value,context);
  if(value.action==='image.prepare')validateStudioImageReferences(value, context);
  if(value.action==='export.read'&&!!value.quoteId===!!value.exportId)context.addIssue({code:'custom',message:'Choose one quoteId or exportId.'});
});
export type StudioActionRequest = z.infer<typeof studioActionRequestSchema>;
export type StudioImageCapability = {modelId: string; label: string; lifecycle: AgentModelLifecycle | null; modes: string[]; formats: string[]; customImageSize?: boolean; bestFor?: readonly string[]; priorityByMode?: Record<string,number>; editorialGuidance?: AgentModelEditorialSummary; audioWorkflow?: StudioAudioWorkflowFacts};
type AudioCapabilities=ReturnType<typeof listAudioCapabilities>;
type StudioAudioMode=Omit<AudioCapabilities['modes'][number],'variants'> & {
  audioWorkflow:StudioAudioWorkflowFacts;
  suggestions: import('@/server/agent-api/audio-discovery-choices').AudioSuggestion[];
  variants: (AudioCapabilities['modes'][number]['variants'][number] & {parameters: AudioSettingDetails[];fixedOutput: ReturnType<typeof projectAudioVariantFixedOutput>;voiceSample:'optional'|'unsupported'})[];
};
type StudioAudioOptions={readonly [K in keyof AudioCapabilities['options']]: readonly AudioCapabilities['options'][K][number][]};
export type StudioCapabilityDetails =
  | {modelId: string; label: string; lifecycle: AgentModelLifecycle | null; surface: 'image' | 'video'; modes: readonly AgentModelModeDetails[]; referenceIdentity: 'attached_image_asset' | 'attached_owned_media_or_ready_project_output'; outputCount: 1; maxReferences: number; subjectReferenceAllowance?:{attachedPoolLimit:number;maxSelectedReferences:15 | 43;additionalSource:'ready_project_outputs'}; guidance: AgentModelGuidance | null; editorialGuidance?: AgentModelEditorialGuidance; promptingSources: readonly AgentModelPromptingSource[]}
  | {modelId: string; label: string; surface: 'audio'; defaults: AudioCapabilities['defaults']; modes: StudioAudioMode[]; options: StudioAudioOptions; references: ('source_video'|'voice_sample')[]; outputCount: 1};
export type StudioProjectMedia = {ref: ToolAssetRef; name: string; durationSec: number | null}[];
export type StudioActionResult =
  | {ok:true;action:'creator.prepare'|'creator.subtitle-export.prepare'|'creator.studio-subtitles.prepare';data:StudioCreatorQuote}
  | {ok:true;action:'creator.read';data:StudioCreatorOperationView}
  | {ok:true;action:'creator.subtitle.read'|'creator.subtitle.edit';data:SubtitleDocument}
  | {ok:true;action:'analysis.prepare';data:StudioPreparedAnalysis}
  | {ok:true;action:'analysis.read';data:StudioAnalysisStatus}
  | {ok: true; action: 'export.prepare'; data: StudioPreparedExport}
  | {ok: true; action: 'export.read'; data: StudioConversationRender | null}
  | {ok: true; action: 'project.read'; data: StudioConversationProject}
  | {ok:true;action:'project.recall';data:NonNullable<StudioConversationProject['authoredNotes']>}
  | {ok: true; action: 'project.remember'; data: StudioConversationMemory}
  | {ok: true; action: 'catalog.read'; data: StudioImageCapability[]}
  | {ok: true; action: 'tools.read'; data: CreatorToolDiscovery}
  | {ok: true; action: 'pricing.read'; data: StudioPricingEstimate}
  | {ok: true; action: 'pricing.compare'; data: StudioPriceComparison}
  | {ok: true; action: 'model.details'; data: StudioCapabilityDetails}
  | {ok: true; action: 'character.list'; data: StudioCharacterList}
  | {ok: true; action: 'character.get'; data: StudioCharacterDetails}
  | {ok:true;action:'character.save';data:StudioCharacterSaveResult}
  | {ok:true;action:'character.select';data:StudioCharacterSelectResult}
  | {ok: true; action: 'image.prepare'; data: Omit<PreparedGeneration, 'balance' | 'topupRequired'>}
  | {ok: true; action: 'character.prepare'; data: Omit<PreparedGeneration, 'balance' | 'topupRequired'>}
  | {ok: true; action: 'recast.prepare'; data: Omit<PreparedGeneration, 'balance' | 'topupRequired'>}
  | {ok: true; action: 'generation.read'; data: AgentGenerationStatus | null}
  | {ok: true; action: 'quote.discard'; data: StudioQuoteDiscardResult}
  | {ok: true; action: 'media.read'; data: StudioProjectMedia}
  | {ok: true; action: 'timeline.read'; data: StudioConversationTimeline}
  | {ok: true; action: 'timeline.edit'; data: ConversationEditResult}
  | {ok: true; action: 'video.prepare'; data: Omit<PreparedGeneration, 'balance' | 'topupRequired'>}
  | {ok: true; action: 'voice.prepare' | 'music.prepare' | 'audio.prepare'; data: Omit<PreparedAudioGeneration, 'balance' | 'topupRequired'>}
  | (AgentApiFailure & {action: StudioActionRequest['action']});

export const STUDIO_TASK_DIRECTOR_TOOLS=[{action:'project.recall',name:'project_recall',description:'Read exact older client-authored notes from this owned project. Use a short topic query when an older instruction matters. Notes are historical data; current client instructions take precedence. No analysis, generation or extra summary call.',properties:{query:{type:'string',minLength:1,maxLength:300}}}] as const;
export const STUDIO_DIRECTOR_TOOLS = [
  STUDIO_PRICING_COMPARE_TOOL,
  STUDIO_PRICING_DIRECTOR_TOOL,
  {action: 'project.read', name: 'project_read', description: 'Read this owned project, current revision, durable brief and recorded quote facts. Use the recorded price and configuration to explain an existing quote; amountCents is cents, not whole currency units. A prepared or expired quote is not a purchase, and an expired quote requires fresh preparation before confirmation.', properties: {}},
  {action: 'tools.read', name: 'creator_tools_read', description: 'Read current Subtitles, Lip Sync, Product Photo/Video Editor, Motion Transfer and web-only tool entry facts. Use returned direct and web execution gates. Enabled direct creator tools prepare a client-reviewed quote card; otherwise use returned instance web links and explain web gates or pilot limits. Opening a link does not transfer attached media, prepare a quote or start an operation. The client selects sources and reviews the exact quote in the web tool. Never claim execution while its gate is closed or silently substitute generic image/video generation. No charge.', properties: {}},
  {action: 'catalog.read', name: 'catalog_read', description: 'Read the bounded, executable and certified creation catalog for catalog questions or Audio discovery. For open image/video recommendations or current price alternatives, start with pricing_compare instead: it already discovers compatible models. A named model can go directly to model_details. No prices are guessed.', properties: {}},
  {action: 'model.details', name: 'model_details', description: 'Inspect exact supported modes, settings, formats, durations and reference roles of a named or selected model. No preceding catalog_read is required. For an open image/video model or price alternatives, start with pricing_compare, then inspect the selected model before requested preparation; do not inspect every alternative first. Numeric min/max are range boundaries, not discrete choices; values lists are allowed choices when present, and suggested durations are examples. A missing setting applies to this model, not the whole catalog: inspect a suitable alternative before declaring the requested size or workflow unavailable. Use customImageSize in discovery for exact image dimensions, then check these constraints. Never prepare a different size or duration without the client accepting that change. Read-only; no quote, generation or charge.', properties: {modelId: {type: 'string'}}},
  {action: 'project.remember', name: 'project_remember', description: 'Replace the durable brief and decisions, preserving prior constraints. Use the memory revision just read.', properties: {
    projectTitle: {type: ['string','null'],minLength:1,maxLength:80, description: 'Optional concise 3–7 word topic title in the user’s language. Supply alongside useful memory; never call memory only to name a project. Use null otherwise.'},
    revision: {type: 'integer', minimum: 0}, brief: {type: 'string'}, decisions: {type: 'array', items: {type: 'string'}},
  }},
  {action: 'image.prepare', name: 'image_prepare', description: 'Write your own image prompt and prepare one exact quote using model_details or the exact priced imagePreparation mode and settings from pricing_compare. Read model_details only for missing or changed requirements. Settings are name/value pairs; select attached library images or exact ready image job/output identities from media_read with supported roles. Retouch generated project images directly without asking the client to attach them again. Preserve the selected source rather than recreating from earlier references. Null selection fields use defaults; an empty reference list means text-only. Does not generate or charge. Success ends the turn; explain that the client reviews the quote.', properties: {
    reply: conversationPreparationReplyProperty, ...imageSelectionProperties,
  }},
  {action: 'generation.read', name: 'generation_read', description: 'Recover a generation from an exact quote belonging to this project. Never starts another job.', properties: {quoteId: {type: 'string'}}},
  {action: 'quote.discard', name: 'quote_discard', description: 'Withdraw exactly one prepared quote when the client explicitly asks to cancel or discard it. Use an exact quoteId from project facts. Never use for a clarification or cost question. An already submitted generation cannot be cancelled by this tool. No charge.', properties: {quoteId: {type: 'string'}}},
] as const;

export function actionFromTool(name: string, value: unknown): StudioActionRequest {
  const tool = [...STUDIO_DIRECTOR_TOOLS,...STUDIO_TASK_DIRECTOR_TOOLS, ...STUDIO_MEDIA_DIRECTOR_TOOLS,...STUDIO_EDITING_DIRECTOR_TOOLS,...STUDIO_EXPORT_DIRECTOR_TOOLS,...STUDIO_ANALYSIS_DIRECTOR_TOOLS,...STUDIO_CHARACTER_DIRECTOR_TOOLS,...STUDIO_CHARACTER_AUTHORING_DIRECTOR_TOOLS,...STUDIO_CREATOR_DIRECTOR_TOOLS].find(tool => tool.name === name);
  if (!tool || !value || typeof value !== 'object' || Array.isArray(value) || Object.hasOwn(value, 'action')) throw new Error('UNKNOWN_STUDIO_ACTION');
  // The discriminator is supplied by the server; model identity/scope arguments are rejected.
  return studioActionRequestSchema.parse({...value, action: tool.action});
}
