import type { OutcomeRow, GenerationItemRow } from './admin-mcp-outcome-rows';
import { isDatabaseConfigured, query, type QueryExecutor } from '@/lib/db';
import { readMcpAuthMetadata, type McpAuthMetadata } from './admin-mcp-auth-metadata';
import type { AdminMcpRange } from '@/server/admin-mcp-metrics';
import type { McpClientFamily } from '@/server/mcp/client-family';
import { mcpQuoteOriginNotices } from './admin-mcp-origin-notices';
import {
  buildMcpOutcomesSql,
  buildMcpGenerationItemsSql,
  MCP_OUTCOME_RELATIONS_SQL,
  type McpOutcomeRelations,
} from './admin-mcp-outcomes-queries';

export const MCP_CLIENT_LABELS = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  codex: 'Codex',
  openclaw: 'OpenClaw',
  n8n: 'n8n',
  glama: 'Glama',
  cursor: 'Cursor',
  githubCopilot: 'GitHub Copilot',
  geminiCli: 'Gemini CLI',
  microsoftCopilot: 'Microsoft Copilot',
  other: 'Other / unidentified',
} as const satisfies Record<McpClientFamily, string>;
export type { McpClientFamily } from '@/server/mcp/client-family';
export type McpOutcomeCounts = {
  accounts: number;
  newSignups: number | null;
  generators: number;
  submitted: number;
  videos: number;
  failed: number;
  pending: number;
  imageGenerators: number;
  imagesSubmitted: number;
  images: number;
  imageFailed: number;
  imagePending: number;
  audioGenerators: number; audiosSubmitted: number; audios: number; audioFailed: number; audioPending: number;
};
export type McpGenerationItem = {
  jobId: string;
  surface: 'video' | 'image' | 'audio';
  engineId: string | null;
  engineLabel: string | null;
  status: string | null;
  createdAt: string;
  client: McpClientFamily;
};
export type AdminMcpOutcomes = {
  totals: McpOutcomeCounts | null;
  clients: Array<McpOutcomeCounts & { client: McpClientFamily }>;
  generations: McpGenerationItem[] | null;
  notices: string[];
};
function count(value: string | number | null): number {
  if (value == null) throw new Error('Missing MCP outcome count.');
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Invalid MCP outcome count.');
  return result;
}

function counts(row: OutcomeRow, registrationsAvailable: boolean): McpOutcomeCounts {
  const result = {
    accounts: count(row.accounts),
    newSignups: registrationsAvailable ? count(row.new_signups) : null,
    generators: count(row.generators),
    submitted: count(row.submitted),
    videos: count(row.videos),
    failed: count(row.failed),
    pending: count(row.pending),
    imageGenerators: count(row.image_generators),
    imagesSubmitted: count(row.images_submitted),
    images: count(row.images),
    imageFailed: count(row.image_failed),
    imagePending: count(row.image_pending),
    audioGenerators: count(row.audio_generators), audiosSubmitted: count(row.audios_submitted), audios: count(row.audios),
    audioFailed: count(row.audio_failed), audioPending: count(row.audio_pending),
  };
  if (
    result.videos + result.failed + result.pending !== result.submitted
    || result.images + result.imageFailed + result.imagePending !== result.imagesSubmitted
    || result.audios + result.audioFailed + result.audioPending !== result.audiosSubmitted
    || result.audioGenerators > result.audios
    || result.generators > result.videos
    || result.imageGenerators > result.images
  ) {
    throw new Error('Inconsistent MCP outcome totals.');
  }
  return result;
}

export async function loadAdminMcpOutcomes(
  range: AdminMcpRange,
  deps: { executor: QueryExecutor; configured(): boolean; readAuthMetadata?: typeof readMcpAuthMetadata } = { executor: { query }, configured: isDatabaseConfigured, readAuthMetadata: readMcpAuthMetadata },
): Promise<AdminMcpOutcomes> {
  if (range.timeZone !== 'UTC' || !Number.isFinite(range.from.getTime()) || !Number.isFinite(range.to.getTime()) || range.from >= range.to) {
    throw new Error('Invalid MCP outcomes UTC window.');
  }
  const unavailable = (reason: string): AdminMcpOutcomes => ({ totals: null, clients: [], generations: null, notices: [reason] });
  if (!deps.configured()) return unavailable('La base de suivi MCP est indisponible.');
  try {
    const relations = (await deps.executor.query<McpOutcomeRelations>(MCP_OUTCOME_RELATIONS_SQL))[0];
    if (!relations?.audit || !relations.quotes || !relations.jobs) {
      return unavailable('Les journaux, devis ou générations nécessaires au suivi MCP sont indisponibles.');
    }
    if (!relations.quoteAuthOrigin) {
      return { ...unavailable('Origine des devis indisponible. L’attribution des comptes et des générations reste suspendue.'), generations: null };
    }
    const sql = buildMcpOutcomesSql(relations);
    const emptyMetadata: McpAuthMetadata = { profiles: [], clients: [] };
    let metadata = emptyMetadata;
    let rows = await deps.executor.query<OutcomeRow>(sql, [range.from, range.to, JSON.stringify(emptyMetadata)]);
    let total = rows.find((row) => row.client === 'all');
    if (total && deps.readAuthMetadata && (total.missing_user_ids?.length || total.unknown_client_ids?.length)) {
      metadata = await deps.readAuthMetadata(total.missing_user_ids ?? [], total.unknown_client_ids ?? []).catch(() => emptyMetadata);
      if (metadata.profiles.length || metadata.clients.length) {
        rows = await deps.executor.query<OutcomeRow>(sql, [range.from, range.to, JSON.stringify(metadata)]);
        total = rows.find((row) => row.client === 'all');
      }
    }
    if (!total) throw new Error('Missing MCP outcome totals.');
    const originNotices = mcpQuoteOriginNotices(
      count(total.studio_quotes_excluded), count(total.toolbox_quotes_excluded), count(total.unknown_origin_quotes_excluded), count(total.mobile_quotes_excluded),
    );
    const registrationsAvailable = count(total.missing_profiles) === 0;
    const metadataJson = JSON.stringify(metadata);
    const empty: OutcomeRow = {
      client: '', accounts: 0, missing_profiles: 0, new_signups: 0,
      mobile_quotes_excluded: 0, studio_quotes_excluded: 0, toolbox_quotes_excluded: 0, unknown_origin_quotes_excluded: 0,
      generators: 0, submitted: 0, videos: 0, failed: 0, pending: 0,
      audio_generators: 0, audios_submitted: 0, audios: 0, audio_failed: 0, audio_pending: 0,
      image_generators: 0, images_submitted: 0, images: 0, image_failed: 0, image_pending: 0,
    };
    let generationRows: GenerationItemRow[] = [];
    let generationNotice: string | null = null;
    let generations: McpGenerationItem[] | null = null;
    try {
      generationRows = await deps.executor.query<GenerationItemRow>(buildMcpGenerationItemsSql(relations), [range.from, range.to, metadataJson, 100]);
      generations = generationRows.flatMap((row): McpGenerationItem[] => {
        if (!row.job_id || (row.surface !== 'video' && row.surface !== 'image' && row.surface !== 'audio') || !row.created_at) return [];
        const client = (Object.hasOwn(MCP_CLIENT_LABELS, row.client ?? '') ? row.client : 'other') as McpClientFamily;
        return [{
          jobId: row.job_id,
          surface: row.surface,
          engineId: row.engine_id,
          engineLabel: row.engine_label,
          status: row.status,
          createdAt: new Date(row.created_at).toISOString(),
          client,
        }];
      });
    } catch {
      generationNotice = 'Les générations MCP récentes sont indisponibles. Les totaux restent consultables.';
    }
    return {
      totals: counts(total, registrationsAvailable),
      clients: (Object.keys(MCP_CLIENT_LABELS) as McpClientFamily[]).map((client) => ({
        client,
        ...counts(rows.find((row) => row.client === client) ?? empty, registrationsAvailable),
      })),
      generations,
      notices: [
        ...originNotices,
        ...(!registrationsAvailable ? ['Le nombre d’inscriptions est indisponible car certaines dates de création manquent.'] : []),
        ...(!relations.clientFamily ? ['Pour les anciennes connexions, l’application est estimée à partir des liens et du nom OAuth lorsqu’ils sont disponibles.'] : []),
        ...(generationNotice ? [generationNotice] : []),
      ],
    };
  } catch {
    return unavailable('Les comptes et générations MCP sont indisponibles. Les valeurs manquantes restent vides.');
  }
}
