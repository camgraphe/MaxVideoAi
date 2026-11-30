import { alibabaListCost } from '@/server/video-providers/alibaba-model-studio/cost';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import type { NormalizedVideoProviderTask, ProviderCostEstimate } from '@/server/video-providers/types';

type AccountingJob = { engine_id: string; duration_sec: number; settings_snapshot: unknown; pricing_snapshot: unknown };
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown> : null;
const duration = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

function resolutionLabel(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const label = String(value).trim().toLowerCase();
  if (/^\d{3,4}$/.test(label)) return label + 'p';
  return /^(?:\d{3,4}p|\d{1,2}k)$/.test(label) ? label : null;
}

export function readPurchaseFacts(job: AccountingJob, requestSnapshot?: unknown, alibabaResponse?: unknown) {
  const request = record(requestSnapshot);
  const settings = record(job.settings_snapshot);
  const core = record(settings?.core);
  const reported = resolutionLabel(record(record(alibabaResponse)?.usage)?.SR);
  const submitted = resolutionLabel(request?.resolution);
  const saved = resolutionLabel(settings?.resolution) ?? resolutionLabel(core?.resolution);
  const mode = request?.mode ?? settings?.inputMode ?? settings?.mode ?? core?.inputMode ?? core?.mode;
  return {
    resolution: reported ?? submitted ?? saved,
    resolutionSource: reported ? 'provider_usage' : submitted ? 'provider_request' : saved ? 'job_settings' : null,
    mode: typeof mode === 'string' && mode.trim() ? mode.trim() : null,
    inputVideoDurationSec: duration(request?.inputVideoDurationSec)
      ?? duration(record(record(job.pricing_snapshot)?.meta)?.input_video_duration_sec),
  };
}

/** LIST-rate usage estimate, never an account-effective invoice or a new customer charge. */
export function estimateAlibabaJobCost(
  job: AccountingJob,
  task?: NormalizedVideoProviderTask,
  facts = readPurchaseFacts(job, undefined, task?.raw),
): ProviderCostEstimate & {
  status: 'list_estimate_from_provider_usage' | 'list_estimate_from_verified_durations' | 'list_estimate_unavailable';
  inputVideoDurationSec: number | null; outputVideoDurationSec: number | null;
} {
  const usage = record(record(task?.raw)?.usage);
  const aggregate = duration(usage?.duration);
  const reportedInput = duration(usage?.input_video_duration);
  const reportedOutput = duration(usage?.output_video_duration);
  const noVideoMode = ['t2v', 'i2v', 'fl2v'].includes(facts.mode ?? '');
  const inputVideoDurationSec = isWan3EngineId(job.engine_id)
    ? reportedInput ?? (noVideoMode ? 0 : facts.inputVideoDurationSec)
    : 0;
  const outputVideoDurationSec = reportedOutput ?? duration(job.duration_sec);
  const completeReported = aggregate != null || (reportedInput != null && reportedOutput != null);
  const seconds = aggregate ?? (inputVideoDurationSec == null || outputVideoDurationSec == null ? null
    : inputVideoDurationSec + outputVideoDurationSec);
  const estimate = alibabaListCost(job.engine_id, facts.resolution, seconds);
  return { ...estimate,
    status: estimate.providerCostUsd == null ? 'list_estimate_unavailable' : completeReported
      ? 'list_estimate_from_provider_usage' : 'list_estimate_from_verified_durations',
    inputVideoDurationSec, outputVideoDurationSec };
}
