import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { listAudioCapabilitiesOutputSchema } from '@/server/mcp/output-schemas/audio-montage';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import { projectAudioVariantSettings } from '@/server/agent-api/audio-capabilities';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';

export const listAudioCapabilitiesInputSchema = z.object({}).strict();

export function registerListAudioCapabilitiesTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.listAudioCapabilities) {
    throw new Error('list_audio_capabilities service is required when Audio publication is enabled.');
  }
  server.registerTool(
    'list_audio_capabilities',
    {
      title: 'List MaxVideoAI Audio capabilities',
      description:
        'Lists the current public Audio modes, exact settings, owned reference roles, provider availability, pricing policy revision, and confirmation contract. It does not quote, spend, or generate.',
      inputSchema: listAudioCapabilitiesInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(listAudioCapabilitiesOutputSchema) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => runAgentTool(async () => {
      const catalog = await services.listAudioCapabilities!(principal);
      // Enrich discovery only. Never change the revision used to confirm saved quotes.
      const modes = catalog.modes.map(mode => ({
        ...mode,
        variants: mode.variants.map(variant => {
          const controls = projectAudioVariantSettings(mode.mode, variant);
          const withoutSource = mode.duration.source === 'requested_or_source_video';
          const settingsGuide = {
            required: controls.filter(field => field.required && !(withoutSource && field.key === 'durationSec')).map(field => field.key),
            optional: controls.filter(field => !field.required).map(field => field.key),
            ...(withoutSource ? { requiredWithoutSource: ['durationSec'] } : {}),
          };
          return { ...variant, settingsGuide };
        }),
      }));
      return { ...catalog, modes };
    }),
  );
}
