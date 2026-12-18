import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import {MAX_GENERATION_REFERENCES} from '@/lib/generation-reference-limits';
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod/v4";
import { AgentApiError } from "@/server/agent-api/errors";
import { CANONICAL_GENERATION_MODES } from "@/server/agent-api/generation-types";
import type { AgentPrincipal } from "@/server/agent-api/principal";
import type { FrameCapabilities, MaxVideoAiMcpServices } from "@/server/mcp/server";
import { omitNullishToolInput } from "@/server/mcp/optional-tool-input";
import { normalizeMcpFrameReferences } from "@/server/mcp/reference-tool-input";
import { runAgentTool } from "@/server/mcp/tool-result";
import { compareGenerationPricesOutputSchema } from "@/server/mcp/output-schemas/price-comparison";
import { canonicalSettingsSchema } from "./prepare-generation";

export const compareGenerationPricesInputSchema = z
  .object({
    surface: z.enum(["video", "image"]),
    mode: z.enum(CANONICAL_GENERATION_MODES),
    prompt: z.string().trim().min(1).max(3000),
    settings: canonicalSettingsSchema
      .omit({ multiPrompt: true })
      .extend({
        audio: z
          .boolean()
          .nullable()
          .default(null)
          .describe(
            "Sound requirement: true requires generated sound, false requires silent output. Fixed-audio models are checked without inventing a toggle.",
          ),
      })
      .nullable()
      .default(null)
      .describe(
        "For an initial estimate put requested durationSec, aspectRatio and audio here. Keep baselineSettings null. Explicit constraints only. Omit durationSec for source_video timing and omit aspectRatio when the mode inherits framing. Leave unspecified resolution/framing null for disclosed supported presets. Never relax a requested value to get more models.",
      ),
    references: z
      .array(
        z
          .object({
            kind: z.literal("asset"),
            assetId: z.string().trim().min(1).max(128),
            role: z.enum([
              "source",
              "reference",
              "first_frame",
              "last_frame",
              "mask",
            ]),
            slot: z.number().int().min(0).max(MAX_GENERATION_REFERENCES-1).nullable().default(null),
          })
          .strict(),
      )
      .max(MAX_GENERATION_REFERENCES)
      .nullable()
      .default(null)
      .describe("Use owned assets. Omit slot for fixed frames. Ordered guides start at zero and exclude the source in v2v."),
    baselineModelId: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .nullable()
      .default(null)
      .describe(
        "Reprice this exact model to calculate current savings. Never pass a remembered price.",
      ),
    baselineSettings: canonicalSettingsSchema
      .omit({ multiPrompt: true })
      .nullable()
      .default(null)
      .describe(
        "Leave null for an initial estimate. Only with baselineModelId, put the original quote settings here and the new constraints in settings. Never pass an old price.",
      ),
    modelOrder: z.enum(["recommended", "lowest_price"]).nullable().optional()
      .describe("Video model order. Use lowest_price only for an explicit cheapest-model request. Otherwise preserve creative fit."),
    maxPriceCents: z.number().int().nonnegative().safe().nullable().optional()
      .describe("Explicit USD maximum in customer cents. Omit for another currency or no ceiling."),
    candidateModelIds: z
      .array(z.string().trim().min(1).max(128))
      .min(1)
      .max(MAX_GENERATION_REFERENCES)
      .nullable()
      .default(null)
      .describe(
        "Use exact IDs returned by list_models, recommend_models or get_model_details. For one model pass only its ID. Preserve an ordered shortlist. Null compares the live eligible catalog.",
      ),
  })
  .strict();

export function registerCompareGenerationPricesTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
  frameCapabilities?: FrameCapabilities,
): void {
  server.registerTool(
    "compare_generation_prices",
    {
      title: "Compare compatible MaxVideoAI generation prices",
      description:
        (profile === 'openai-directory'
          ? "Before upload use calculate_project_budget with supported referenceRoles. Omit slot on first_frame and last_frame. For a paid render check get_account_status before prepare_generation. "
          : "") + "Use this when an open image/video choice or requested alternative needs current prices for one output. For a named video model with no requested resolution, compare only its ID to find its entry price. One read returns up to three compatible models at current customer prices; fewer if fewer meet every constraint. For video keep creative order. Without a stated resolution, show each model’s lowest verified price first (including 480p) and its resolutionOptions briefly. Keep any requested resolution. For cheaper on the current model, keep that model and all fixed settings, reprice the original baseline. For an explicit cheapest-model request, rank only at the returned comparisonAssumptions and name that shared resolution. Use actual imported owned assets, exact mode, reference roles/combinations and explicit duration/resolution/audio requirements. Disclose the actual presets (including sound and resolution). If headline presets differ, name the differences; pin common settings for a like-for-like comparison. Identify the lowest price among the returned matches; do not silently change requirements. Include a baseline model for freshly calculated savings; disclose configurationDiffers and never compare currencies. Keep labels/explanations brief, with no routine lip-sync caveats; price alone does not prove quality. Do not use to substitute an explicitly chosen model. No quotes, wallet reads, reservations, spending or media generation. After choice inspect get_model_details and prepare_generation for a fresh exact quote, then wait for approval. When asked for one pick, lead with its fit. Offer alternatives on request or for a material tradeoff. For multi-shot production/attempt allowances use calculate_project_budget.",
      inputSchema: compareGenerationPricesInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(compareGenerationPricesOutputSchema) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (input) =>
      runAgentTool(() => {
        if (!services.compareGenerationPrices)
          throw new AgentApiError(
            "INTERNAL_ERROR",
            "Current model price comparison is unavailable.",
          );
        const baselineSettings = omitNullishToolInput(input.baselineSettings ?? {});
        const settings = omitNullishToolInput(input.settings ?? {});
        // The directory can put a single clip's complete timing, framing and sound
        // in the original fields. There is no second configuration in this shape.
        // Leave distinct targets, resolution changes and cost comparisons alone.
        const baselineFields = Object.keys(baselineSettings);
        const singleClipFields = ['durationSec', 'aspectRatio', 'audio'];
        const singleClip = profile === 'openai-directory'
          && input.surface === 'video' && input.mode === 't2v'
          && !input.references?.length && input.modelOrder !== 'lowest_price'
          && input.candidateModelIds?.length === 1
          && (!input.baselineModelId || input.baselineModelId === input.candidateModelIds[0])
          && Object.keys(settings).length === 0
          && baselineFields.length === singleClipFields.length
          && singleClipFields.every(field => baselineFields.includes(field));
        // An explicitly named original model can still be repriced at its defaults.
        const hasBaselineSettings = !singleClip && input.baselineSettings !== null
          && (input.baselineModelId !== null || Object.keys(baselineSettings).length > 0);
        return services.compareGenerationPrices(
          {
            ...(input.surface === "video" || input.modelOrder ? { modelOrder: input.modelOrder ?? "recommended" } : {}),
            ...(input.maxPriceCents != null ? { maxPriceCents: input.maxPriceCents } : {}),
            surface: input.surface,
            mode: input.mode,
            prompt: input.prompt,
            settings: singleClip ? baselineSettings : settings,
            references: normalizeMcpFrameReferences(
              (input.references ?? []).map(({ slot, ...reference }) => slot === null ? reference : { ...reference, slot }),
              profile === 'openai-directory',
            ),
            ...(input.baselineModelId
              ? { baselineModelId: input.baselineModelId }
              : {}),
            ...(input.candidateModelIds
              ? { candidateModelIds: input.candidateModelIds }
              : {}),
            ...(hasBaselineSettings ? { baselineSettings } : {}),
          },
          principal,
        );
      }, {
        profile,
        tool: 'compare_generation_prices',
        frameRecovery: frameCapabilities && { ...frameCapabilities, settings: input.settings },
      }),
  );
}
