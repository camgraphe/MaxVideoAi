import { useCallback, useLayoutEffect, useState } from 'react';
import type { LocalRender } from '../_lib/render-persistence';
import { readCreateFailure, type CreateFailure } from '../_lib/workspace-create-recovery';

type Session = { owner: string | null; localKey: string | null; failure: CreateFailure | null };

/** Follow only the latest launch from this editor. Never restore a recovery prompt from history. */
export function useWorkspaceCreateFailure(owner: string | null, renders: LocalRender[], clearPreview?: () => void) {
  const [session, setSession] = useState<Session>({ owner, localKey: null, failure: null });
  const onRenderStarted = useCallback((render: LocalRender) => {
    clearPreview?.();
    setSession(previous => ({
      // Track a changed quantity until acceptance, but never seed recovery from one failed sibling.
      owner, localKey: render.localKey,
      // A request rejection (e.g. stale tariff) must not remove the confirmation step.
      failure: previous.owner === owner ? previous.failure : null,
    }));
    return (error: unknown) => {
      const confirmed = error instanceof Error && 'rejectedBeforeWalletReservation' in error &&
        error.rejectedBeforeWalletReservation === true;
      setSession(previous => previous.owner === owner && previous.localKey === render.localKey ? {
        ...previous, failure: { jobId: render.localKey, code: null, settled: confirmed,
          ...(confirmed ? { beforeReservation: true as const } : { requestUnconfirmed: true as const }) },
      } : previous);
    };
  }, [clearPreview, owner]);

  const current = owner && owner === session.owner ? session.localKey : null;
  const render = current ? renders.find(item => item.localKey === current) : undefined;
  // Keep the last confirmed reason if its short-lived gallery card disappears.
  useLayoutEffect(() => {
    if (session.owner !== owner) {
      setSession({ owner, localKey: null, failure: null });
      return;
    }
    if (!render?.jobId || render.jobId === render.localKey || render.id !== render.jobId) return;
    const failure = readCreateFailure(current, render);
    if (session.failure?.jobId !== failure?.jobId || session.failure?.code !== failure?.code ||
      session.failure?.settled !== failure?.settled || session.failure?.paidWallet !== failure?.paidWallet) setSession({ ...session, failure });
  }, [current, owner, render, session]);

  const failure = owner && owner === session.owner ? session.failure : null;
  return { onRenderStarted, failure, submitting: Boolean(failure && render && !render.jobId) };
}
