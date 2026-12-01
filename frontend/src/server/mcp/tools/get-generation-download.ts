import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';
import { getGenerationStatusInputSchema } from '@/server/mcp/tools/get-generation-status';
import { extractedFrameDownload } from '@/server/mcp/generation-playback';
import { resolveGenerationDownload } from '@/server/mcp/tools/present-generation';

const generationDownloadOutputSchema = z.object({
  jobId: z.string(),
  download: z.object({
    url: z.url(),
    filename: z.string(),
    expiresAt: z.iso.datetime(),
  }).nullable(),
}).strict();

export function registerGetGenerationDownloadTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.getGenerationStatus) {
    throw new Error('get_generation_status service is required when generation downloads are enabled.');
  }
  server.registerTool(
    'get_generation_download',
    {
      title: 'Refresh a MaxVideoAI generation download',
      description:
        'Use this from the MaxVideoAI result app to create a fresh short-lived attachment URL for one completed owned generation.',
      inputSchema: getGenerationStatusInputSchema.extend({ outputRole: z.enum(['primary', 'last_frame']).optional() }).strict(),
      outputSchema: withToolErrorOutput(generationDownloadOutputSchema, profile),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
        idempotentHint: true,
      },
      _meta: {
        ui: { visibility: ['app'] },
        'openai/visibility': 'private',
      },
    },
    async (input) => runAgentTool(async () => {
      const recovery = await services.getGenerationStatus!({ jobId: input.jobId }, principal);
      return {
        jobId: recovery.jobId,
        download: await resolveGenerationDownload(recovery, principal, services, input.outputRole)
          ?? (profile === 'openai-directory' && input.outputRole === 'last_frame'
            ? extractedFrameDownload(recovery, principal) : null),
      };
    }),
  );
}
