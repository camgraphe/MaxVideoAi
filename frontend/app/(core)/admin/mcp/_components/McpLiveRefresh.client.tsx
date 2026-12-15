'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pause, Play, RefreshCw } from 'lucide-react';

const ADMIN_LIVE_SYNC_INTERVAL_MS = 30_000;

export function McpLiveRefresh() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [live,setLive] = useState(true);
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || isPending || document.querySelector('[aria-modal=true]')) return;
    startTransition(() => router.refresh());
  }, [isPending, router]);
  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(refresh, ADMIN_LIVE_SYNC_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [live,refresh]);

  return <div className="ar-tools">
    <button type="button" className="ad-button" aria-pressed={live} onClick={() => setLive(!live)}
      aria-label="Actualisation toutes les 30 secondes" title={live?'Suspendre l’actualisation':'Actualiser toutes les 30 secondes'}>
      {live ? <Pause size={13}/> : <Play size={13}/>}{live ? '30 s' : 'Pause'}
    </button>
    <button className="ad-icon" type="button" aria-label="Actualiser maintenant" title="Actualiser maintenant" disabled={isPending} onClick={refresh}>
      <RefreshCw size={15} className={isPending?'animate-spin':''}/>
    </button>
  </div>;
}
