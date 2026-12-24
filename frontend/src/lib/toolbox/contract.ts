import { z } from 'zod';
import { getToolDefinition, type ToolId, type ToolMediaKind } from './catalogue';
import { finishingSettingsSchemas } from './finishing';
import { backgroundImageSettingsSchema, backgroundSettingsSchema, upscaleSettingsSchema } from './quick-formats';

const id = z.string().trim().min(1).max(256);
const kind = z.enum(['image', 'video', 'audio']);
/** Use the exact ID returned by the library. Never guess an output index from a card ID. */
export const toolAssetRefSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('asset'), assetId: id, kind }).strict(),
  z.object({ type: z.literal('job-output'), jobId: id, outputId: id, kind }).strict(),
]);
export type ToolAssetRef = z.infer<typeof toolAssetRefSchema>;

const settings = {
  ...finishingSettingsSchemas,
  upscale: upscaleSettingsSchema,
  'background-removal': backgroundSettingsSchema,
  angle: z.object({ rotation: z.number().finite().min(-180).max(180), tilt: z.number().finite().min(-90).max(90), zoom: z.number().finite().positive(), safeMode: z.boolean(), generateBestAngles: z.boolean() }).strict(),
};

export type QuickToolSettings = z.infer<typeof settings.upscale> | z.infer<typeof settings['background-removal']>
  | z.infer<typeof backgroundImageSettingsSchema>;
export type ToolBlock = {
  toolId: ToolId;
  version: 1;
  inputs: ToolAssetRef[];
  settings: Record<string, unknown>;
};
export type ToolResult = {
  toolId: ToolId;
  version: 1;
  jobId: string;
  sourceAssets: ToolAssetRef[];
  outputs: Array<{ asset: ToolAssetRef; originalUrl: string; thumbnailUrl?: string | null; kind: ToolMediaKind }>;
};
export type ToolRunState =
  | { status: 'idle' | 'preparing' }
  | { status: 'quoted'; totalCents: number; currency: string; inputKey: string }
  | { status: 'running'; jobId?: string }
  | { status: 'completed'; result: ToolResult }
  | { status: 'failed'; message: string; jobId?: string };

/** Structural eligibility only. Server resolution must still verify ownership, URLs and metadata. */
export function validateToolBlock(value: unknown): ToolBlock {
  const block = z.object({ toolId: z.string(), version: z.literal(1), inputs: z.array(toolAssetRefSchema), settings: z.record(z.unknown()) }).strict().parse(value);
  const tool = getToolDefinition(block.toolId);
  if (!tool) throw new Error('Tool is unavailable.');
  if (block.inputs.length < tool.minInputs || block.inputs.length > tool.maxInputs) throw new Error('Unsupported input count.');
  if (block.inputs.some((input) => !tool.inputKinds.includes(input.kind))) throw new Error('Unsupported media kind.');
  const schema = tool.id === 'background-removal' && block.inputs[0].kind === 'image'
    ? backgroundImageSettingsSchema : settings[tool.id as keyof typeof settings];
  // Workshop settings remain under their existing owners; no new execution is enabled here.
  if (!schema) throw new Error('Use the existing workshop adapter.');
  const parsed = schema.parse(block.settings);
  if (tool.id === 'upscale') {
    const format = (parsed as z.infer<typeof settings.upscale>).outputFormat;
    const imageOutput = ['jpg', 'png', 'webp'].includes(format);
    if (imageOutput !== (block.inputs[0].kind === 'image')) throw new Error('Output format does not match input kind.');
  }
  return { toolId: tool.id, version: 1, inputs: block.inputs, settings: parsed };
}
