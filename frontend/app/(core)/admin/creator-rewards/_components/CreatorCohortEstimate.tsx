import { useState } from 'react';
import { creditAmount, estimateFirstCreation, maximumNetworks } from '@/lib/creator-reward-estimate';
import type { CreatorRewardPolicy } from '@/lib/creator-rewards-contract';
import styles from './simulator.module.css';

export function CreatorCohortEstimate({ policy, views, networks }: {
  policy: CreatorRewardPolicy;
  views: number;
  networks: number;
}) {
  const [usedPercent, setUsedPercent] = useState<number | null>(null);
  const [providerPercent, setProviderPercent] = useState<number | null>(null);
  const [reviewMinutes, setReviewMinutes] = useState<number | null>(null);
  const award = estimateFirstCreation({ ...policy, budgetCents: policy.lifetimeCents }, networks, views);
  const requested = award.total * policy.admissions;
  const ceiling = Math.min(requested, policy.budgetCents);
  const numberOfReviews = Math.min(networks, maximumNetworks(policy)) * policy.admissions;
  const cost = usedPercent !== null && providerPercent !== null
    ? Math.round(ceiling * (usedPercent / 100) * (providerPercent / 100))
    : null;
  const hours = reviewMinutes === null ? null : numberOfReviews * reviewMinutes / 60;

  return (
    <details className={styles.settings}>
      <summary>Budget et charge de la cohorte</summary>
      <p>Chaque personne admise suit le scénario de première création ci-dessus.</p>
      {Number.isSafeInteger(requested) && Number.isSafeInteger(numberOfReviews) ? (
        <>
          <dl className={styles.cohort}>
            <div><dt>Crédits prévus avant plafond global</dt><dd>{creditAmount(requested)}</dd></div>
            <div><dt>Crédits émis au maximum</dt><dd>{creditAmount(ceiling)}</dd></div>
            <div><dt>Publications et reprises à contrôler</dt><dd>{numberOfReviews.toLocaleString('fr-FR')}</dd></div>
          </dl>
          {requested > ceiling && <p>L’enveloppe ne couvre pas toute la cohorte. L’ordre de validation détermine quelles attributions tiennent dans le budget.</p>}
          <div className={styles.inputs}>
            <label>
              Part des crédits qui seraient utilisés (%)
              <input type="number" min={0} max={100} step="any" onChange={(event) => {
                const input = event.currentTarget;
                setUsedPercent(input.value && input.validity.valid ? input.valueAsNumber : null);
              }} />
            </label>
            <label>
              Coût fournisseur pour 100 $ de crédits utilisés ($)
              <input type="number" min={0} step="any" onChange={(event) => {
                const input = event.currentTarget;
                setProviderPercent(input.value && input.validity.valid ? input.valueAsNumber : null);
              }} />
            </label>
            <label>
              Minutes de contrôle manuel par publication
              <input type="number" min={0} step="any" onChange={(event) => {
                const input = event.currentTarget;
                setReviewMinutes(input.value && input.validity.valid ? input.valueAsNumber : null);
              }} />
            </label>
          </div>
          <dl className={styles.cohort} aria-live="polite">
            <div><dt>Coût fournisseur estimé</dt><dd>{cost !== null && Number.isSafeInteger(cost) ? creditAmount(cost) : 'À renseigner'}</dd></div>
            <div><dt>Temps de contrôle estimé</dt><dd>{hours !== null && Number.isFinite(hours) ? hours.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' h' : 'À renseigner'}</dd></div>
          </dl>
        </>
      ) : <p>Ce scénario dépasse la précision de calcul disponible.</p>}
    </details>
  );
}
