import { withLegacyGenerationFailures } from '@/server/legacy-generation-failures';
import { getKnownGenerationFailureMessage, localizeGenerationRefundDescription } from '@/lib/generation-failure-messages';
import { generationIssues } from '@/lib/generation-issue-guidance';
import { getVideoFailureCodeFromSettingsSnapshot } from '@/lib/video-failure-codes';
import { isNativeGenerationPlatform } from '@/server/agent-api/native-generation-platform';
import { transactionSelectForCurrentSchema } from './projection';
import { receiptVideoPurchase } from './video-purchase';
import { query } from '@/lib/db';
import { readMcpAuthMetadata } from '@/server/admin-mcp-auth-metadata';
import { MCP_CLIENT_FAMILIES, type McpClientFamily } from '@/server/mcp/client-family';
import { isMiloPackTransaction } from '@/lib/admin/transaction-review';
import { normalizeMediaUrl } from '@/lib/media';
import { ensureBillingSchema } from '@/lib/schema';
import { getUserIdentity } from '@/server/supabase-admin';
import { coerceNumber, isRefundablePaymentStatus, normalizeCurrency } from './normalizers';
import type { AdminTransactionRecord, RawTransactionRow, TransactionAnomalies } from './types';

const LARGE_REFUND_THRESHOLD_CENTS = 50_000;
const FREQUENT_REFUND_WINDOW_DAYS = 30;
const FREQUENT_REFUND_MIN_COUNT = 3;

export function normalizeTransactionLimit(limit: number): number {
  return Math.min(500, Math.max(1, limit));
}

function refundReason(reasonCode: string | null, refundNote: string | null): string | null {
  const code = reasonCode?.trim() ?? '';
  const note = refundNote?.trim() ?? '';
  const label =
    code === 'auto_render_failure_refund'
      ? 'Automatic refund after generation failure'
      : code === 'manual_admin_refund'
        ? 'Manual refund by admin'
        : code || null;
  return [label, note].filter(Boolean).join(' — ') || null;
}

export function mapAdminTransactionRow(
  row: RawTransactionRow,
  userEmail: string | null,
  fallbackClient?: McpClientFamily,
): AdminTransactionRecord {
  const type = row.type as AdminTransactionRecord['type'];
  const failed = row.job_status === 'failed';
  const jobMessage = failed
    ? getKnownGenerationFailureMessage({ failureCode: row.job_failure_code, message: row.job_message }) ?? generationIssues.unspecified.en
    : row.job_message;
  const automatic = failed && type === 'refund' && row.refund_reason_code === 'auto_render_failure_refund';
  const isMiloPack = isMiloPackTransaction({ billingProductKey: row.billing_product_key, jobId: row.job_id });
  const jobExists = Boolean(
    row.job_status || row.job_payment_status || row.job_engine_label || row.job_video_url || row.job_thumb_url,
  );
  const isLatestCharge =
    type === 'charge' && (row.job_id ? (jobExists ? row.latest_charge_id === row.receipt_id : true) : true);
  const refundableStatus = row.job_id ? (jobExists ? isRefundablePaymentStatus(row.job_payment_status) : true) : true;

  return {
    ...(row.job_purchase === undefined ? {} : { videoPurchase: row.job_purchase && !isMiloPack ? receiptVideoPurchase(row.job_purchase) : null }),
    ...(row.wallet_funded == null ? {} : { walletFunded: row.wallet_funded }),
    ...(row.credit_reversal == null ? {} : { creditReversal: row.credit_reversal }),
    receiptId: row.receipt_id,
    userId: row.user_id,
    userEmail,
    type,
    amountCents: coerceNumber(row.amount_cents),
    currency: normalizeCurrency(row.currency),
    ...(row.stripe_payment_cents != null && row.stripe_payment_currency
      ? { stripePayment: { amountCents: coerceNumber(row.stripe_payment_cents), currency: row.stripe_payment_currency } }
      : {}),
    description: automatic ? localizeGenerationRefundDescription(row.description, 'en', row.job_failure_code) : row.description,
    refundReason: type === 'refund' ? refundReason(row.refund_reason_code, automatic ? null : row.refund_note) : null,
    billingProductKey: row.billing_product_key ?? null,
    jobId: row.job_id,
    jobStatus: row.job_status,
    jobPaymentStatus: row.job_payment_status,
    jobEngineLabel: row.job_engine_label,
    jobVideoUrl: row.job_video_url ? (normalizeMediaUrl(row.job_video_url) ?? row.job_video_url) : null,
    jobDurationSec: row.job_duration_sec ?? null,
    isMcpGeneration: row.is_mcp_generation,
    mcpClientFamily: row.is_mcp_generation
      ? (MCP_CLIENT_FAMILIES.find((family) => family === row.mcp_client_family) ?? fallbackClient ?? null)
      : null,
    isStudioGeneration: row.is_studio_generation,
    isCreateGeneration: row.is_create_generation,
    confirmationPlatform: isNativeGenerationPlatform(row.confirmation_platform) ? row.confirmation_platform : null,
    jobCreatedAt: row.job_created_at ? new Date(row.job_created_at).toISOString() : null,
    jobProgress: row.job_progress ?? null,
    jobMessage,
    createdAt: new Date(row.created_at).toISOString(),
    hasRefund: row.has_refund,
    latestChargeId: row.latest_charge_id,
    isLatestCharge,
    canRefund: !isMiloPack && type === 'charge' && !row.has_refund && Boolean(row.user_id) && isLatestCharge && refundableStatus,
  };
}

export async function fetchAdminTransactions(limit = 100): Promise<AdminTransactionRecord[]> {
  if (!process.env.DATABASE_URL) return [];

  await ensureBillingSchema();
  const transactionSelect = await transactionSelectForCurrentSchema();
  const rows = await query<RawTransactionRow>(`${transactionSelect} ORDER BY r.created_at DESC, r.id DESC LIMIT $1`, [
    normalizeTransactionLimit(limit),
  ]);
  return hydrateTransactionRows(rows);
}

export async function hydrateTransactionRows(rows: RawTransactionRow[]): Promise<AdminTransactionRecord[]> {
  const uniqueUserIds = Array.from(
    new Set(rows.map((row) => row.user_id).filter((value): value is string => Boolean(value))),
  );
  const userEmailMap = new Map<string, string | null>();
  const unresolvedClientIds = new Set(rows.flatMap((row) =>
    row.mcp_oauth_client_id && !row.mcp_client_family ? [row.mcp_oauth_client_id] : [],
  ));
  const authMetadata = process.env.SUPABASE_SERVICE_ROLE_KEY && unresolvedClientIds.size
    ? readMcpAuthMetadata([], [...unresolvedClientIds])
    : null;
  if (uniqueUserIds.length && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    // Bound the auth fan-out when a full ledger page has many different accounts.
    let index = 0;
    async function resolveEmails() {
      while (index < uniqueUserIds.length) {
        const userId = uniqueUserIds[index++];
        const identity = await getUserIdentity(userId);
        userEmailMap.set(userId, identity?.email ?? null);
      }
    }
    await Promise.all(Array.from({ length: Math.min(10, uniqueUserIds.length) }, resolveEmails));
  }

  const metadata = await authMetadata;
  const clients = new Map(metadata?.clients.map((client) => [client.oauth_client_id, client.family]));
  const failures = await withLegacyGenerationFailures(rows.map(row => ({
    job_id: row.job_id, user_id: row.user_id, message: row.job_message, status: row.job_status,
    settings_snapshot: { providerFailure: { failureCode: row.job_failure_code } },
  })));
  return rows.map((row, index) => mapAdminTransactionRow(
    { ...row, job_failure_code: getVideoFailureCodeFromSettingsSnapshot(failures[index].settings_snapshot) },
    row.user_id ? (userEmailMap.get(row.user_id) ?? null) : null,
    row.mcp_oauth_client_id ? clients.get(row.mcp_oauth_client_id) : undefined,
  ));
}

export async function fetchTransactionAnomalies(options: { readOnly?: boolean } = {}): Promise<TransactionAnomalies> {
  if (!process.env.DATABASE_URL) {
    return { largeRefunds: [], frequentRefundUsers: [], invalidCharges: [] };
  }

  if (!options.readOnly) await ensureBillingSchema();
  const [largeRefundRows, frequentRefundRows, invalidChargeRows] = await Promise.all([
    query<{
      id: number;
      user_id: string | null;
      job_id: string | null;
      amount_cents: number | string | null;
      currency: string | null;
      description: string | null;
      created_at: string;
    }>(
      `SELECT id, user_id, job_id, amount_cents, currency, description, created_at
       FROM app_receipts
       WHERE type = 'refund'
         AND amount_cents >= $1
       ORDER BY amount_cents DESC
       LIMIT 10`,
      [LARGE_REFUND_THRESHOLD_CENTS],
    ),
    query<{
      user_id: string | null;
      refund_count: number | string | null;
      total_cents: number | string | null;
      last_refund_at: string | null;
    }>(
      `SELECT
         user_id,
         COUNT(*)::bigint AS refund_count,
         COALESCE(SUM(amount_cents), 0)::bigint AS total_cents,
         MAX(created_at) AS last_refund_at
       FROM app_receipts
       WHERE type = 'refund'
         AND created_at >= NOW() - INTERVAL '${FREQUENT_REFUND_WINDOW_DAYS} days'
       GROUP BY user_id
       HAVING COUNT(*) >= $1
       ORDER BY refund_count DESC, total_cents DESC
       LIMIT 10`,
      [FREQUENT_REFUND_MIN_COUNT],
    ),
    query<{
      id: number;
      user_id: string | null;
      job_id: string | null;
      amount_cents: number | string | null;
      created_at: string;
      description: string | null;
    }>(
      `SELECT id, user_id, job_id, amount_cents, created_at, description
       FROM app_receipts
       WHERE type = 'charge'
         AND amount_cents <= 0
       ORDER BY created_at DESC
       LIMIT 10`,
    ),
  ]);

  return {
    largeRefunds: largeRefundRows.map((row) => ({
      receiptId: row.id,
      userId: row.user_id,
      amountCents: coerceNumber(row.amount_cents),
      currency: normalizeCurrency(row.currency),
      jobId: row.job_id,
      createdAt: row.created_at,
      description: row.description,
    })),
    frequentRefundUsers: frequentRefundRows.map((row) => ({
      userId: row.user_id,
      refundCount: coerceNumber(row.refund_count),
      totalCents: coerceNumber(row.total_cents),
      lastRefundAt: row.last_refund_at,
    })),
    invalidCharges: invalidChargeRows.map((row) => ({
      receiptId: row.id,
      userId: row.user_id,
      amountCents: coerceNumber(row.amount_cents),
      jobId: row.job_id,
      createdAt: row.created_at,
      description: row.description,
    })),
  };
}
