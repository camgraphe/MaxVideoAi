import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import type { EngineCaps } from '@/types/engines';
import type { GroupSummary } from '@/types/groups';
import type { Job } from '@/types/jobs';
import type { LocalRender } from './render-persistence';
import { applyAcceptedGenerationResultToRender, projectAcceptedGenerationResult } from './workspace-generation-result';
import { prepareLocalGenerationRender } from './workspace-local-generation-render';
import type { KlingDraftQuote, KlingFinalResult } from './workspace-kling-draft-quote';

export type KlingDraftTake = {
  jobId: string;
  prompt: string;
  aspectRatio: string;
  expiresAt?: string;
};

export function projectKlingFinalRender(
  take: KlingDraftTake,
  engine: EngineCaps,
  quote: KlingDraftQuote,
  result: KlingFinalResult
) {
  const local = prepareLocalGenerationRender({
    batchId: result.jobId,
    iterationIndex: 0,
    iterationCount: 1,
    selectedEngine: engine,
    submissionMode: quote.mode,
    form: { aspectRatio: take.aspectRatio, resolution: '1080p' },
    effectiveDurationSec: quote.durationSec,
    effectivePrompt: take.prompt,
    formatTakeLabel: () => '',
  });
  const accepted = projectAcceptedGenerationResult({
    response: result,
    fallback: {
      ...local.initialRender,
      thumbUrl: local.thumb,
      priceCents: quote.pricing.totalCents,
      currency: quote.pricing.currency,
      pricingSnapshot: quote.pricing,
    },
    now: Date.now(),
  });
  return {
    render: applyAcceptedGenerationResultToRender(local.initialRender, accepted),
    detail: accepted.statusEventDetail,
  };
}

function fromJob(job: Job, userId: string): KlingDraftTake | null {
  if (!isKlingV45EngineId(job.engineId)) return null;
  if (job.curated || (job.surface && job.surface !== 'video') || job.outputPreparationState
    || (job.readAccessOwnerId && job.readAccessOwnerId !== userId)
    || !(job.videoUrl || job.readyVideoUrl) || !['completed', 'success', 'succeeded', 'finished'].includes(job.status ?? '')) {
    return null;
  }
  const settings = job.settingsSnapshot as {
    engineId?: string;
    surface?: string;
    core?: { resolution?: string };
    resolution?: string;
    klingDraftExpiresAt?: string;
    meta?: { derived?: boolean };
  } | undefined;
  if (!settings || (settings.core?.resolution ?? settings.resolution) !== '480p' || settings.meta?.derived
    || (settings.surface && settings.surface !== 'video') || (settings.engineId && settings.engineId !== job.engineId)) {
    return null;
  }
  const expiresAt = settings.klingDraftExpiresAt;
  return {
    jobId: job.jobId, prompt: job.prompt, aspectRatio: job.aspectRatio ?? '16:9',
    ...(typeof expiresAt === 'string' && Number.isFinite(Date.parse(expiresAt)) ? { expiresAt } : {}),
  };
}

// The button is only a local hint. An owned, unexpired take must still be verified on click.
// Never infer draft status from the current composer, a thumbnail or the displayed dimensions.
export function indexKlingDraftTakes(
  userId: string,
  jobs: Job[],
  renders: LocalRender[],
  selected: GroupSummary | null,
  viewer: GroupSummary | null
) {
  const sources = new Map<string, KlingDraftTake | null>();
  for (const render of renders) {
    if (!render.jobId || !isKlingV45EngineId(render.engineId)) continue;
    const ready = render.status === 'completed' && (render.videoUrl || render.readyVideoUrl)
      && !render.outputPreparationState && render.requestedResolution === '480p'
      && (!render.mediaReadAccess?.readAccessOwnerId || render.mediaReadAccess.readAccessOwnerId === userId);
    sources.set(render.jobId, ready ? {
      jobId: render.jobId, prompt: render.prompt, aspectRatio: render.aspectRatio,
    } : null);
  }
  for (const group of [selected, viewer]) {
    for (const { job } of group?.members ?? []) {
      if (job && isKlingV45EngineId(job.engineId)) sources.set(job.jobId, fromJob(job, userId));
    }
  }
  for (const job of jobs) {
    if (isKlingV45EngineId(job.engineId)) sources.set(job.jobId, fromJob(job, userId));
  }
  return {
    isKling45: (id: string) => sources.has(id),
    resolve(id: string, job?: Job) {
      // Imported footage has no in-app submission receipt and cannot be finalized here.
      if (!id || id.startsWith('job_external_') || (job && job.jobId !== id)) return null;
      if (sources.has(id)) return sources.get(id) ?? null;
      return job ? fromJob(job, userId) : null;
    },
  };
}
