import { recordedEditTiming } from '@/lib/seedance-edit-timing';
import { readMediaFacts } from '@/lib/media-identity';
import type { MarketingSource } from './snapshot';

/** Only the trusted matching output can supply a marketing runtime. A browser
 * estimate, a quote and an independently measured original have distinct roles. */
export function measuredEditRuntime({ job, output }: MarketingSource): number | undefined {
  const snapshot = job.settings_snapshot as Record<string, unknown> | undefined;
  const source = recordedEditTiming(job.engine_id, snapshot, job.duration_sec);
  if (!source || job.provider !== 'byteplus_modelark' || job.status !== 'completed' ||
      job.aspect_ratio !== source.pricingAspectRatio || snapshot?.byteplusInputVideoDurationSec !== source.durationSec ||
      !output || output.status !== 'ready' || output.kind !== 'video' || !job.user_id || !job.job_id ||
      job.user_id !== output.user_id || job.job_id !== output.job_id ||
      !job.video_url || (output.url ?? output.storage_url) !== job.video_url) return;
  const facts = readMediaFacts((output.metadata as Record<string, unknown> | null)?.mediaFacts);
  if (facts?.source !== 'probe' || !facts.durationSec || !facts.width || !facts.height ||
      facts.width !== output.width || facts.height !== output.height || typeof facts.hasAudio !== 'boolean' ||
      facts.hasAudio !== job.has_audio || Math.abs(facts.durationSec - source.durationSec) > 0.1) return;
  const seconds = Math.round(facts.durationSec);
  if (seconds === output.duration_sec && seconds === Math.round(source.durationSec)) return seconds;
}
