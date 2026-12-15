import type { AdminTransactionRecord } from '@/server/admin-transactions/types';
import { McpIntegrationMark } from '@/components/marketing/mcp/McpIntegrationMark';
import { isMiloPackTransaction } from '@/lib/admin/transaction-review';

function GenerationPlatformIcon({ platform }: { platform: NonNullable<AdminTransactionRecord['confirmationPlatform']> }) {
  const label = platform === 'ios' ? 'Confirmation dans l’app iOS' : 'Confirmation dans l’app Android';
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" role="img" aria-label={label}>
      <title>{label}</title>
      {platform === 'ios' ? (
        <path d="M16.8 1.6c.2 2.3-1.7 4.8-4.2 5 .1-2.4 1.9-4.5 4.2-5ZM20.2 17.2c-.5 1.5-2.2 5-4.3 5-1.3 0-1.9-.8-3.5-.8-1.5 0-2.3.8-3.5.8-2.2 0-5.6-5-5.6-9.5 0-3.5 2-5.8 5-5.8 1.5 0 2.6.9 3.8.9 1 0 2.4-1 4.2-1 1.6 0 3 .8 4 2-1.8 1.1-2.7 2.5-2.7 4.2 0 2 1 3.3 2.6 4.2Z" />
      ) : (
        <g>
          <path fillRule="evenodd" d="m6.8 7.3-1.6-2.7.9-.5 1.7 2.8a10 10 0 0 1 8.4 0l1.7-2.8.9.5-1.6 2.7A10.3 10.3 0 0 1 22 16H2a10.3 10.3 0 0 1 4.8-8.7ZM7.5 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm7 0a1 1 0 1 0 2 0 1 1 0 0 0-2 0Z" />
        </g>
      )}
    </svg>
  );
}

export function TransactionSource({ row }: { row: AdminTransactionRecord }) {
  const source = row.isStudioGeneration ? 'Studio' : row.isCreateGeneration ? 'Create' : row.isMcpGeneration ? 'MCP' : null;
  if (!source || isMiloPackTransaction(row)) return <>—</>;

  const isChatGpt = source === 'MCP' && row.mcpClientFamily === 'chatgpt';
  const title = isChatGpt
    ? 'Génération attribuée à ChatGPT via MCP'
    : source === 'MCP' ? 'Génération envoyée par MCP' : `Génération envoyée depuis ${source}`;

  return (
    <span
      className="tx-origin"
      title={title}
    >
      {isChatGpt && <McpIntegrationMark integration="chatgpt" size={12} className="h-3 w-3" />}
      {isChatGpt ? 'ChatGPT' : source}
      {row.confirmationPlatform && source !== 'MCP' && <GenerationPlatformIcon platform={row.confirmationPlatform} />}
    </span>
  );
}
