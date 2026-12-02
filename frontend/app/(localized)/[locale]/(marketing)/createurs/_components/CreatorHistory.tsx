import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarClock, ChevronDown, History, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { CreatorCreditModels } from '@/components/creator-rewards/CreatorCreditModels';
import { CREATOR_CREDIT_MODELS } from '@/lib/creator-credit-engines';
import { CreatorInspectionFacts } from '@/components/creator-rewards/CreatorInspectionFacts';
import {
  type CreatorRewardPolicy,
  type CreatorAction,
  type CreatorClaim,
  type CreatorLot,
} from '@/lib/creator-rewards-contract';
import { formatDate, platformNames } from '../_lib/gallery';
import styles from '../creators.module.css';
import space from './espace.module.css';

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });
const statusName = {
  submitted: 'En vérification',
  approved: 'Publié',
  rejected: 'Refusé',
  withdrawn: 'Retiré',
};
const kindName = {
  welcome: 'Bienvenue',
  publication: 'Création originale',
  crosspost: 'Publication sur un autre réseau',
  bonus: 'Vues organiques',
};
type ActionHandler = (action: CreatorAction, message: string) => Promise<boolean>;

export function WalletLots({ lots }: { lots: CreatorLot[] }) {
  const available = lots.reduce((sum, lot) => sum + lot.remainingCents, 0);
  const byExpiry = [...lots].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
  const next = byExpiry.find((lot) => lot.remainingCents > 0);
  return (
    <section className={`${styles.panel} ${space.wallet}`}>
      <div className={space.sectionTitle}>
        <span className={space.icon}>
          <WalletCards size={20} aria-hidden="true" />
        </span>
        <h2>Mes crédits créateurs</h2>
      </div>
      <div className={space.balance}>{money.format(available / 100)}</div>
      {next && (
        <div className={space.expiry}>
          <CalendarClock size={17} aria-hidden="true" />
          <span>
            Prochaine échéance <time dateTime={next.expiresAt}>{formatDate(next.expiresAt)}</time>
          </span>
        </div>
      )}
      <h3 className={space.modelsTitle}>Modèles et résolutions éligibles</h3>
      <CreatorCreditModels />
      {CREATOR_CREDIT_MODELS.length > 0 && (
        <>
          <p className={space.walletNote}>
            Le mode créateur utilise uniquement ces crédits, en commençant par ceux qui expirent le plus tôt.
            Dans le générateur habituel, ton solde ordinaire peut couvrir le complément.
          </p>
          <Link className={styles.cta} href="/app?creator=1">
            Générer en mode créateur <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </>
      )}
      {lots.length > 0 && (
        <details className={space.lots}>
          <summary>
            Détail des attributions ({lots.length}) <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <ul>
            {byExpiry.map((lot) => (
              <li key={lot.claimId}>
                <div>
                  <strong>{kindName[lot.kind]}</strong>
                  <span>
                    Attribués le {formatDate(lot.grantedAt)} · {money.format(lot.amountCents / 100)}
                  </span>
                  <span>
                    Échéance le{' '}
                    <time dateTime={lot.expiresAt}>
                      {formatDate(lot.expiresAt)} à{' '}
                      {new Date(lot.expiresAt).toLocaleTimeString('fr-FR', {
                        timeZone: 'UTC',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      UTC
                    </time>
                  </span>
                </div>
                <div className={space.lotRemaining}>
                  <strong>{money.format(lot.remainingCents / 100)}</strong>
                  <span>restants</span>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Link className={space.textLink} href="/billing">
        Ouvrir mon portefeuille <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}

function PostRecord({
  claim,
  lots,
  busy,
  onAction,
  policy,
  original,
  open,
}: {
  open: boolean;
  original?: CreatorClaim;
  policy: CreatorRewardPolicy;
  claim: CreatorClaim;
  lots: CreatorLot[];
  busy: boolean;
  onAction: ActionHandler;
}) {
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const bonuses = lots.filter((lot) => lot.kind === 'bonus' && lot.postId === claim.id);
  const bonusCents = bonuses.reduce((total, lot) => total + lot.amountCents, 0);
  const latestBonusAt = bonuses
    .map((lot) => lot.grantedAt)
    .sort()
    .at(-1);
  const eligible =
    policy.eligiblePlatforms.includes(claim.platform) &&
    (!claim.originalClaimId || Boolean(original)) &&
    claim.status === 'approved' &&
    !claim.recheckAt &&
    Date.now() <= Date.parse(original?.submittedAt ?? claim.submittedAt) + policy.observationDays * 86400000;
  return (
    <details className={space.record} open={open}>
      <summary>
        <span>
          <strong>{platformNames[claim.platform]}</strong>
          <time dateTime={claim.submittedAt}>Déposé le {formatDate(claim.submittedAt)}</time>
        </span>
        <span className={space.tag} data-status={claim.status}>
          {statusName[claim.status]}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className={space.recordBody}>
        <a className={space.textLink} href={claim.postUrl} target="_blank" rel="noopener noreferrer">
          Ouvrir la publication <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        <CreatorInspectionFacts claim={claim} />
        {claim.proofNote && (
          <p>
            <strong>Ta note</strong>
            <br />
            {claim.proofNote}
          </p>
        )}
        <p>
          {claim.originalClaimId ? 'Reprise d’une création déjà déposée' : 'Création originale'} ·{' '}
          {money.format(claim.awardedCents / 100)} attribués à ce post.
          {bonusCents > 0 ? (
            <>
              {' '}
              Dont {money.format(bonusCents / 100)} de bonus de vues
              {latestBonusAt && ` (dernière attribution le ${formatDate(latestBonusAt)})`}.
            </>
          ) : (
            ' Aucun bonus de vues attribué à ce post.'
          )}
        </p>
        {original && (
          <a className={space.textLink} href={original.postUrl} target="_blank" rel="noopener noreferrer">
            Voir le post original <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        )}
        {claim.history.map((review, index) => (
          <div key={review.at + index} className={space.review}>
            <strong>{statusName[review.status]}</strong> ·{' '}
            <time dateTime={review.at}>{formatDate(review.at)}</time>
            {review.status === 'approved' && (
              <p>
                {review.verifiedViews == null
                  ? 'Compteur public indisponible'
                  : `${review.verifiedViews.toLocaleString('fr-FR')} vues publiques`}
                {' · '}
                {review.organicViews == null
                  ? 'Vues organiques non établies'
                  : `${review.source === 'youtube-analytics' ? 'Au moins ' : ''}${review.organicViews.toLocaleString('fr-FR')} vues organiques vérifiées`}
              </p>
            )}
            {review.status === 'rejected' && review.note && <p>{review.note}</p>}
          </div>
        ))}
        {claim.recheckAt && (
          <p className={styles.notice}>
            Nouveau relevé demandé le {formatDate(claim.recheckAt)}. {claim.recheckNote}
          </p>
        )}
        {eligible && (
          <div>
            <button
              type="button"
              disabled={busy}
              className={styles.secondary}
              onClick={() =>
                void onAction({ action: 'requestRecheck', claimId: claim.id }, 'Nouveau relevé demandé.')
              }
            >
              Demander un nouveau relevé
            </button>
          </div>
        )}
        {['submitted', 'approved'].includes(claim.status) && (
          <div className={styles.actions}>
            {confirmWithdraw ? (
              <>
                <span>Retirer ce post de ton espace public ?</span>
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={busy}
                  onClick={() =>
                    void onAction({ action: 'withdraw', claimId: claim.id }, 'Publication retirée.')
                  }
                >
                  Confirmer le retrait
                </button>
                <button type="button" onClick={() => setConfirmWithdraw(false)}>
                  Annuler
                </button>
              </>
            ) : (
              <button type="button" className={styles.secondary} onClick={() => setConfirmWithdraw(true)}>
                Retirer ce post
              </button>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

export function PostHistory({
  claims,
  lots,
  busy,
  onAction,
  policy,
}: {
  policy: CreatorRewardPolicy;
  claims: CreatorClaim[];
  lots: CreatorLot[];
  busy: boolean;
  onAction: ActionHandler;
}) {
  const byId = new Map(claims.map((claim) => [claim.id, claim]));
  return (
    <section id="mes-depots" className={`${styles.panel} ${space.history}`}>
      <div className={space.sectionTitle}>
        <span className={space.icon}>
          <History size={20} aria-hidden="true" />
        </span>
        <h2>Historique des dépôts</h2>
      </div>
      {claims.length === 0 ? (
        <p>Aucun post déposé sur ce compte.</p>
      ) : (
        claims.map((claim, index) => (
          <PostRecord
            key={claim.id}
            open={index === 0}
            policy={policy}
            original={claim.originalClaimId ? byId.get(claim.originalClaimId) : undefined}
            claim={claim}
            lots={lots}
            busy={busy}
            onAction={onAction}
          />
        ))
      )}
    </section>
  );
}
