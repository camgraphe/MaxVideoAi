import Link from 'next/link';
import { CREATOR_REWARD_POLICY as policy } from '@/lib/creator-rewards-contract';
import { platformNames } from '../_lib/gallery';
import styles from '../creators.module.css';

const usd = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0 }) + ' $';

export function CreatorProgram() {
  const example = policy.viewTiers[Math.min(1, policy.viewTiers.length - 1)];
  const [firstNetwork, secondNetwork] = policy.eligiblePlatforms.map((p) => platformNames[p]);
  const exampleTotal = policy.originalCents + (secondNetwork ? policy.crosspostCents : 0) + example.bonusCents;
  const withWelcome = exampleTotal + policy.welcomeCents;
  return (
    <>
      <header className={styles.pageHead}>
        <h1 className={styles.pageTitle}>
          Des crédits pour
          <br />
          <em>tes prochains plans.</em>
        </h1>
        <p className={styles.lead}>
          Le pilote accueille {policy.admissions} créateurs. Une fois admis, tu peux obtenir des crédits de
          génération pour Seedance 2.0 Mini et Fast. Les réseaux participants sont{' '}
          {policy.eligiblePlatforms.map((p) => platformNames[p]).join(', ')}.
        </p>
        <div className={styles.actions}>
          <Link href="?vue=credits" className={styles.cta}>
            Demander une place
          </Link>
          <Link href="?vue=relier" className={styles.inlineLink}>
            Relier un post
          </Link>
        </div>
      </header>
      <div className={styles.cols}>
        <section className={styles.panel}>
          <h2>Comment les gagner</h2>
          <div className={styles.rule}>
            <strong>{usd(policy.welcomeCents)}</strong>
            <p>À ton admission par l’équipe. Utilisables pendant {policy.welcomeDays} jours.</p>
          </div>
          <div className={styles.rule}>
            <strong>{usd(policy.originalCents)}</strong>
            <p>Pour la première publication validée d’une création originale.</p>
          </div>
          {secondNetwork && (
            <div className={styles.rule}>
              <strong>{usd(policy.crosspostCents)}</strong>
              <p>
                Pour cette même création sur chaque autre réseau éligible. Sélectionne l’original quand tu
                déposes le nouveau lien.
              </p>
            </div>
          )}
          <h2 className={styles.ruleHeading}>Le bonus de vues</h2>
          <p>
            Pour chaque création, l’équipe retient le meilleur relevé de vues organiques vérifiées sur un seul
            post. Tu peux demander un nouveau relevé dans les {policy.observationDays} jours suivant le dépôt
            de la création originale. Quand tu franchis un palier supérieur, tu reçois le complément.
          </p>
          {policy.viewTiers.map((tier) => (
            <div key={tier.minViews} className={styles.rule}>
              <strong>{usd(tier.bonusCents)}</strong>
              <p>de bonus total à {tier.minViews.toLocaleString('fr-FR')} vues organiques</p>
            </div>
          ))}
          {withWelcome <= Math.min(policy.lifetimeCents, policy.budgetCents) && (
            <p className={styles.notice}>
              Tu publies ta première création sur {firstNetwork}
              {secondNetwork ? `, puis tu la reprends sur ${secondNetwork}` : ''}. Si la publication sur{' '}
              {secondNetwork || firstNetwork} atteint {example.minViews.toLocaleString('fr-FR')} vues
              organiques vérifiées, cette création rapporte {usd(exampleTotal)}. Avec la bienvenue, ton
              total atteint {usd(withWelcome)}.
            </p>
          )}
          <p>
            Chaque attribution de publication ou de vues expire après {policy.rewardDays} jours. Le pilote
            prévoit un plafond de {usd(policy.lifetimeCents)} par créateur et une enveloppe de{' '}
            {usd(policy.budgetCents)} au total. Un montant qui dépasse le solde de cette enveloppe ou ton
            plafond ne peut être attribué.
          </p>
        </section>
        <section className={styles.panel}>
          <h2>Relier ta publication</h2>
          <ol className={styles.steps}>
            <li>
              Récupère ton lien personnel dans ton espace. Pour participer au pilote, indique clairement
              l’avantage en crédits, utilise la déclaration commerciale du réseau et place ton lien dans le
              post ou dans la bio vers laquelle tu renvoies.
            </li>
            <li>
              Dépose le lien original et précise où l’on voit ou entend MaxVideoAI. Un tuto, un montage ou un
              avis critique peut figurer dans la galerie.
            </li>
            <li>
              L’équipe contrôle le compte auteur et relève les vues datées. Fournis les statistiques
              organiques de la publication pour le bonus.
            </li>
          </ol>
          <p className={styles.notice}>
            X participe à la galerie à titre volontaire. Les publications et interactions sur X ne donnent pas
            droit aux crédits.
          </p>
        </section>
      </div>
    </>
  );
}
