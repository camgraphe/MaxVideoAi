'use client';

import { useState } from 'react';
import { CreatorCreditModels } from '@/components/creator-rewards/CreatorCreditModels';
import {
  CREATOR_REWARD_POLICY,
  getCreatorViewBonus,
  type CreatorRewardPolicy,
} from '@/lib/creator-rewards-contract';
import catalog from '@/config/creator-reward-policies.json';
import { CreatorCohortEstimate } from './CreatorCohortEstimate';
import styles from './simulator.module.css';

const money = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'USD' });

const amounts = [
  ['welcomeCents', 'À l’admission'],
  ['originalCents', 'Par création originale'],
  ['crosspostCents', 'Par republication'],
  ['lifetimeCents', 'Plafond par créateur'],
] as const;

const periods = [
  ['welcomeDays', 'Validité des crédits de bienvenue (jours)'],
  ['rewardDays', 'Validité des crédits de publication et de vues (jours)'],
  ['observationDays', 'Fenêtre de relevé depuis le dépôt original (jours)'],
] as const;

function policyError(policy: CreatorRewardPolicy): string | null {
  const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
  if (![policy.admissions, ...periods.map(([key]) => policy[key])].every(positive)) {
    return 'Les places et les durées doivent être des nombres entiers positifs représentables exactement.';
  }
  if (!Number.isSafeInteger(policy.monthlyPostLimit) || policy.monthlyPostLimit < 0)
    return 'Le nombre de publications récompensées par mois doit être un nombre entier positif ou nul.';
  if (![policy.budgetCents, policy.lifetimeCents].every(positive)) {
    return 'L’enveloppe totale et le plafond par créateur doivent être supérieurs à zéro, en centimes entiers.';
  }
  if (
    ![policy.welcomeCents, policy.originalCents, policy.crosspostCents].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  ) {
    return 'Chaque attribution doit correspondre à un montant positif ou nul, en centimes entiers.';
  }
  if (policy.welcomeCents > policy.lifetimeCents) return 'La bienvenue dépasse le plafond par créateur.';
  if (policy.admissions * policy.welcomeCents > policy.budgetCents) {
    return 'L’enveloppe totale doit couvrir la bienvenue pour toutes les places.';
  }
  if (
    !policy.viewTiers.length ||
    !policy.viewTiers.every(
      (tier, i, all) =>
        positive(tier.minViews) &&
        positive(tier.bonusCents) &&
        (i === 0 || (tier.minViews > all[i - 1].minViews && tier.bonusCents > all[i - 1].bonusCents)),
    )
  )
    return 'Chaque palier doit augmenter les vues et le bonus. Utilise des vues entières et des montants en centimes entiers.';
  return null;
}

type NumericFieldProps = {
  label: string;
  initial: number;
  onEdit: (value: number) => void;
  dollars?: boolean;
  min?: number;
};

function NumericField({ label, initial, onEdit, dollars = false, min = 0 }: NumericFieldProps) {
  return (
    <label>
      {label}
      <input
        type="number"
        required
        min={min}
        step={dollars ? '0.01' : '1'}
        defaultValue={dollars ? initial / 100 : initial}
        onChange={(event) => {
          const input = event.currentTarget;
          const value = input.valueAsNumber;
          const units = dollars ? Math.round(value * 100) : value;
          const exact = !dollars || units / 100 === value;
          onEdit(input.validity.valid && exact && Number.isSafeInteger(units) ? units : NaN);
        }}
      />
    </label>
  );
}

export function CreatorPolicySimulator() {
  const [policy, setPolicy] = useState(CREATOR_REWARD_POLICY);
  const [reset, setReset] = useState(0);
  const [views, setViews] = useState(10400);
  const [reposts, setReposts] = useState(Math.max(0, Math.min(1, CREATOR_REWARD_POLICY.eligiblePlatforms.length - 1)));
  const maxReposts = Math.max(0, policy.eligiblePlatforms.length - 1);
  const error = policyError(policy);
  const bonus = getCreatorViewBonus(policy, views);
  const publishing = policy.originalCents + policy.crosspostCents * reposts;
  const total = policy.welcomeCents + publishing + bonus;
  const validScenario = !error && Number.isSafeInteger(views) && views >= 0 && Number.isSafeInteger(total);

  function exportCandidate() {
    if (error) return;
    const version = catalog.activeVersion + '-revision';
    let candidate = version;
    let suffix = 2;
    while (Object.hasOwn(catalog.versions, candidate)) candidate = version + '-' + suffix++;
    const draft = { ...policy, version: candidate };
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
  function changeTier(index: number, patch: Partial<CreatorRewardPolicy['viewTiers'][number]>) {
    setPolicy((current) => ({
      ...current,
      viewTiers: current.viewTiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)),
    }));
  }
  return (
    <section className={styles.simulator} aria-labelledby="creator-policy-title">
      <h2 id="creator-policy-title">Simuler un barème</h2>
      <p>
        Pars du barème {CREATOR_REWARD_POLICY.version}. Les modifications restent dans ce simulateur jusqu’à
        l’intégration du fichier exporté.
      </p>
      <div key={reset}>
        <div className={styles.inputs}>
          {amounts.map(([key, label]) => (
            <NumericField
              key={key}
              label={label + ' ($)'}
              dollars
              initial={CREATOR_REWARD_POLICY[key]}
              onEdit={(value) => setPolicy((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </div>
        <details className={styles.settings}>
          <summary>Paramètres du pilote</summary>
          <div className={styles.inputs}>
            <NumericField
              label="Places dans le pilote"
              min={1}
              initial={CREATOR_REWARD_POLICY.admissions}
              onEdit={(admissions) => setPolicy((current) => ({ ...current, admissions }))}
            />
            <NumericField
              label="Publications récompensées par créateur et par mois"
              initial={CREATOR_REWARD_POLICY.monthlyPostLimit}
              onEdit={(monthlyPostLimit) => setPolicy((current) => ({ ...current, monthlyPostLimit }))}
            />
            <NumericField
              label="Enveloppe totale ($)"
              dollars
              min={0.01}
              initial={CREATOR_REWARD_POLICY.budgetCents}
              onEdit={(budgetCents) => setPolicy((current) => ({ ...current, budgetCents }))}
            />
            {periods.map(([key, label]) => (
              <NumericField
                key={key}
                label={label}
                min={1}
                initial={CREATOR_REWARD_POLICY[key]}
                onEdit={(value) => setPolicy((current) => ({ ...current, [key]: value }))}
              />
            ))}
          </div>
          <h3 className={styles.modelsTitle}>Modèles et résolutions actuellement autorisés</h3>
          <CreatorCreditModels />
        </details>
        <fieldset>
          <legend>Paliers de vues organiques</legend>
          {policy.viewTiers.map((_, index) => (
            <div className={styles.tier} key={index}>
              <NumericField
                label={`Vues du palier ${index + 1}`}
                min={1}
                initial={CREATOR_REWARD_POLICY.viewTiers[index].minViews}
                onEdit={(minViews) => changeTier(index, { minViews })}
              />
              <NumericField
                label={`Bonus du palier ${index + 1} ($)`}
                dollars
                min={0.01}
                initial={CREATOR_REWARD_POLICY.viewTiers[index].bonusCents}
                onEdit={(bonusCents) => changeTier(index, { bonusCents })}
              />
            </div>
          ))}
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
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
              step="1"
              defaultValue={10400}
              onChange={(e) => setViews(e.currentTarget.valueAsNumber)}
            />
          </label>
        </div>
        {validScenario && (
          <p aria-live="polite">
            Bienvenue {money(policy.welcomeCents)} + publications {money(publishing)} + palier {money(bonus)}{' '}
            = <strong>{money(total)}</strong> de crédits avant plafond.
            {reposts + 1 > policy.monthlyPostLimit &&
              ' Cet exemple dépasse le nombre de publications récompensables pour le mois de dépôt.'}
            {total > policy.lifetimeCents &&
              ' Ce scénario dépasse le plafond du créateur. Un versement qui le dépasserait est bloqué.'}
            {total > policy.budgetCents && ' Ce scénario dépasse l’enveloppe totale du pilote.'}
          </p>
        )}
      </fieldset>
      {!error && (
        <p>
          {policy.admissions} places · {money(policy.lifetimeCents)} maximum par créateur ·{' '}
          <strong>{money(policy.budgetCents)}</strong> de crédits pour l’ensemble du pilote.
        </p>
      )}
      {validScenario && <CreatorCohortEstimate policy={policy} views={views} networks={1 + reposts} />}
      <button type="button" disabled={Boolean(error)} onClick={exportCandidate}>
        Exporter le barème proposé
      </button>
      <button
        type="button"
        onClick={() => {
          setPolicy(CREATOR_REWARD_POLICY);
          setReset((r) => r + 1);
        }}
      >
        Rétablir le barème du pilote
      </button>
    </section>
  );
}
