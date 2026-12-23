import {MAX_GENERATION_REFERENCES} from '@/lib/generation-reference-limits';
import {z} from 'zod';
import {toolAssetRefSchema} from '@/lib/toolbox/contract';
import {NANO21_ENGINE_ID} from '@/lib/nano-banana-2-1';
import {NANO_BANANA_3_ENGINE_ID, NANO_BANANA_3_MAX_REFERENCES} from '@/lib/image/nano-banana-3';
import {isGptImage26EngineId} from '@/lib/image/gptImage26';
import {STUDIO_DEFAULT_IMAGE_MODEL_ID} from '@/lib/studio/image-defaults';
import {isKlingImageV4EngineId, KLING_IMAGE_V4_MAX_REFERENCES} from '@/lib/image/kling-image-v4';
import {isSeedreamSingleImageEngineId} from '@/lib/image/seedream';

export const STUDIO_CONVERSATION_MAX_REFERENCES=8;
/** The attachment pool precedes model selection; generation keeps its own mode limit. */
export const STUDIO_CONVERSATION_MAX_ATTACHMENTS=MAX_GENERATION_REFERENCES;
export function studioImageReferenceLimit(modelId?: string | null): number {
  if (isKlingImageV4EngineId(modelId)) return KLING_IMAGE_V4_MAX_REFERENCES;
  if (modelId === NANO_BANANA_3_ENGINE_ID) return NANO_BANANA_3_MAX_REFERENCES;
  return modelId === NANO21_ENGINE_ID ? 14 : isGptImage26EngineId(modelId) ? 16
    : modelId && isSeedreamSingleImageEngineId(modelId) ? 10 : STUDIO_CONVERSATION_MAX_REFERENCES;
}
export function validateStudioImageReferences(value: {modelId?: string | null; references?: readonly unknown[] | null}, context: z.RefinementCtx) {
  const maximum = studioImageReferenceLimit(value.modelId ?? STUDIO_DEFAULT_IMAGE_MODEL_ID);
  if ((value.references?.length ?? 0) > maximum) context.addIssue({code: z.ZodIssueCode.too_big,
    type: 'array', maximum, inclusive: true, path: ['references'], message: `Choose at most ${maximum} references for this image model.`});
}

export const conversationAspectRatioPattern = /^(?:[1-9]\d{0,2}:[1-9]\d{0,2}|auto)$/;
export const conversationAspectRatioSchema = z.string().regex(conversationAspectRatioPattern);
const settingValue = z.union([z.string().max(4096), z.number().finite(), z.boolean(), z.null()]);
export const conversationSettingsSchema = z.array(z.object({name: z.string().regex(/^[A-Za-z][A-Za-z0-9._-]{0,63}$/), value: settingValue}).strict()).max(32)
  .refine(values => new Set(values.map(value => value.name)).size === values.length, 'Choose each setting once.');
export function conversationSelectionSettings(values: z.infer<typeof conversationSettingsSchema> | null | undefined) {
  return Object.fromEntries(conversationSettingsSchema.parse(values ?? []).map(({name,value}) => [name,value]));
}
export const conversationReferenceSchema = z.object({
  ref: toolAssetRefSchema.refine(ref => ref.kind === 'image', 'Only image generation references are qualified.'),
  role: z.enum(['reference','source','first_frame','middle_frame','last_frame','mask']),
  slot: z.number().int().min(0).max(49).nullable().optional(),
}).strict();
const selection = {
  modelId: z.string().trim().min(1).max(128).nullable().optional(),
  settings: conversationSettingsSchema.nullable().optional(),
  outputCount: z.literal(1).nullable().optional(),
};
export const conversationSelectionFields = selection;
export const imageSelectionFields = {
  prompt: z.string().min(1).max(12000), aspectRatio: conversationAspectRatioSchema,
  ...selection, mode: z.enum(['t2i','i2i']).nullable().optional(),
  references: z.array(conversationReferenceSchema).max(STUDIO_CONVERSATION_MAX_ATTACHMENTS).nullable().optional(),
};
const imageSelectionObject = z.object(imageSelectionFields);
export const imageSelectionSchema = imageSelectionObject.strict().superRefine(validateStudioImageReferences);
export const imageSelectionStripSchema = imageSelectionObject.strip().superRefine(validateStudioImageReferences);

const assetProperties = {type: 'string', enum: ['image']};
export const conversationImageRefProperties = {
  type: 'object', additionalProperties: false, required: ['type','assetId','kind'],
  properties: {type: {type: 'string', enum: ['asset']},assetId: {type: 'string'},kind: assetProperties},
};
export const conversationJobImageRefProperties = {
  type: 'object', additionalProperties: false, required: ['type','jobId','outputId','kind'],
  properties: {type: {type: 'string', enum: ['job-output']},jobId: {type: 'string'},outputId: {type: 'string'},kind: assetProperties},
};
export const conversationSelectionProperties = {
  modelId: {type: ['string','null'],description: 'Use the exact top-level modelId returned by catalog_read or model_details. For audio, keep this modelId and choose the variant through settings; provider IDs inside modes/variants are not Studio model IDs.'},
  settings: {type: ['array','null'],description: 'Use supported setting names and values from model_details for this mode, respecting min/max/step and imageSize constraints. Prefer a supported preset for a matching predefined image size. Explicit imageWidth/imageHeight require supported resolution:custom; never combine them with a preset. Do not silently change a requested size to pass validation.', items: {type: 'object', additionalProperties: false, required: ['name','value'],
    properties: {name: {type: 'string'}, value: {type: ['string','number','boolean','null']}}}},
  outputCount: {type: ['integer','null'], enum: [1,null],description: 'This prepares exactly one output. Multiple variants require separate requests; never describe one preparation as a two-image or batch quote.'},
};
export const conversationPreparationReplyProperty={type:'string',description:'Explain the direction and quote review before creation. Leave prices and spending-limit claims to the exact quote the server computes after this call. Prior estimates cannot certify the quote or a limit. A studio_preparation_input rejection created no quote: correct the selection within remaining Responses or explain the missing requirement.'};
export const conversationCreationPromptProperty={type:'string',description:'Write the visual direction. Preserve client-supplied visible lettering verbatim, including accents and punctuation, unless a rewrite is requested.'};
export function conversationReferencesProperties(jobOutputs: boolean) {
  return {type: ['array','null'], items: {type: 'object', additionalProperties: false, required: ['ref','role','slot'], properties: {
    ref: jobOutputs ? {anyOf: [conversationImageRefProperties,conversationJobImageRefProperties]} : conversationImageRefProperties,
    role: {type: 'string',enum: ['reference','source','first_frame','middle_frame','last_frame','mask']},
    slot: {type: 'null',description: 'Use null for these Studio modes. Image labels and positions are not ordered reference slots.'},
  }}};
}
export const imageSelectionProperties = {
  prompt: conversationCreationPromptProperty, aspectRatio: {type: 'string'}, ...conversationSelectionProperties,
  mode: {type: ['string','null'], enum: ['t2i','i2i',null]}, references: conversationReferencesProperties(true),
};
