'use client';

import { useState } from 'react';
import { CREATOR_REWARD_POLICY, getCreatorViewBonus } from '@/lib/creator-rewards-contract';
import catalog from '@/config/creator-reward-policies.json';
import styles from './simulator.module.css';

const money = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'USD' });
const amounts = [
  ['welcomeCents', 'À l’admission'],
  ['originalCents', 'Par création originale'],
  ['crosspostCents', 'Par republication'],
  ['lifetimeCents', 'Plafond par créateur'],
] as const;

export function CreatorPolicySimulator() {
  const [policy, setPolicy] = useState(CREATOR_REWARD_POLICY);
  const [views, setViews] = useState(10400);
  const [reposts, setReposts] = useState(1);
  const maxReposts = policy.eligiblePlatforms.length - 1;
  const validTiers = policy.viewTiers.every(
    (tier, i, all) =>
      tier.minViews > 0 &&
      tier.bonusCents > 0 &&
      (i === 0 || (tier.minViews > all[i - 1].minViews && tier.bonusCents > all[i - 1].bonusCents)),
  );
  const bonus = validTiers ? getCreatorViewBonus(policy, views) : 0;
  const publishing = policy.originalCents + policy.crosspostCents * reposts;
  const total = policy.welcomeCents + publishing + bonus;
  const version = catalog.activeVersion + '-revision';
  function exportCandidate() {
    // Produce a separate candidate version so earlier commitments can still resolve their policy.
    let candidate = version;
    let suffix = 2;
    while (Object.hasOwn(catalog.versions, candidate)) candidate = version + '-' + suffix++;
    const draft = { ...policy, version: candidate, budgetCents: policy.admissions * policy.lifetimeCents };
    const blob = new Blob(
      [
        JSON.stringify(
          { activeVersion: candidate, versions: { ...catalog.versions, [candidate]: draft } },
          null,
          2,
        ) + '\n',
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'creator-reward-policies.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className={styles.simulator} aria-labelledby="creator-policy-title">
      <h2 id="creator-policy-title">Simuler un barème</h2>
      <p>
        Pars du barème {CREATOR_REWARD_POLICY.version}. Les modifications restent dans ce simulateur jusqu’à
        l’intégration du fichier exporté.
      </p>
      <div className={styles.inputs}>
        {amounts.map(([key, label]) => (
          <label key={key}>
            {label} ($)
            <input
              type="number"
              min="0"
              max="1000"
              step="0.01"
              value={policy[key] / 100}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  [key]: Math.round(100 * Math.max(0, Math.min(1000, Number(e.target.value)))),
                })
              }
            />
          </label>
        ))}
      </div>
      <fieldset>
        <legend>Paliers de vues organiques</legend>
        {policy.viewTiers.map((tier, index) => (
          <div className={styles.tier} key={index}>
            <label>
              Vues du palier {index + 1}
              <input
                type="number"
                min="1"
                step="1"
                value={tier.minViews}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    viewTiers: policy.viewTiers.map((v, i) =>
                      i === index ? { ...v, minViews: Math.max(0, Math.floor(Number(e.target.value))) } : v,
                    ),
                  })
                }
              />
            </label>
            <label>
              Bonus total ($)
              <input
                type="number"
                min="0"
                step="0.01"
                value={tier.bonusCents / 100}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    viewTiers: policy.viewTiers.map((v, i) =>
                      i === index
                        ? { ...v, bonusCents: Math.round(100 * Math.max(0, Number(e.target.value))) }
                        : v,
                    ),
                  })
                }
              />
            </label>
          </div>
        ))}
        {!validTiers && <p role="alert">Chaque palier doit augmenter le nombre de vues et le bonus.</p>}
      </fieldset>
      <fieldset>
        <legend>Exemple pour une première création</legend>
        <div className={styles.inputs}>
          <label>
            Autres réseaux éligibles
            <select value={reposts} onChange={(e) => setReposts(Number(e.target.value))}>
              {Array.from({ length: maxReposts + 1 }, (_, n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Meilleur relevé organique sur un seul post
            <input
              type="number"
              min="0"
              step="100"
              value={views}
              onChange={(e) => setViews(Math.max(0, Math.floor(Number(e.target.value))))}
            />
          </label>
        </div>
        {validTiers && (
          <p aria-live="polite">
            Bienvenue {money(policy.welcomeCents)} + publications {money(publishing)} + palier {money(bonus)}{' '}
            = <strong>{money(total)}</strong> de crédits avant plafond.
            {total > policy.lifetimeCents &&
              ' Ce scénario dépasse le plafond du créateur. Un versement qui le dépasserait est bloqué.'}
          </p>
        )}
      </fieldset>
      <p>
        Enveloppe maximale pour {policy.admissions} personnes à {money(policy.lifetimeCents)} chacune{' '}
        <strong>{money(policy.admissions * policy.lifetimeCents)}</strong> de crédits.
      </p>
      <button
        type="button"
        disabled={!validTiers || policy.lifetimeCents < policy.welcomeCents}
        onClick={exportCandidate}
      >
        Exporter le barème proposé
      </button>
      <button type="button" onClick={() => setPolicy(CREATOR_REWARD_POLICY)}>
        Rétablir les montants du pilote
      </button>
    </section>
  );
}
