'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { currencyLocale } from '@/i18n/currency-locale';
import type { GroupSummary } from '@/types/groups';
import type { Job } from '@/types/jobs';
import type { VideoGroup } from '@/types/video-groups';

type Take = { jobId: string; job?: Job; number: number };

type Commands = {
  action: string;
  take: string;
  locale: string;
  isKling45: (jobId: string) => boolean;
  describe: (jobId: string, job?: Job) => { expiresAt?: string } | null;
  open: (jobId: string, job?: Job, number?: number) => void;
};

// Only Create supplies actions. Cards and previews never receive credentials or fetch a quote.
export const KlingDraftContext = createContext<Commands | null>(null);

type Source = { card: GroupSummary } | { preview: VideoGroup } | { jobId: string };

function displayedTakes(source: Source): Take[] {
  if ('jobId' in source) return [{ jobId: source.jobId, number: 1 }];
  if ('card' in source) return source.card.members.flatMap((member, index) =>
    member.status === 'completed' && member.videoUrl && member.jobId && !member.job?.curated
      ? [{ jobId: member.jobId, job: member.job, number: index + 1 }] : []);
  return source.preview.items.flatMap((item, index) =>
    item.jobId && item.url && item.meta?.status === 'completed' && !item.meta?.curated
      && (!item.meta?.mediaType || item.meta.mediaType === 'video')
      ? [{ jobId: item.jobId, number: index + 1 }] : []);
}

export function KlingDraftActions(source: Source) {
  const commands = useContext(KlingDraftContext);
  if (!commands) return null;
  const takes = displayedTakes(source).flatMap(take => {
    const details = commands.describe(take.jobId, take.job);
    return details ? [{ ...take, expiresAt: details.expiresAt }] : [];
  });
  if (!takes.length) return null;
  const multiple = 'card' in source ? source.card.count > 1 : 'preview' in source && source.preview.items.length > 1;
  return (
    <div className={'card' in source ? 'px-2 pb-2' : 'flex flex-wrap items-center justify-center gap-2'}>
      {multiple ? <p className="text-center text-xs font-medium text-text-secondary">{commands.action}</p> : null}
      <div className="flex flex-wrap justify-center gap-1">
        {takes.map(take => <TakeAction key={take.jobId} take={take} commands={commands} multiple={multiple} />)}
      </div>
    </div>
  );
}

function TakeAction({ take, commands, multiple }: {
  take: Take & { expiresAt?: string }; commands: Commands; multiple: boolean;
}) {
  const { jobId, job, number, expiresAt } = take;
  const deadline = expiresAt ? Date.parse(expiresAt) : null;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline || deadline <= now) return;
    const refresh = () => setNow(Date.now());
    const timer = window.setTimeout(refresh, Math.min(2_147_483_647, Math.max(0, deadline - Date.now())));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deadline, now]);
  const fr = commands.locale.startsWith('fr');
  const es = commands.locale.startsWith('es');
  const label = `${commands.take} ${number}`;
  if (deadline && now >= deadline) {
    return <p className="text-center text-xs text-text-secondary">
      {multiple ? `${label} · ` : null}
      {fr ? 'Délai dépassé · 480p conservé' : es ? 'Plazo vencido · Conservas el video en 480p' : 'Time limit reached · 480p video kept'}
    </p>;
  }
  return (
    <div className="flex grow flex-col items-center gap-1">
      <Button
        size="sm"
        variant="outline"
        aria-haspopup="dialog"
        aria-label={multiple ? `${commands.action} · ${label}` : commands.action}
        className="w-full border-brand/40 px-2 text-brand"
        onClick={(event) => {
          event.stopPropagation();
          commands.open(jobId, job, multiple ? number : undefined);
        }}
      >
        {multiple ? label : commands.action}
      </Button>
      {deadline ? <time className="text-center text-xs text-text-secondary" dateTime={expiresAt}>
        {fr ? 'Avant ' : es ? 'Antes de ' : 'Before '}
        {new Intl.DateTimeFormat(currencyLocale(commands.locale), {
          hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
        }).format(deadline)}
      </time> : null}
    </div>
  );
}
