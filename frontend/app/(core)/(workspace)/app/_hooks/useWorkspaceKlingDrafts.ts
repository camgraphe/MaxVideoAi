'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Job } from '@/types/jobs';
import type { GroupSummary } from '@/types/groups';
import type { DraftAccount, KlingDraftQuote, KlingFinalResult } from '../_lib/workspace-kling-draft-quote';
import { indexKlingDraftTakes, projectKlingFinalRender, type KlingDraftTake } from '../_lib/workspace-kling-drafts';
import type { useWorkspaceAppBootstrap } from './useWorkspaceAppBootstrap';
import type { useWorkspaceRenderState } from './useWorkspaceRenderState';

type Options = {
  account: DraftAccount | null;
  app: Pick<ReturnType<typeof useWorkspaceAppBootstrap>, 'recentJobs' | 'engineMap' | 'uiLocale' | 'mutateLatestJobs'>;
  renderState: Pick<ReturnType<typeof useWorkspaceRenderState>, 'renders' | 'setRenders'>;
  selected: GroupSummary | null;
  viewer: GroupSummary | null;
  openWallet: () => void;
};

export function useWorkspaceKlingDrafts({ account, app, renderState, selected, viewer, openWallet }: Options) {
  const [selection, setSelection] = useState<{ owner: string; take: KlingDraftTake; number?: number } | null>(null);
  const owner = account?.userId;
  const engine = app.engineMap.get('kling-v4-5-preview');
  const { recentJobs, uiLocale } = app;
  const { renders } = renderState;

  useEffect(() => {
    setSelection(previous => previous?.owner === owner ? previous : null);
  }, [owner]);

  const commands = useMemo(() => {
    if (!owner || !engine) return null;
    const index = indexKlingDraftTakes(owner, recentJobs, renders, selected, viewer);
    const fr = uiLocale.startsWith('fr');
    const es = uiLocale.startsWith('es');
    return {
      action: fr ? 'Finaliser en 1080p' : es ? 'Finalizar en 1080p' : 'Finish in 1080p',
      take: fr ? 'Prise' : es ? 'Toma' : 'Take',
      locale: uiLocale,
      isKling45: index.isKling45,
      describe: (id: string, job?: Job) => {
        const take = index.resolve(id, job);
        return take ? { expiresAt: take.expiresAt } : null;
      },
      open: (id: string, job?: Job, number?: number) => {
        const take = index.resolve(id, job);
        if (take) setSelection({ owner, take, number });
      },
    };
  }, [owner, engine, recentJobs, renders, selected, viewer, uiLocale]);

  const take = selection?.owner === owner ? selection?.take : null;
  const dialog = account && take && engine && commands ? {
    jobId: take.jobId,
    account,
    locale: uiLocale,
    title: commands.action,
    takeLabel: selection?.number ? `${commands.take} ${selection.number}` : undefined,
    onClose: () => setSelection(null),
    onTopUp: () => { setSelection(null); openWallet(); },
    onAccepted: (quote: KlingDraftQuote, result: KlingFinalResult) => {
      // The regular render-state hook polls pending jobs. Leave the original take selected and intact.
      const { render, detail } = projectKlingFinalRender(take, engine, quote, result);
      renderState.setRenders(current => current.some(entry => entry.jobId === result.jobId) ? current : [render, ...current]);
      window.dispatchEvent(new CustomEvent('jobs:status', { detail }));
      window.dispatchEvent(new Event('wallet:invalidate'));
      void app.mutateLatestJobs(undefined, { revalidate: true });
    },
  } : null;
  return { commands, dialog };
}
