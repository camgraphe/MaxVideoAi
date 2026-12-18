import type { z } from 'zod';

import { VideoExcerptError } from '@/server/video-excerpts/media';
import { createCharacterStudioIntegration } from '@/server/character-studio/integration';
import type {
  characterGetInput,
  characterListInput,
  characterSaveInput,
  characterSelectionInput,
  CharacterStudioRecastInput,
  recastConfirmationInput,
  recastQuoteInput,
} from '@/server/character-studio/integration-request';
import type { AgentGenerationStatus } from '@/server/generations/generation-status';

import { buildAgentAccountDestinations } from './account-destinations';
import { AgentApiError } from './errors';
import { requireOAuthGenerationActor } from './generation-actor';
import { buildGenerationResourceLinks } from './generation-status';
import type { AgentPrincipal } from './principal';
import { buildQuoteGenerationRecovery } from './quote-generation-recovery';

function recastRecovery(status: AgentGenerationStatus | null, quoteId: string, principal: AgentPrincipal, accountUrl: string) {
  return buildQuoteGenerationRecovery(status, quoteId, 'get_recast_status', principal, accountUrl);
}

export function buildRecastResourceLinks(result: Awaited<ReturnType<typeof recastRecovery>>) {
  return 'surface' in result ? buildGenerationResourceLinks({ ...result, retry: null }) : [];
}

export function createAgentCharacterStudioService(
  principal: AgentPrincipal,
  options: { executionEnabled: boolean; accountUrl: string },
  createIntegration = createCharacterStudioIntegration,
) {
  requireOAuthGenerationActor(principal);
  if (!principal.clientId) throw new AgentApiError('AUTH_REQUIRED', 'Connect MaxVideoAI in your MCP host to use Character Studio.');
  const service = createIntegration(principal, options);
  return {
    async list(input: z.input<typeof characterListInput>) {
      const page = await service.list(input);
      const { connections } = buildAgentAccountDestinations(options.accountUrl);
      return {
        ...page,
        characterBuilderUrl: new URL('/app/tools/character-builder', connections.url).toString(),
      };
    },
    get: (input: z.input<typeof characterGetInput>) => service.get(input),
    select: (input: z.input<typeof characterSelectionInput>) => service.select(input),
    save: (input: z.input<typeof characterSaveInput>) => service.save(input),
    async prepareRecast(input: CharacterStudioRecastInput) {
      try {
        return await service.prepareRecast(input);
      } catch (error) {
        if (error instanceof AgentApiError) throw error;
        if (error instanceof Error && ['MEDIA_NOT_AVAILABLE', 'MEDIA_DELETED'].includes(error.message)) {
          throw new AgentApiError('REFERENCE_NOT_FOUND', 'Select a ready, owned image from list_media for this portrait or product.');
        }
        if (!(error instanceof VideoExcerptError)) throw error;
        // Never forward worker messages, which can include private source details.
        switch (error.code) {
          case 'AUTH_REQUIRED':
            throw new AgentApiError('AUTH_REQUIRED', 'Reconnect MaxVideoAI before preparing a passage.');
          case 'SOURCE_UNAVAILABLE':
          case 'SOURCE_CHANGED':
            throw new AgentApiError('REFERENCE_INVALID', 'Select the original owned source again using list_media and verify the passage.');
          case 'PARAMETER_INVALID':
            throw new AgentApiError('PARAMETER_INVALID', 'Check each passage range against the source duration and Recast limits. Keep fractional seconds.');
          case 'PREPARATION_LIMIT':
            throw new AgentApiError('REFERENCE_INVALID', 'Choose a shorter supported passage or a smaller source file.');
          case 'ENGINE_UNAVAILABLE':
            throw new AgentApiError('ENGINE_UNAVAILABLE', 'Recast cannot currently prepare this type of passage.');
          case 'PREPARATION_BUSY':
            throw new AgentApiError('RATE_LIMITED', 'Passage preparation is busy. Try again later.', true);
          case 'PREPARATION_FAILED':
            throw new AgentApiError('INTERNAL_ERROR', 'The passage could not be prepared. Keep the original media and selected times. No render was started.');
        }
        throw error;
      }
    },
    async confirmRecast(input: z.input<typeof recastConfirmationInput>) {
      const status = await service.confirmRecast(input);
      if (!status) throw new AgentApiError('INTERNAL_ERROR', 'The submitted Recast status is unavailable. Recover it using the same quoteId.');
      return recastRecovery(status, input.quoteId, principal, options.accountUrl);
    },
    async getRecastQuote(input: z.input<typeof recastQuoteInput>) {
      const quote = await service.getRecastQuote(input);
      if (!quote) throw new AgentApiError('QUOTE_EXPIRED', 'This Recast quote is not available in this context.');
      return {
        quoteId: quote.quoteId,
        amountCents: quote.priceCents,
        currency: quote.currency,
        expiresAt: quote.expiresAt.toISOString(),
        state: quote.state,
        jobId: quote.jobId,
        summary: quote.request,
        requestHash: quote.requestHash,
        passages: quote.passages,
      };
    },
    async recoverRecast(input: z.input<typeof recastQuoteInput>) {
      return recastRecovery(await service.recoverRecast(input), input.quoteId, principal, options.accountUrl);
    },
  };
}

export type AgentCharacterStudioService = ReturnType<typeof createAgentCharacterStudioService>;
