'use client';

import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import { useState, type CSSProperties } from 'react';
import { SlidersHorizontal, Minus, Plus } from 'lucide-react';
import type { CreatorRewardPolicy } from '@/lib/creator-rewards-contract';
import { creditAmount, estimateFirstCreation, maximumNetworks } from '../_lib/program-estimate';
import s from './program.module.css';

export function CreatorRewardEstimate({ policy }: { policy: CreatorRewardPolicy }) {
  const ready = useCreatorControlsReady();
  const max = maximumNetworks(policy);
  const [networks, setNetworks] = useState(max > 0 ? 1 : 0);
  const [views, setViews] = useState(0);
  const estimate = estimateFirstCreation(policy, networks, views);
  const tiers = [{ minViews: 0, bonusCents: 0 }, ...policy.viewTiers];
  const largestBonus = Math.max(1, ...tiers.map(tier => tier.bonusCents));
  const lines = [
    ['Bienvenue', estimate.welcome],
    ['Original', estimate.original],
    ['Republications', estimate.reposts],
    ['Bonus de vues', estimate.bonus],
  ] as const;

  return (
    <section className={s.simulator} id="recompenses" aria-labelledby="titre-simulateur">
      <div className={s.simHead}>
        <span className={s.toolIcon}><SlidersHorizontal size={19} aria-hidden="true" /></span>
        <h2 id="titre-simulateur">Simule tes crédits</h2>
      </div>
      <div className={s.quote}>
        <span>en crédits de génération</span>
        <output aria-label="Estimation en crédits créateurs" aria-live="polite" aria-atomic="true">
          <span key={estimate.total} className={s.total}>{creditAmount(estimate.total)}</span>
        </output>
      </div>
      <div className={s.controls}>
        <fieldset className={s.reachControl} disabled={!ready || max === 0}>
          <legend>Vues organiques vérifiées</legend>
          <div className={s.tiers}>
            {tiers.map(({ minViews: value, bonusCents }) => (
              <label className={s.tier} key={value} style={{ '--bar-height': (5 + 95 * bonusCents / largestBonus) + '%' } as CSSProperties}>
                <input type="radio" name="creator-estimate-views" checked={views === value}
                  onChange={() => setViews(value)} value={value}
                  aria-label={value.toLocaleString('fr-FR') + ' vues organiques'} aria-describedby={`bonus-palier-${value}`} />
                <span className={s.tierBar} aria-hidden="true"><i /></span>
                <span className={s.tierValue}>{value.toLocaleString('fr-FR')}</span>
                <small id={`bonus-palier-${value}`} className={s.tierReward}>{bonusCents > 0 ? '+' : ''}{creditAmount(bonusCents)}<span className="sr-only"> de bonus</span></small>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={s.networkRow}>
          <div>
            <strong>Réseaux de publication</strong>
            <small>{networks === 0 ? 'Publications suspendues' : networks === 1 ? 'L’original sur un réseau' : `L’original + ${networks - 1} republication${networks > 2 ? 's' : ''}`}</small>
          </div>
          <div className={s.stepper} role="group" aria-label="Réseaux de publication">
            <button type="button" disabled={!ready || networks <= 1} onClick={() => setNetworks(value => value - 1)} aria-label="Retirer un réseau">
              <Minus size={16} aria-hidden="true" />
            </button>
            <span aria-live="polite">{networks}</span>
            <button type="button" disabled={!ready || networks >= max} onClick={() => setNetworks(value => value + 1)} aria-label="Ajouter un réseau">
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <dl className={s.breakdown}>
        {lines.map(([label, amount]) => (
          <div key={label}><dt>{label}</dt><dd>{creditAmount(amount)}</dd></div>
        ))}
      </dl>
      <p className={s.simNote}>
        {max === 0 ? 'Les récompenses de publication sont suspendues. ' : ''}
        {estimate.capped ? 'Au moins une attribution dépasse le plafond du pilote. ' : ''}
        Bienvenue comprise. Estimation pour ta première création, sous réserve de vérification et de budget disponible.
      </p>
    </section>
  );
}
