import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { listMediaOutputSchema } from '@/server/mcp/output-schemas/references';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';

export const listMediaInputSchema = z.object({
  kind: z.enum(['image', 'video', 'audio']).optional(),
  cursor: z.string().min(1).max(1_024).optional(),
  includePreviews: z.boolean().optional().describe('Set false for text-only library lookups. Omit for the usual preview links.'),
  limit: z.number().int().min(1).max(50).default(20),
}).strict();

export function registerListMediaTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.listMedia) {
    throw new Error('list_media service is required when its gate is enabled.');
  }
  server.registerTool(
    'list_media',
    {
      title: 'List private MaxVideoAI reference media',
      description:
        [
          'Use this when looking for a private image, video, or audio asset or its reusable ID. Filter by the requested media kind.',
          'For “do I have a video?” request limit 1 and includePreviews false. For titles or dates alone, also omit previews. Follow nextCursor if a page has no matches and hasMore is true.',
          'If access was declined, say you could not check. Only report no matching media after checking all result pages successfully.',
          'When the user wants to browse or see media, return the usual controlled previews. Do not use this to upload files, expose storage or provider URLs, or start generation.',
        ].join(' '),
      inputSchema: listMediaInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(listMediaOutputSchema) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (input) => runAgentTool(() => services.listMedia!(input, principal)),
  );
}
