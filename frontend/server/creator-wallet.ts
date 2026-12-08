import type { QueryExecutor } from '@/lib/db';
import { CREATOR_AVAILABLE_CENTS_SQL } from '@/lib/wallet-funding';

export async function grantCreatorCredits(
  executor: QueryExecutor,
  input: {
    userId: string;
    claimId: string;
    amountCents: number;
    expiresAt: Date;
  },
): Promise<void> {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0)
    throw new Error('Invalid creator credit amount');
  await executor.query('SELECT grant_creator_wallet_credit($1,$2,$3,$4)', [
    input.userId,
    input.claimId,
    input.amountCents,
    input.expiresAt.toISOString(),
  ]);
}

export async function listCreatorCreditLots(executor: QueryExecutor, userId: string) {
  const rows = await executor.query<{
    claim_id: string;
    amount_cents: number;
    remaining_cents: number;
    expires_at: Date;
    granted_at: Date;
  }>(
    `SELECT metadata->>'creator_issue' AS claim_id, amount_cents,
        ${CREATOR_AVAILABLE_CENTS_SQL} AS remaining_cents,
        (metadata->>'creator_expires_at')::timestamptz AS expires_at, created_at AS granted_at
      FROM app_receipts WHERE user_id=$1 AND type='discount' AND metadata ? 'creator_issue'
      ORDER BY created_at DESC,id DESC`,
    [userId],
  );
  return rows.map((row) => ({
    claimId: row.claim_id,
    amountCents: row.amount_cents,
    remainingCents: row.remaining_cents,
    expiresAt: row.expires_at.toISOString(),
    grantedAt: row.granted_at.toISOString(),
  }));
}
