import { query } from '@/lib/db';
import { getVideoFailureCodeFromSettingsSnapshot, terminalGenerationFailureCode } from '@/lib/video-failure-codes';

const legacyMessage = 'MAGI-2 could not complete this generation.';

type FailureRow = {
  job_id: string | null;
  user_id: string | null;
  status: string | null;
  message: string | null;
  settings_snapshot?: unknown;
  provider_job_id?: string | null;
};

type Read = (sql: string, values?: readonly unknown[]) => Promise<unknown[]>;

/**
 * Earlier MAGI-2 polls stored only a generic message, even on a confirmed refusal.
 * Enrich a bounded, already authorized page in memory. An unavailable attempt table
 * or an ambiguous task must never prevent access to the original jobs or receipts.
 */
export async function withLegacyGenerationFailures<T extends FailureRow>(rows: T[], read: Read = query): Promise<T[]> {
  const candidates = rows.filter(row => row.status === 'failed' && row.job_id && row.user_id
    && (row.message === legacyMessage || row.message?.endsWith(' - ' + legacyMessage))
    && !getVideoFailureCodeFromSettingsSnapshot(row.settings_snapshot));
  if (!candidates.length) return rows;
  const evidence = new Map<string, { owner: string; task: string; failureCode: string }>();
  try {
    const matches = await read(`SELECT j.job_id, j.user_id, j.provider_job_id, min(a.error_code) AS error_code
      FROM app_jobs j JOIN provider_attempts a ON a.job_id = j.id
        AND a.provider = j.provider AND a.provider_job_id = j.provider_job_id
      WHERE j.job_id = ANY($1::text[]) AND j.user_id::text = ANY($2::text[])
        AND j.provider = 'sand_ai_direct' AND j.engine_id = 'magi-2' AND j.status = 'failed'
        AND j.message = $3 AND NULLIF(trim(j.provider_job_id), '') IS NOT NULL
      GROUP BY j.id, j.job_id, j.user_id, j.provider_job_id
      HAVING count(*) = 1 AND bool_and(a.status = 'failed' AND a.fallback_to_attempt_id IS NULL)`,
    [candidates.map(row => row.job_id), candidates.map(row => row.user_id), legacyMessage]);
    for (const match of matches) {
      const row = match as Record<string, unknown>;
      const failureCode = terminalGenerationFailureCode(row.error_code);
      if (failureCode && typeof row.job_id === 'string' && typeof row.user_id === 'string' && typeof row.provider_job_id === 'string') {
        evidence.set(row.job_id, { owner: row.user_id, task: row.provider_job_id, failureCode });
      }
    }
  } catch {
    return rows;
  }
  return rows.map(row => {
    const match = row.job_id && evidence.get(row.job_id);
    if (!match || match.owner !== row.user_id || !candidates.includes(row)
      || (row.provider_job_id !== undefined && row.provider_job_id !== match.task)) return row;
    const settings = row.settings_snapshot;
    return { ...row, settings_snapshot: {
      ...(settings && typeof settings === 'object' ? settings : {}),
      providerFailure: { failureCode: match.failureCode },
    } };
  });
}
