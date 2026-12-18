import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { calculateProjectBudgetOutputSchema } from '@/server/mcp/output-schemas/account-budget';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import { PROJECT_REFERENCE_ROLES } from '@/server/agent-api/project-budget-references';
import { AgentApiError } from '@/server/agent-api/errors';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { CANONICAL_VIDEO_GENERATION_MODES } from '@/server/agent-api/generation-types';
import { MAX_CANONICAL_REFERENCES } from '@/server/agent-api/generation-normalization';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { omitNullishToolInput } from '@/server/mcp/optional-tool-input';
import { runAgentTool } from '@/server/mcp/tool-result';

const referenceRole = z.enum(PROJECT_REFERENCE_ROLES).describe(
  'For a still-image-only ref2v estimate, repeat the selected mode’s imageOnlyBudgetRole once per photo when offered. Never mix reference_image with other roles or use it for generation.',
);

const settingsSchema = z.object({
  durationSec: z.number().int().min(1).max(86_400).describe(
    'Requested duration of each output clip in seconds.',
  ),
  resolution: z.string().trim().min(1).max(64).describe(
    'Requested output resolution supported by the selected model and mode.',
  ),
  aspectRatio: z.string().trim().min(1).max(64).nullable().default(null).describe(
    'Read the selected mode from get_model_details. If mode.aspectRatios is non-empty, include one supported aspectRatio, including for i2v; if it is empty, send null or omit aspectRatio. Never infer this from the mode name or another mode.',
  ),
  fps: z.number().int().min(1).max(240).nullable().default(null).describe(
    'Requested frames per second when the selected model supports it, or null when unstated.',
  ),
  audio: z.boolean().nullable().default(null).describe(
    'Set only when get_model_details reports audio as optional. Send null or omit this field when audio is always_generated, unavailable, or unstated.',
  ),
  loop: z.boolean().nullable().default(null).describe(
    'Intent to create a looping clip when supported, or null when the user did not request it.',
  ),
  keyframeIndexes: z.string().max(128).nullable().default(null).describe(
    'Use only when model details report keyframeIndexes. Unique integer frame positions, comma-separated in the same order as referenceRoles; FLUX 3 Max uses 24 fps and accepts 0 through durationSec × 24 inclusive. One position per declared image reference.',
  ),
}).strict().describe('Only the concrete video settings that affect capability validation and current pricing.');

const lineSchema = z.object({
  purpose: z.string().trim().min(1).max(240).describe(
    'Short human-readable purpose of this line, such as opening hero shot or product cutaways.',
  ),
  engineId: z.string().trim().min(1).max(128).describe(
    'Exact public MaxVideoAI video model ID returned by list_models or get_model_details.',
  ),
  mode: z.enum(CANONICAL_VIDEO_GENERATION_MODES).describe(
    'Video creation mode: text, image, multimodal reference, first/last frame, source-video edit, ordered reference videos, or clip extension.',
  ),
  settings: settingsSchema,
  referenceRoles: z.array(referenceRole).max(MAX_CANONICAL_REFERENCES).nullable().default(null).describe(
    'Declared roles for the reference inputs needed by this model and mode, or null when none were stated; no media is uploaded or generated.',
  ),
  clipCount: z.number().int().min(1).max(100).describe(
    'Number of intended output clips for this production line.',
  ),
  attemptsPerClip: z.number().int().min(1).max(10).describe(
    'Explicit creative attempts per clip. One is the base production pass; additional attempts are a user-chosen creative iteration allowance.',
  ),
}).strict().describe('One concrete video production line to validate and price.');

export const calculateProjectBudgetInputSchema = z.object({
  proposals: z.array(z.object({
    name: z.string().trim().min(1).max(160).describe(
      'Your name for this concrete production proposal; names and order are preserved exactly.',
    ),
    lines: z.array(lineSchema).min(1).max(14).describe(
      'Concrete video production lines in the order they should be discussed.',
    ),
  }).strict()).min(1).max(4).describe(
    'One to four user-named video production proposals, including single-model or mixed-model approaches.',
  ),
}).strict();

function normalizeProjectBudgetInput(
  input: z.output<typeof calculateProjectBudgetInputSchema>,
) {
  return {
    proposals: input.proposals.map((proposal) => ({
      ...proposal,
      lines: proposal.lines.map((line) => omitNullishToolInput({
        ...line,
        settings: omitNullishToolInput(line.settings),
      })),
    })),
  };
}

export function registerCalculateProjectBudgetTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  const calculateProjectBudget = services.calculateProjectBudget;
  server.registerTool(
    'calculate_project_budget',
    {
      title: 'Calculate a MaxVideoAI project budget',
      description: [
        'Use this when the user needs current pricing estimates of concrete video production proposals, including single- or mixed-model shots, clip counts and explicit creative attempts.',
        ...(profile === 'openai-directory' ? [
          'For one supported image-to-video shot, declare referenceRoles (for example first_frame) before any upload. Use clipCount=1 and attemptsPerClip=1 for one attempt. Media-dependent pricing can still require the real file. Never invent file IDs.',
        ] : []),
        'The host owns the creative plan and names each proposal; give mixed-model shots a factual rationale.',
        'Validate each selected mode with get_model_details. For ref2v using only photos, use its imageOnlyBudgetRole once per photo when offered. Generated audio is not an input file. Never assume a video duration.',
        'Compare proposals using the same output and attempts assumptions before calling an alternative cheaper or lower-cost.',
        'Separate base production from creative-attempt allowance: creative attempts are billable scenarios; technical failures follow the returned job and refund state.',
        'Estimates do not reserve a price or authorize generation.',
        'Prices use the connected environment and may differ between staging and production.',
        'If audio is always_generated or unavailable, omit settings.audio; only send it when optional.',
        'If aspectRatios is empty, omit aspectRatio; otherwise use a supported value.',
        'Do not use it to invent the creative plan, reserve a price, create a generation quote, inspect the wallet, or spend funds.',
      ].join(' '),
      inputSchema: calculateProjectBudgetInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(calculateProjectBudgetOutputSchema) } : {}),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async (input) => runAgentTool(() => {
      if (!calculateProjectBudget) {
        throw new AgentApiError('INTERNAL_ERROR', 'Current project pricing is unavailable.');
      }
      return calculateProjectBudget(normalizeProjectBudgetInput(input), principal);
    }),
  );
}
