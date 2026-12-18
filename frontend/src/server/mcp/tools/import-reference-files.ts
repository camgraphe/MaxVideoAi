import { VIDEO_IMAGE_ROLE_GUIDE } from '@/lib/video-image-intent';
import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { importReferenceFilesOutputSchema } from '@/server/mcp/output-schemas/references';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import { AgentApiError, toAgentApiFailure } from '@/server/agent-api/errors';
import { MAX_REFERENCE_FILES_PER_IMPORT } from '@/server/agent-api/reference-file-import';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';

const hostReferenceFileSchema = z.object({
  download_url: z.string().url().max(4_096),
  file_id: z.string().min(1).max(512),
  mime_type: z.string().min(1).max(255).optional(),
  file_name: z.string().min(1).max(255).optional(),
}).strict();

export const importReferenceFilesInputSchema = z.object({
  files: z.array(hostReferenceFileSchema).min(1).max(MAX_REFERENCE_FILES_PER_IMPORT),
}).strict();

export function registerImportReferenceFilesTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.importReferenceFiles) {
    throw new Error('import_reference_files service is required when reference uploads are enabled.');
  }
  server.registerTool(
    'import_reference_files',
    {
      title: 'Import private reference files',
      description: [
        ...(profile === 'openai-directory' ? [
          'For files needed only for a paid render, check get_account_status first. Pause at zero credits. For a requested import, check review_reference_rights before the first transfer unless already accepted. Wait for the user’s choice.',
        ] : []),
        'Use this to import up to eight user-authorized image, video or audio files from temporary host file handles, including attachments or authorized generation results, into the connected private MaxVideoAI library.',
        'MaxVideoAI manages these references; the host owns creating or selecting reference media.',
        'Reuse available handles for all requested compatible attachments in the conversation. Ask which files only if the selection is unclear.',
        'Use returned asset IDs directly and preserve input order; do not call list_media after a successful direct import.',
        'On partial failure, keep successful IDs and retry only failed files.',
        'Do not invent or substitute download URLs, send local filesystem paths, re-import existing library assets, generate, or spend.',
        'When the host cannot expose a file handle, use create_reference_upload_link instead.',
      ].join(' '),
      inputSchema: importReferenceFilesInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(importReferenceFilesOutputSchema) } : {}),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: {
        'openai/fileParams': ['files'],
        'openai/toolInvocation/invoking': 'Importing private references…',
        'openai/toolInvocation/invoked': 'Reference import results',
      },
    },
    async (input) => {
      const response = await runAgentTool(async () => {
        const result = await services.importReferenceFiles!(input, principal);
        if (!result.assets.length) {
          // Keep the ordered batch and library for existing clients. Never turn
          // an empty response or a storage fault into an invalid-file claim.
          const rejected = result.failures.length === input.files.length
            && result.failures.every(file => file.code === 'REFERENCE_INVALID');
          const error = rejected
            ? new AgentApiError('REFERENCE_INVALID', 'No files were imported. Check the file types and sizes. Use fresh authorized handles or offer the private upload link if the host cannot supply them.')
            : new AgentApiError('INTERNAL_ERROR', 'No import was verified. Check the private library before retrying to avoid duplicate uploads.');
          return { ...result, ...toAgentApiFailure(error) };
        }
        return {
          ...result,
          ...(result.failures.length ? {
            importGuidance: 'Keep successful asset IDs in their original positions. Retry only the failed files. Do not prepare a render that depends on a missing reference.',
          } : {}),
          ...(result.assets.some(asset => asset.kind === 'image') ? { videoImageGuidance: VIDEO_IMAGE_ROLE_GUIDE } : {}),
        };
      });
      return response.structuredContent?.ok === false ? { ...response, isError: true } : response;
    },
  );
}
