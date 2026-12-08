import { generationIssues } from '@/lib/generation-issue-guidance';
import { isHappyWanEngineId } from '@/lib/happywan';

const COMPLETED_STATUSES = new Set(['COMPLETED', 'FINISHED', 'SUCCESS', 'OK']);
const FAILED_STATUSES = new Set(['FAILED', 'ERROR', 'CANCELLED', 'CANCELED', 'ABORTED']);
const RUNNING_STATUSES = new Set(['RUNNING', 'IN_PROGRESS', 'PROCESSING']);
const QUEUED_STATUSES = new Set(['QUEUED', 'IN_QUEUE', 'PENDING']);

export function normalizeStatus(
  status: string | undefined,
  previousStatus: string,
  previousProgress: number
): { status: string; progress: number } {
  if (!status) {
    return { status: previousStatus, progress: previousProgress };
  }
  const normalized = status.toUpperCase();
  if (COMPLETED_STATUSES.has(normalized)) {
    return { status: 'completed', progress: 100 };
  }
  if (FAILED_STATUSES.has(normalized)) {
    return { status: 'failed', progress: previousProgress };
  }
  if (RUNNING_STATUSES.has(normalized)) {
    return {
      status: 'running',
      progress: Math.max(previousProgress, 25),
    };
  }
  if (QUEUED_STATUSES.has(normalized)) {
    return { status: 'queued', progress: Math.max(previousProgress, 5) };
  }
  return { status: previousStatus, progress: previousProgress };
}

export function isCompletedFalStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return COMPLETED_STATUSES.has(status.toUpperCase());
}

export function isFailedFalStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return FAILED_STATUSES.has(status.toUpperCase());
}

/**
 * A successful status read identifies a failed inference even though the queue calls its
 * terminal state COMPLETED. A 504 thrown by a status or result read cannot establish this.
 */
export function readHappyWanFalQueueTimeout(
  engineId: string | null | undefined,
  requestId: string | null,
  status: Record<string, unknown>
) {
  if (
    !isHappyWanEngineId(engineId) ||
    !requestId ||
    status.request_id !== requestId ||
    status.status !== 'COMPLETED' ||
    status.error_type !== 'request_timeout'
  ) {
    return null;
  }

  return {
    request_id: requestId,
    status: 'failed',
    response: { status: 'failed', error: generationIssues.timeout.en },
    auto_refund_eligible: true,
    failure_origin: 'provider_terminal',
  } as const;
}

export function normalizeFalQueueLogStatus(status: string | null | undefined): string {
  const lower = (status ?? 'running').toString().toLowerCase();
  if (lower === 'completed') return 'completed';
  if (['failed', 'error', 'errored', 'canceled', 'cancelled', 'aborted'].includes(lower)) {
    return 'failed';
  }
  if (['queued', 'running', 'in_progress', 'processing', 'pending'].includes(lower)) {
    return 'running';
  }
  return lower;
}
