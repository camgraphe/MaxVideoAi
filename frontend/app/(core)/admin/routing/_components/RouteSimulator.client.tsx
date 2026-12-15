'use client';

import { useState } from 'react';
import {
  ChevronDown,
  CircleDollarSign,
  FlaskConical,
  GitFork,
  Network,
  SlidersHorizontal,
  Waypoints,
} from 'lucide-react';
import {
  PROVIDER_LABELS,
  rankQuotedOffers,
  type PurchaseStrategy,
} from '@/lib/video-purchase-decision';
import type { RoutingScenario } from '../_lib/routing-scenarios';
import type { InstalledRoute } from '../_lib/installed-routes';
import {
  dollars,
  offerAccessLabel,
  presetConditions,
  presets,
  routingStrategies,
  responseLabels,
  routeFrames,
  type Conditions,
  type Preset,
  type Response,
} from '../_lib/route-playback';
import { RouteGraph } from './RouteGraph.client';
import { ProviderMap } from './ProviderMap.client';
import s from './routing.module.css';

export function RouteSimulator({
  scenarios,
  routes,
  initialEngine,
  initialProfile,
}: {
  scenarios: RoutingScenario[];
  routes: InstalledRoute[];
  initialEngine?: string;
  initialProfile?: string;
}) {
  const [view, setView] = useState<'simulation' | 'map'>('simulation');
  const [profile, setProfile] = useState(
    () => (scenarios.find((s) => s.id === initialProfile) ?? scenarios.find((s) => s.engineId === initialEngine) ?? scenarios[0]).id
  );
  const [cap, setCap] = useState('');
  const [policyOverride, setPolicyOverride] = useState<PurchaseStrategy | null>(null);
  const [presetOverride, setPreset] = useState<Preset | null>(null);
  const [fundedPacks, setFundedPacks] = useState<string[]>([]);
  const [installedOnly, setInstalledOnly] = useState(false);
  const [custom, setCustom] = useState<Conditions | null>(null);
  const scenario = scenarios.find((item) => item.id === profile) ?? scenarios[0];
  const standby = routes.filter((r) => r.standbyReason && scenario.candidates.some((c) => c.provider === r.provider));
  const fundingExclusion = Object.fromEntries(
    standby.filter((r) => !fundedPacks.includes(r.provider)).map((r) => [r.provider, r.standbyReason!])
  );
  const installedProviders = new Set<string>(routes.map(r => r.provider));
  const catalogCandidates = scenario.candidates.filter(c => c.simulationOnly || !installedProviders.has(c.provider));
  const inputExamples = scenario.inputExamples.filter(example => !installedOnly || !catalogCandidates.some(c => c.provider === example.provider));
  const exclusions = {
    ...(installedOnly ? Object.fromEntries(catalogCandidates.map(c => [c.provider, 'Exclu de la comparaison des fournisseurs installés'])) : {}),
    ...fundingExclusion,
  };
  const strategy = policyOverride ?? scenario.strategy;
  const engines = new Map(scenarios.map((item) => [item.engineId, item.engineLabel]));
  function selectProfile(id: string) {
    setProfile(id);
    setCap('');
    setFundedPacks([]);
    setPreset(null);
    setCustom(null);
    setPolicyOverride(null);
  }
  const ceilingMicros =
    cap === '' ? scenario.ceiling : Math.min(scenario.ceiling, Math.floor(Number(cap) * 1e6));
  const eligible = rankQuotedOffers(scenario.candidates, { ceilingMicros, strategy, unavailable: exclusions });
  const preset = presetOverride ?? (standby.length || eligible.order.length < 2 ? 'best' : 'fallback');
  const conditions = custom ?? presetConditions(preset, eligible.order);
  const unavailable = Object.fromEntries(
    Object.entries(conditions)
      .filter(([, state]) => state === 'offline')
      .map(([key]) => [key, 'Indisponible avant l’envoi'])
  );
  const decision = rankQuotedOffers(scenario.candidates, {
    ceilingMicros, strategy, unavailable: { ...unavailable, ...exclusions },
  });
  const frames = routeFrames(decision, conditions);
  const runKey = JSON.stringify([profile, ceilingMicros, strategy, conditions, exclusions]);
  const simulation = view === 'simulation';

  return (
    <section className={s.console} aria-label="Explorateur des scénarios vidéo">
      <header className={s.header}>
        <div className={s.heading}>
          <span className={s.brandIcon}>
            <Waypoints size={25} />
          </span>
          <div>
            <h2>{simulation ? 'Simulateur' : 'Connexions'}</h2>
            <p>
              {simulation
                ? 'Suivez une demande vidéo parmi les offres concurrentes.'
                : 'Consultez les options configurées pour chaque modèle.'}
            </p>
          </div>
        </div>
        <div className={s.viewSwitch} aria-label="Vue du simulateur">
          <button aria-pressed={simulation} onClick={() => setView('simulation')}>
            <GitFork size={14} /> Scénario
          </button>
          <button aria-pressed={!simulation} onClick={() => setView('map')}>
            <Network size={15} /> Connexions
          </button>
        </div>
      </header>
      {simulation ? (
        <>
          <div className={s.strip}>
            <span className={s.sandbox}>
              <FlaskConical size={13} /> Simulation uniquement
            </span>
            <span className={s.scenario}>
              <select
                aria-label="Modèle"
                value={scenario.engineId}
                onChange={(e) => {
                  const first = scenarios.find((item) => item.engineId === e.target.value);
                  if (first) selectProfile(first.id);
                }}
              >
                {Array.from(engines, ([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </span>
            <span className={s.scenario}>
              <select
                aria-label={scenario.engineLabel + ' scénario'}
                value={profile}
                onChange={(e) => selectProfile(e.target.value)}
              >
                {scenarios
                  .filter((item) => item.engineId === scenario.engineId)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
              </select>
              <ChevronDown size={13} />
            </span>
            <span className={s.scenario}>
              <select
                aria-label="Règle de sélection"
                value={strategy}
                onChange={(e) => {
                  setPolicyOverride(e.target.value as PurchaseStrategy);
                  setCustom(null);
                }}
              >
                {Object.entries(routingStrategies).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </span>
            <span className={s.settings}>{scenario.settings}</span>
          </div>
          {catalogCandidates.length > 0 && <div className={s.funding}>
            <label>
              <input type="checkbox" checked={installedOnly} onChange={event => {
                setInstalledOnly(event.target.checked);
                setCustom(null);
              }} />
              Comparer uniquement les fournisseurs installés
            </label>
          </div>}
          <p className={s.funding}>{decision.order.length
            ? 'Premier choix · ' + PROVIDER_LABELS[decision.order[0]] + (decision.order.length > 1
              ? '. Après un refus confirmé · ' + decision.order.slice(1).map(key => PROVIDER_LABELS[key]).join(' → ') + '.'
              : '. Aucun relais éligible sous ce plafond.')
            : 'Aucun fournisseur éligible sous le plafond d’achat.'}</p>
          {scenario.priceAssumption && <div className={s.funding}>{scenario.priceAssumption}</div>}
          {standby.map((route) => (
            <div className={s.funding} key={route.provider}>
              <span>{route.standbyReason}</span>
              <label>
                <input
                  type="checkbox"
                  aria-label={'Simuler un forfait crédité pour ' + PROVIDER_LABELS[route.provider]}
                  checked={fundedPacks.includes(route.provider)}
                  onChange={(e) => {
                    setFundedPacks(e.target.checked
                      ? [...fundedPacks, route.provider]
                      : fundedPacks.filter((provider) => provider !== route.provider));
                    setCustom(null);
                  }}
                />
                Simuler un forfait crédité
              </label>
            </div>
          ))}
          <RouteGraph key={runKey} frames={frames} scenario={scenario} decision={decision} />
          <div className={s.experiments}>
            <span>Simuler</span>
            <div>
              {(Object.keys(presets) as Preset[]).map((id) => (
                <button
                  key={id}
                  aria-pressed={custom === null && id === preset}
                  onClick={() => {
                    setCustom(null);
                    setPreset(id);
                  }}
                >
                  {id === 'best' && strategy === 'preserve-fallback' ? 'Tous acceptent' : presets[id]}
                </button>
              ))}
            </div>
          </div>
          <details className={s.details}>
            <summary>
              <SlidersHorizontal size={15} /> Paramètres du scénario <ChevronDown size={15} />
            </summary>
            <div className={s.fields}>
              <label>
                <span>
                  <CircleDollarSign size={13} />
                  Plafond d’achat (USD)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.00001"
                  max={scenario.ceiling / 1e6}
                  placeholder={String(scenario.ceiling / 1e6)}
                  value={cap}
                  onChange={(e) => setCap(e.target.value)}
                />
                <small>Plafond appliqué {dollars(ceilingMicros)}</small>
              </label>
              {decision.candidates.map((row) => (
                <label key={row.provider}>
                  <span>{PROVIDER_LABELS[row.provider]}</span>
                  <select
                    aria-label={PROVIDER_LABELS[row.provider] + ' réponse'}
                    disabled={Boolean(exclusions[row.provider])}
                    value={exclusions[row.provider] ? 'offline' : conditions[row.provider] ?? 'accepted'}
                    onChange={(e) => setCustom({ ...conditions, [row.provider]: e.target.value as Response })}
                  >
                    {Object.entries(responseLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <small>{[row.excluded ?? row.tariff, offerAccessLabel(row, installedProviders.has(row.provider))].filter(Boolean).join(' · ')}</small>
                  {row.sourceUrl && <a className="text-xs underline" target="_blank" rel="noreferrer" href={row.sourceUrl}>Tarif public ↗</a>}
                </label>
              ))}
            </div>
          </details>
          {inputExamples.length > 0 && <details className={s.details}>
            <summary>Comparer les paramètres API <ChevronDown size={15} /></summary>
            <p className="px-3 text-sm">Exemples de prompt et de médias pour ce scénario.</p>
            <div className="grid gap-3 p-3 lg:grid-cols-2">
              {inputExamples.map(({ provider, input }) => <div className="min-w-0" key={provider}>
                <strong>{PROVIDER_LABELS[provider]}{catalogCandidates.some(c => c.provider === provider) && ' · Simulation uniquement'}</strong>
                <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(input, null, 2)}</pre>
              </div>)}
            </div>
          </details>}
        </>
      ) : (
        <ProviderMap routes={routes} />
      )}
    </section>
  );
}
