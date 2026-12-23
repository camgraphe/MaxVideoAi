'use client';

import { AUDIO_CREATION_INTENTS, AUDIO_INTENT_PACK, type AudioCreationIntent } from '@/lib/audio-creation';
import { getAudioPackConfig } from '@/lib/audio-generation';
import { currencyLocale } from '@/i18n/currency-locale';
import { audioJobMediaUrl } from '@/lib/audio-job-media';
import { AudioHistoryPlayer } from './_components/AudioHistoryPlayer.client';

import deepmerge from 'deepmerge';
import { useMemo } from 'react';

import { Button, ButtonLink } from '@/components/ui/Button';
import { useInfiniteJobs } from '@/lib/api';
import { useI18n } from '@/lib/i18n/I18nProvider';
import type { Job } from '@/types/jobs';
import { DEFAULT_AUDIO_WORKSPACE_COPY, formatAudioPackLabel, type AudioWorkspaceCopy } from './copy';

type AudioLatestRendersRailProps = {
  activeJobId?: string | null;
  onSelectJob: (jobId: string, intent?: AudioCreationIntent) => void;
  variant?: 'desktop' | 'mobile';
};

function formatCurrency(amountCents?: number | null, currency = 'USD', locale?: string): string | null {
  if (typeof amountCents !== 'number') return null;
  try {
    return new Intl.NumberFormat(currencyLocale(locale), {
      style: 'currency',
      currency,
    }).format(amountCents / 100);
  } catch {
    return `${currency} ${(amountCents / 100).toFixed(2)}`;
  }
}

function formatDateTime(value: string, locale?: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function resolveAudioJobPrice(job: Job, locale?: string): string | null {
  return formatCurrency(
    job.finalPriceCents ?? job.pricingSnapshot?.totalCents ?? null,
    job.currency ?? job.pricingSnapshot?.currency ?? 'USD',
    locale
  );
}

function resolveOutputLabel(job: Job, copy: AudioWorkspaceCopy): string {
  if (job.videoUrl && job.audioUrl) return copy.rail.outputs.videoAndAudio;
  if (job.videoUrl) return copy.rail.outputs.video;
  if (job.audioUrl) return copy.rail.outputs.audio;
  return copy.rail.outputs.pending;
}

function resolveJobLabel(job: Job, copy: AudioWorkspaceCopy): string {
  const settingsSnapshot = (job as Job & { settingsSnapshot?: { pack?: string | null } | null }).settingsSnapshot;
  const settingsPack =
    settingsSnapshot && typeof settingsSnapshot === 'object' && 'pack' in settingsSnapshot
      ? String(settingsSnapshot.pack ?? '')
      : null;

  return (
    formatAudioPackLabel(copy, settingsPack) ??
    formatAudioPackLabel(copy, job.engineLabel) ??
    job.engineLabel
  );
}

function resolveStatusLabel(job: Job, copy: AudioWorkspaceCopy): string {
  const status = job.status ?? (job.videoUrl || job.audioUrl ? 'completed' : 'pending');
  switch (status) {
    case 'running':
      return copy.rail.statuses.running;
    case 'completed':
      return copy.rail.statuses.completed;
    case 'failed':
      return copy.rail.statuses.failed;
    default:
      return copy.rail.statuses.pending;
  }
}

function AudioJobCard({
  job,
  active,
  onSelect,
  copy,
  locale,
}: {
  job: Job;
  active: boolean;
  onSelect: () => void;
  copy: AudioWorkspaceCopy;
  locale: string;
}) {
  const priceLabel = resolveAudioJobPrice(job, locale);

  const label = job.prompt?.trim() || resolveJobLabel(job, copy);
  return (
    <article className="min-w-0 border-b border-hairline pb-3 text-sm">
      <button type="button" className="block w-full text-left" aria-pressed={active} onClick={onSelect}>
        <span className="flex items-center justify-between gap-3">
          <strong className={active ? 'truncate text-brand' : 'truncate text-text-primary'}>{label}</strong>
          {priceLabel && <span className="shrink-0 text-xs tabular-nums text-text-secondary">{priceLabel}</span>}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-text-secondary">
          {resolveOutputLabel(job, copy)} · {formatDateTime(job.createdAt, locale)}
          {job.status !== 'completed' && <span>{resolveStatusLabel(job, copy)}</span>}
        </span>
      </button>
      {job.audioUrl && !active && job.status !== 'failed' && <AudioHistoryPlayer job={job} label={label} locale={locale} />}
      <div className="mt-1 flex justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onSelect}>{copy.rail.open}</Button>
        {(job.videoUrl || job.audioUrl) && <ButtonLink linkComponent="a"
          href={audioJobMediaUrl(job.jobId, job.videoUrl ? 'video' : 'audio')} target="_blank" rel="noreferrer" variant="ghost" size="sm">
          {copy.rail.file}
        </ButtonLink>}
      </div>
    </article>
  );
}

export default function AudioLatestRendersRail({
  activeJobId = null,
  onSelectJob,
  variant = 'desktop',
}: AudioLatestRendersRailProps) {
  const { locale, t } = useI18n();
  const rawCopy = t('workspace.audio', DEFAULT_AUDIO_WORKSPACE_COPY);
  const copy = useMemo<AudioWorkspaceCopy>(() => {
    return deepmerge<AudioWorkspaceCopy>(DEFAULT_AUDIO_WORKSPACE_COPY, (rawCopy ?? {}) as Partial<AudioWorkspaceCopy>);
  }, [rawCopy]);
  const {
    data,
    error,
    isLoading,
    isValidating,
    setSize,
    stableJobs,
    mutate,
  } = useInfiniteJobs(24, { surface: 'audio' });

  const jobs = useMemo(() => {
    const source = Array.isArray(stableJobs) && stableJobs.length ? stableJobs : data?.flatMap((page) => page.jobs) ?? [];
    return source.filter((job) => job.surface === 'audio' && Boolean(job.videoUrl || job.audioUrl));
  }, [data, stableJobs]);

  const lastPage = data?.[data.length - 1];
  const hasMore = Boolean(lastPage?.nextCursor);

  return (
    <aside className={variant === 'desktop' ? 'flex min-h-0 w-full flex-1 flex-col' : 'flex flex-col'}>
      <div className="flex items-center justify-between pb-4">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">{copy.rail.title}</h2>
        </div>
        <ButtonLink href="/jobs" variant="ghost" size="sm" className="text-brand">
          {copy.rail.viewAll}
        </ButtonLink>
      </div>
      <div className={variant === 'desktop' ? 'scrollbar-rail min-h-0 flex-1 overflow-y-auto pr-1' : ''}>
        <div className="space-y-3">
          {error ? (
            <div className="rounded-card border border-border bg-surface p-4 text-sm text-state-warning">
              {copy.rail.loadFailed}
              <Button type="button" variant="outline" size="sm" className="ml-3" onClick={() => void mutate()}>
                {copy.rail.retry}
              </Button>
            </div>
          ) : null}
          {!error && !jobs.length && isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={`audio-rail-skeleton-${index}`} className="overflow-hidden rounded-card border border-border bg-surface shadow-card" aria-hidden>
                <div className="aspect-[16/9] w-full bg-skeleton" />
                <div className="space-y-2 px-3 py-3">
                  <div className="h-4 w-32 rounded-full bg-skeleton" />
                  <div className="h-3 w-24 rounded-full bg-skeleton" />
                </div>
              </div>
            ))
          ) : null}
          {!error && !jobs.length && !isLoading ? (
            <div className="rounded-card border border-border bg-surface p-4 text-sm text-text-secondary">
              {copy.rail.empty}
            </div>
          ) : null}
          {jobs.map((job) => (
            <AudioJobCard
              key={job.jobId}
              job={job}
              active={activeJobId === job.jobId}
              onSelect={() => onSelectJob(job.jobId, !job.videoUrl ? AUDIO_CREATION_INTENTS.find(intent => {
                const pack = AUDIO_INTENT_PACK[intent];
                return (job.settingsSnapshot as {pack?: string} | null)?.pack === pack || job.engineId === getAudioPackConfig(pack).engineId;
              }) : undefined)}
              copy={copy}
              locale={locale}
            />
          ))}
        </div>
        {hasMore ? (
          <div className="pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              disabled={isValidating}
              onClick={() => setSize((previous) => previous + 1)}
            >
              {isValidating ? copy.rail.loading : copy.rail.loadMore}
            </Button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
