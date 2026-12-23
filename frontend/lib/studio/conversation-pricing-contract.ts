import { VIDEO_OPERATIONS } from '@/lib/video-operation';
import { klingOwnedElementsSchema, klingOwnedElementsProperty } from '@/lib/kling-owned-elements';
import type {SeedanceEditSourceFacts} from '@/lib/seedance-edit-source';
import {z} from 'zod';
import {conversationSettingsSchema,STUDIO_CONVERSATION_MAX_ATTACHMENTS} from './conversation-creation-contract';
import {conversationMediaReferenceSchema,conversationMediaReferencesProperties} from './conversation-media-contract';
import {CANONICAL_GENERATION_MODES} from '@/server/agent-api/generation-types';
import type {CustomerDisplayPrice} from '@/lib/customer-price-presentation';
import type {GenerationPriceComparison,GenerationPriceOption} from '@/server/agent-api/generation-price-comparison';

export type StudioFilmPricePlan={
  clip:GenerationPriceOption;fullClipCount:number;tail:GenerationPriceOption|null;tailUsedSec:number;
  totalDurationSec:number;generatedDurationSec:number;price:CustomerDisplayPrice;
  resolutionOptions?:{resolution:string;price:CustomerDisplayPrice;generatedDurationSec:number}[];
};
export type StudioPriceComparison=GenerationPriceComparison & {filmDurationSec?:number;filmPlans?:StudioFilmPricePlan[]};

export const studioPricingReadSchema=z.object({
  elements: klingOwnedElementsSchema.nullable().optional(),
  operation:z.enum(VIDEO_OPERATIONS).nullable().optional(),
  action:z.literal('pricing.read'),surface:z.enum(['image','video']),modelId:z.string().trim().min(1).max(128),
  mode:z.enum(CANONICAL_GENERATION_MODES),settings:conversationSettingsSchema,
  references:z.array(conversationMediaReferenceSchema).max(STUDIO_CONVERSATION_MAX_ATTACHMENTS),
  outputCount:z.literal(1),
}).strict();
export type StudioPricingEstimate=Readonly<{
  operation?: import('@/lib/video-operation').VideoOperation;
  modelId:string;surface:'image'|'video';mode:string;settings:Readonly<Record<string,string|number|boolean|null>>;
  outputCount:1;outputDurationSec?:number;sourceVideoOutput?:SeedanceEditSourceFacts;referenceCount:number;price:Readonly<CustomerDisplayPrice>;estimatedAt:string;quoteRequired:true;
}>;
export const studioPricingCompareSchema=studioPricingReadSchema.omit({action:true,modelId:true,elements:true}).extend({
  action:z.literal('pricing.compare'),prompt:z.string().trim().min(1).max(3000),
  filmDurationSec:z.number().positive().max(1200).nullable().optional(),
  baselineModelId:z.string().trim().min(1).max(128).nullable(),
  baselineSettings:conversationSettingsSchema.nullable().default(null),
  modelOrder:z.enum(['recommended','lowest_price']).nullable().optional(),
  maxPriceCents:z.number().int().nonnegative().safe().nullable().optional(),
  candidateModelIds:z.array(z.string().trim().min(1).max(128)).min(1).max(32).nullable(),
}).strict();
export const STUDIO_PRICING_COMPARE_TOOL={action:'pricing.compare',name:'pricing_compare',description:'FIRST discovery action for an open image/video model or requested price alternatives. For a named video model with no stated resolution, compare only that ID for its verified entry price. Compare up to three current compatible prices in ONE read; the server discovers models and validates capabilities, so no catalog_read or model_details is needed first. Preserve all explicit settings, attached owned references, roles and combinations; never relax requirements to get three. Defaults for unspecified settings are disclosed. Include audio true if sound is required, even for fixed-audio candidates. For a new multi-clip film, set filmDurationSec to its complete duration: the server prices several entire cuts, preserving explicit resolution/framing/audio. With resolution open show each model’s lowest verified total, including the tail. It returns the total for all clips without another model call. Use t2v/i2v/ref2v for this planning. Set baselineModelId only to reprice an existing model for savings; candidateModelIds preserves an explicitly selected model or requested alternatives, otherwise null. No quotes, wallet reads, spending or generation. Without a stated video resolution lead with each model’s cheapest verified preset, including 480p when available. Explain 480p as a motion and framing test. Keep other tier prices for explicit comparisons. Preserve the creative order unless the client asks for the cheapest option. No routine lip-sync caveats. Use amountCents as cents. For cheaper on the same model use only its ID and original baselineSettings. Present each model, actual settings and price briefly; fewer valid options is honest. Planning/prices end with a reply. Inspect a chosen model only before requested preparation; never substitute an explicitly chosen model. Available in the final Response, where the server returns the estimate without another assistant call.',properties:{
  surface:{type:'string',enum:['image','video']},mode:{type:'string',enum:[...CANONICAL_GENERATION_MODES]},prompt:{type:'string',minLength:1,maxLength:3000},
  filmDurationSec:{type:['number','null'],minimum:0.001,maximum:1200,description:'Total finished film duration for a multi-clip request. The server prices several complete supported cut plans and returns a terminal reply in this call. Keep this separate from component durationSec. Null for a single asset or price comparison. Preserve any explicitly selected model using candidateModelIds.'},
  settings:{type:'array',maxItems:32,description:'Preserve explicit resolution, framing and audio requirements. Include a concrete durationSec for single clips when duration is selectable. For source-inherited timing, omit durationSec and attach the source video. For filmDurationSec planning, include durationSec only when the client fixed each component length. Leave resolution out to compare supported presets when the client is open to them.',items:{type:'object',additionalProperties:false,required:['name','value'],properties:{name:{type:'string'},value:{type:['string','number','boolean','null']}}}},
  references:{...conversationMediaReferencesProperties(),type:'array',maxItems:STUDIO_CONVERSATION_MAX_ATTACHMENTS},
  modelOrder:{type:['string','null'],enum:['recommended','lowest_price',null],description:'Keep the recommended image or video order unless the client asks for the cheapest model.'},
  maxPriceCents:{type:['integer','null'],minimum:0,description:'Explicit USD ceiling in cents for one clip or the complete film. Null otherwise.'},
  baselineModelId:{type:['string','null']},baselineSettings:{type:['array','null'],maxItems:32,description:'For resolution/duration changes, preserve the original quote settings here to reprice the original configuration and calculate savings. Null uses the current scenario.',items:{type:'object',additionalProperties:false,required:['name','value'],properties:{name:{type:'string'},value:{type:['string','number','boolean','null']}}}},candidateModelIds:{type:['array','null'],minItems:1,maxItems:32,items:{type:'string'}},outputCount:{type:'integer',enum:[1]},
}} as const;
export const STUDIO_PRICING_DIRECTOR_TOOL={action:'pricing.read',name:'pricing_read',description:'Read the current MaxVideoAI customer estimate for ONE exact supported image/video scenario. Use settings from model_details and attached saved media or exact ready project outputs from media_read, with exact kind and supported roles. No quote is created/replaced, no spending or media promotion. Compare current like-for-like estimates before a budget recommendation; a fresh prepare quote and client confirmation are still required. Project output pricing is read-only and never saves a library copy. Audio generation is not supported here.',properties:{
  surface:{type:'string',enum:['image','video']},modelId:{type:'string'},elements:klingOwnedElementsProperty,operation:{type:['string','null'],enum:[...VIDEO_OPERATIONS,null]},mode:{type:'string',enum:[...CANONICAL_GENERATION_MODES]},
  settings:{type:'array',description:'Supply an exact scenario with resolution from mode.resolutions in model_details. Include aspectRatio only when mode.aspectRatios is nonempty. For video use durationSec from mode.duration when durationPolicy is requested. For source-inherited timing, supply the source and omit durationSec. Include audio only when mode.audio is optional. Other settings come from mode.settings. Explicit imageWidth/imageHeight also require resolution custom. Supply all applicable settings for this estimate.',maxItems:32,items:{type:'object',additionalProperties:false,required:['name','value'],properties:{name:{type:'string'},value:{type:['string','number','boolean','null']}}}},
  references:{...conversationMediaReferencesProperties(),type:'array',maxItems:STUDIO_CONVERSATION_MAX_ATTACHMENTS},outputCount:{type:'integer',enum:[1]},
}} as const;
