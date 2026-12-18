import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import { getAccountStatusOutputSchema } from '@/server/mcp/output-schemas/account-budget';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';

export const getAccountStatusInputSchema = z.object({}).strict();

export function registerGetAccountStatusTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  server.registerTool(
    'get_account_status',
    {
      title: 'Get MaxVideoAI account status',
      description: [
        ...(profile === 'openai-directory' ? [
          'Before requesting uploads or permissions solely for an image, video or audio render, check this once for the current request. Skip this for planning, price comparisons and standalone imports.',
          'At zero credits, pause wallet-funded rendering. Give a reusable prompt or script and an available estimate. Respect the returned trial state and preset. Never promise eligibility.',
        ] : []),
        'Use this when the user asks which MaxVideoAI account is connected, its current credit balance, trial state, spending limits, or safe account destinations. Do not use it to reveal a private email, collect payment details, charge credits, change the wallet, or generate media.',
      ].join(' '),
      inputSchema: getAccountStatusInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(getAccountStatusOutputSchema(profile)) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => runAgentTool(() => services.getAccountStatus(principal), { profile, tool: 'get_account_status' })
  );
}
