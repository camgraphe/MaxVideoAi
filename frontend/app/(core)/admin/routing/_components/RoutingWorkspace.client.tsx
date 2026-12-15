'use client';

import { useEffect, useRef, useState } from 'react';
import type { InstalledRoute } from '../_lib/installed-routes';
import type { RoutingScenario } from '../_lib/routing-scenarios';
import type { RoutingTrafficSnapshot } from '../_lib/routing-traffic-types';
import dynamic from 'next/dynamic';
import { TrafficMap } from './TrafficMap.client';
import { EngineUsage } from './EngineUsage';

const RouteSimulator = dynamic(() => import('./RouteSimulator.client').then(module => module.RouteSimulator));
const refreshMs = 30_000;

function useObservedTraffic(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<RoutingTrafficSnapshot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'offline' | 'unauthorized'>('loading');

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let pending: AbortController | undefined;

    async function refresh() {
      clearTimeout(timer);
      if (disposed || document.hidden || pending) return;
      const controller = new AbortController();
      pending = controller;
      const deadline = setTimeout(() => controller.abort(), 12_000);
      let authorized = true;
      try {
        const response = await fetch('/api/admin/routing/traffic', { cache: 'no-store', signal: controller.signal });
        if (disposed) return;
        if (response.status === 401 || response.status === 403) {
          authorized = false;
          setSnapshot(null);
          setState('unauthorized');
          return;
        }
        if (!response.ok) throw new Error('Traffic unavailable');
        const data: RoutingTrafficSnapshot = await response.json();
        if (!disposed) {
          setSnapshot(data);
          setState('ready');
        }
      } catch {
        if (!disposed) setState('offline');
      } finally {
        clearTimeout(deadline);
        pending = undefined;
        if (!disposed && authorized && !document.hidden) timer = setTimeout(refresh, refreshMs);
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      clearTimeout(timer);
      pending?.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled]);
  return { snapshot, state };
}

export function RoutingWorkspace({ scenarios, routes, initialEngine, initialReplay }: {
  scenarios: RoutingScenario[];
  routes: InstalledRoute[];
  initialEngine?: string;
  initialReplay?: boolean;
}) {
  const [observing, setObserving] = useState(false);
  const [labOpen, setLabOpen] = useState(Boolean(initialEngine) && !initialReplay);
  const { snapshot, state } = useObservedTraffic(observing && !labOpen);
  const [inspection, setInspection] = useState({ id: '', revision: 0 });
  const switchView = useRef<HTMLDivElement>(null);
  function showLab(open:boolean) {
    setLabOpen(open);
    switchView.current?.focus({preventScroll:true});
    switchView.current?.scrollIntoView({block:'nearest'});
  }
  function inspect(id: string) {
    if (!scenarios.some(scenario => scenario.id === id)) return;
    setInspection(previous => ({ id, revision: previous.revision + 1 }));
    showLab(true);
  }

  return <div ref={switchView} tabIndex={-1} className="outline-none">
    {labOpen && <div className="ar-line mb-3">
      <span className="ar-note">Scénario local, sans achat ni envoi.</span>
      <button type="button" className="ad-button" onClick={()=>showLab(false)}>
        Retour à la carte
      </button>
    </div>}
    <div hidden={labOpen}>
      <TrafficMap scenarios={scenarios} routes={routes} observed={snapshot} initialReplay={initialReplay} initialReplayEngine={initialEngine}
        onObservedChange={setObserving} onInspectScenario={inspect} />
      {observing && state !== 'ready' && (
        <p role="status" className="mt-2 text-sm text-text-secondary">
          {state === 'loading' && 'Chargement des tentatives…'}
          {state === 'unauthorized' && 'Accès administrateur requis pour consulter les tentatives.'}
          {state === 'offline' && (snapshot ? 'Actualisation indisponible. Dernier relevé conservé.' : 'Activité indisponible. Nouvel essai toutes les 30 secondes tant que cet onglet est visible.')}
        </p>
      )}
    </div>
    {!labOpen && observing && snapshot?.engineUsage && (
      <EngineUsage engines={snapshot.engineUsage} sampledJobs={snapshot.sampledJobs} windowMinutes={snapshot.windowMinutes}
        truncated={snapshot.truncated} labels={new Map(scenarios.map(scenario => [scenario.engineId, scenario.engineLabel]))} />
    )}
    {labOpen && <RouteSimulator key={inspection.revision} scenarios={scenarios} routes={routes}
      initialEngine={initialEngine} initialProfile={inspection.id} />}
  </div>;
}
