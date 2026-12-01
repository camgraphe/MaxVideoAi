import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { presentGenerationOutputSchema } from '@/server/mcp/output-schemas/generation';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import {
  createSignedDownloadUrl,
  extractStorageKeyFromUrl,
  ownedMediaStorageKeyForUrl,
} from '@/server/storage-read';
import { buildGenerationResourceLinks } from '@/server/agent-api/generation-status';
import type {
  AgentGenerationDownload,
  AgentGenerationRecovery,
} from '@/server/agent-api/generation-status';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { GENERATION_RESULT_APP_URI } from '@/server/mcp/generation-result-app';
import { directoryVideoDownload, withChatGptVideoPlayback } from '@/server/mcp/generation-playback';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentToolWithResourceLinks } from '@/server/mcp/tool-result';
import { getGenerationStatusInputSchema } from '@/server/mcp/tools/get-generation-status';

const DOWNLOAD_TTL_SECONDS = 60 * 60;
const AUDIO_DOWNLOAD_EXTENSIONS: Readonly<Record<string, string>> = {
  'audio/flac': 'flac',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
};

type GenerationDownloadDependencies = {
  now?: () => Date;
  extractStorageKeyFromUrl?: typeof extractStorageKeyFromUrl;
  createSignedDownloadUrl?: typeof createSignedDownloadUrl;
};

type GenerationDownloadServices = Pick<MaxVideoAiMcpServices, 'createGenerationDownload'>;

function primaryOutputUrl(recovery: AgentGenerationRecovery, outputRole: 'primary' | 'last_frame' = 'primary'): string | null {
  if (recovery.status !== 'completed' || !recovery.result) return null;
  if (outputRole === 'last_frame') return recovery.result.surface === 'video' ? recovery.result.lastFrameUrl ?? null : null;
  if (recovery.result.surface === 'video') return recovery.result.videoUrl;
  if (recovery.result.surface === 'audio') {
    return recovery.result.audioUrl ?? recovery.result.videoUrl;
  }
  return recovery.result.imageUrls[0] ?? null;
}

function generationDownloadFilename(recovery: AgentGenerationRecovery, mediaUrl: string): string {
  const safeJobId = recovery.jobId
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96) || 'generation';
  const audioMimeExtension = recovery.result?.surface === 'audio'
    ? AUDIO_DOWNLOAD_EXTENSIONS[recovery.result.mimeType]
    : undefined;
  let extension = recovery.surface === 'video' ? 'mp4' : audioMimeExtension ?? (recovery.surface === 'audio' ? 'm4a' : 'jpg');
  if (!audioMimeExtension) {
    try {
      const match = new URL(mediaUrl).pathname.match(/\.([a-z0-9]{2,5})$/i);
      if (match?.[1]) extension = match[1].toLowerCase();
    } catch {
      // The recovery service has already bounded public result URLs.
    }
  }
  return `maxvideoai-${safeJobId}.${extension}`;
}

export async function createGenerationDownloadDescriptor(
  recovery: AgentGenerationRecovery,
  dependencies: GenerationDownloadDependencies = {},
  outputRole: 'primary' | 'last_frame' = 'primary',
): Promise<AgentGenerationDownload | null> {
  const mediaUrl = primaryOutputUrl(recovery, outputRole);
  if (!mediaUrl) return null;
  const extractKey = dependencies.extractStorageKeyFromUrl ?? extractStorageKeyFromUrl;
  const storageKey = extractKey(mediaUrl);
  if (!storageKey) return null;

  const originalFilename = generationDownloadFilename(recovery, mediaUrl);
  const filename = outputRole === 'last_frame' ? originalFilename.replace(/\.[a-z0-9]+$/i, '-last-frame.jpg') : originalFilename;
  const signDownload = dependencies.createSignedDownloadUrl ?? createSignedDownloadUrl;
  const url = await signDownload(storageKey, {
    expiresInSeconds: DOWNLOAD_TTL_SECONDS,
    downloadFilename: filename,
  });
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) return null;
  const now = dependencies.now?.() ?? new Date();
  return {
    url: parsed.toString(),
    filename,
    expiresAt: new Date(now.getTime() + DOWNLOAD_TTL_SECONDS * 1000).toISOString(),
  };
}

export async function resolveGenerationDownload(
  recovery: AgentGenerationRecovery,
  principal: AgentPrincipal,
  services: GenerationDownloadServices,
  outputRole: 'primary' | 'last_frame' = 'primary',
  profile: McpDistributionProfile = 'direct',
): Promise<AgentGenerationDownload | null> {
  if (profile === 'openai-directory' && recovery.result?.surface === 'video') {
    return directoryVideoDownload(recovery, principal, outputRole);
  }
  if (outputRole === 'primary' && services.createGenerationDownload) return services.createGenerationDownload(recovery, principal);
  return createGenerationDownloadDescriptor(recovery, {
    extractStorageKeyFromUrl: url => ownedMediaStorageKeyForUrl({ url, userId: principal.userId }),
  }, outputRole);
}

export function registerPresentGenerationTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.getGenerationStatus) {
    throw new Error('get_generation_status service is required when present_generation is enabled.');
  }
  server.registerTool(
    'present_generation',
    {
      title: 'Present a MaxVideoAI generation',
      description: [
        'Use this once to deliver a completed owned MaxVideoAI generation as inline video, image or original Audio in a compatible UI host.',
        'First verify completion with get_generation_status or list_recent_generations.',
        'Explain that the result is saved in the same connected MaxVideoAI library.',
        'If the host does not render the UI, use the returned resource link and library destination as fallback; never invent URLs.',
        'For a clickable media link use openUrl when available. The workspace and library require a website login: label them as workspace or library, never as the video or its download.',
        'Do not poll, generate, retry, confirm, or charge with this tool.',
      ].join(' '),
      inputSchema: getGenerationStatusInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(presentGenerationOutputSchema) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
      _meta: {
        ui: { resourceUri: GENERATION_RESULT_APP_URI },
        'ui/resourceUri': GENERATION_RESULT_APP_URI,
        'openai/outputTemplate': GENERATION_RESULT_APP_URI,
        'openai/toolInvocation/invoking': 'Loading generation…',
        'openai/toolInvocation/invoked': 'Generation ready',
      },
    },
    async (input) => runAgentToolWithResourceLinks(
      async () => {
        const recovery = await services.getGenerationStatus!(input, principal);
        let download: AgentGenerationDownload | null = null;
        try {
          download = await resolveGenerationDownload(recovery, principal, services, 'primary', profile);
        } catch {
          console.error('[mcp] failed to prepare a direct generation download', {
            jobId: recovery.jobId,
          });
        }
        const presented = profile === 'openai-directory' ? withChatGptVideoPlayback(recovery, principal) : recovery;
        return { ...presented, download };
      },
      buildGenerationResourceLinks,
    ),
  );
}
