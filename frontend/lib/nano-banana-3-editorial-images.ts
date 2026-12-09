import { z } from 'zod';
import records from '../config/nano-banana-3-editorial-images.json';
import {
  NANO_BANANA_3_ASPECT_RATIOS,
  NANO_BANANA_3_BACKGROUNDS,
  NANO_BANANA_3_ENGINE_ID,
  NANO_BANANA_3_MAX_REFERENCES,
  NANO_BANANA_3_MODEL_ID,
  NANO_BANANA_3_RESOLUTIONS,
  NANO_BANANA_3_THINKING_LEVELS,
} from '../src/lib/image/nano-banana-3';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const file = z.object({
  url: z.string().regex(/^\/assets\/model-examples\/nano-banana-3\/[a-f0-9]{64}\.(?:jpg|png|webp)$/),
  sha256: hash,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
}).strict();

const image = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  role: z.enum(['hero', 'example']),
  prompt: z.string().min(1).max(12_000),
  settings: z.object({
    mode: z.enum(['t2i', 'i2i']),
    resolution: z.enum(NANO_BANANA_3_RESOLUTIONS),
    aspectRatio: z.enum(NANO_BANANA_3_ASPECT_RATIOS),
    thinkingLevel: z.enum(NANO_BANANA_3_THINKING_LEVELS),
    background: z.enum(NANO_BANANA_3_BACKGROUNDS),
    numImages: z.literal(1),
  }).strict(),
  references: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), originalSha256: hash }).strict())
    .max(NANO_BANANA_3_MAX_REFERENCES).default([]),
  alphaVerified: z.literal(true).optional(),
  original: file,
  display: file.extend({ sourceSha256: hash }).strict(),
  provenance: z.object({
    providerModelId: z.literal(NANO_BANANA_3_MODEL_ID),
    generatedOn: z.string().date(),
    promptSha256: hash,
    responseId: z.string().min(1).optional(),
    imageOutputTokens: z.number().int().positive(),
  }).strict(),
}).strict();

export type NanoBanana3EditorialImage = z.infer<typeof image>;

const images = z.array(image).parse(records);
if (new Set(images.map(record => record.id)).size !== images.length ||
    images.filter(record => record.role === 'hero').length !== 1) {
  throw new Error('Nano Banana 3 examples need unique IDs and one hero.');
}

for (const record of images) {
  const transparent = record.settings.background === 'transparent';
  const extension = transparent ? 'png' : 'jpg';
  if (!record.original.url.endsWith(`/${record.original.sha256}.${extension}`) ||
      !record.display.url.endsWith(`/${record.display.sha256}.webp`) ||
      record.display.sourceSha256 !== record.original.sha256 ||
      Boolean(record.alphaVerified) !== transparent) {
    throw new Error(`Invalid Nano Banana 3 original or display image: ${record.id}.`);
  }
  if ((record.settings.mode === 'i2i') !== Boolean(record.references.length) ||
    new Set(record.references.map(source => source.id)).size !== record.references.length ||
    record.references.some(reference => !images.some(source => source.id === reference.id &&
      source.settings.mode === 't2i' && source.original.sha256 === reference.originalSha256))) {
    throw new Error(`Invalid Nano Banana 3 editorial references: ${record.id}.`);
  }
}

export function listNanoBanana3EditorialImages(engineId: string): readonly NanoBanana3EditorialImage[] {
  return engineId === NANO_BANANA_3_ENGINE_ID ? images : [];
}
