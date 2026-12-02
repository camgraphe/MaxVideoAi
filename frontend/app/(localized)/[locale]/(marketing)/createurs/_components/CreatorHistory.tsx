import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  type CreatorRewardPolicy,
  type CreatorAction,
  type CreatorClaim,
  type CreatorLot,
} from '@/lib/creator-rewards-contract';
import { formatDate, platformNames } from '../_lib/gallery';
import styles from '../creators.module.css';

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
  return (
    <section className={styles.panel}>
      <h2>Mes crédits créateurs</h2>
      <p>
        <strong>{money.format(available / 100)}</strong> disponibles pour Seedance 2.0 Mini et Fast.
      </p>
      <p>
        Les crédits qui expirent en premier sont utilisés en priorité. Le solde ordinaire couvre le
        complément.
      </p>
      {lots.map((lot) => (
        <div key={lot.claimId} className={styles.row}>
          <strong>
            {kindName[lot.kind]} · {money.format(lot.amountCents / 100)}
          </strong>
          <p>
            Attribués le {formatDate(lot.grantedAt)} · Reste {money.format(lot.remainingCents / 100)}
          </p>
          <time dateTime={lot.expiresAt}>
            Échéance le {formatDate(lot.expiresAt)} à{' '}
            {new Date(lot.expiresAt).toLocaleTimeString('fr-FR', {
              timeZone: 'UTC',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            UTC
          </time>
        </div>
      ))}
      <div className={styles.actions}>
        <Link className={styles.inlineLink} href="/billing">
          Ouvrir mon portefeuille
        </Link>
      </div>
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
  const [note, setNote] = useState('');
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const rewarded = lots.some(
    (lot) => (lot.kind === 'publication' || lot.kind === 'crosspost') && lot.postId === claim.id,
  );
  const eligible =
    rewarded &&
    (!claim.originalClaimId || Boolean(original)) &&
    claim.status === 'approved' &&
    !claim.recheckAt &&
    Date.now() <= Date.parse(original?.submittedAt ?? claim.submittedAt) + policy.observationDays * 86400000;
  async function recheck(event: FormEvent) {
    event.preventDefault();
    if (
      await onAction(
        { action: 'requestRecheck', claimId: claim.id, note: note.trim() },
        'Nouveau relevé demandé.',
      )
    )
      setNote('');
  }
  return (
    <details className={styles.row} open={open}>
      <summary>
        <b>{platformNames[claim.platform]}</b> · {statusName[claim.status]} · {formatDate(claim.submittedAt)}
      </summary>
      <a className={styles.inlineLink} href={claim.postUrl} target="_blank" rel="noopener noreferrer">
        Ouvrir la publication ↗
      </a>
      <p>{claim.proofNote}</p>
      <p>
        {claim.originalClaimId ? 'Reprise d’une création déjà déposée' : 'Création originale'} ·{' '}
        {money.format(claim.awardedCents / 100)} attribués à ce post
      </p>
      {original && (
        <a className={styles.inlineLink} href={original.postUrl} target="_blank" rel="noopener noreferrer">
          Voir le post original ↗
        </a>
      )}
      {claim.history.map((review, index) => (
        <div key={review.at + index} className={styles.row}>
          <strong>{statusName[review.status]}</strong> ·{' '}
          <time dateTime={review.at}>{formatDate(review.at)}</time>
          {review.verifiedViews !== null && (
            <p>
              {review.verifiedViews.toLocaleString('fr-FR')} vues vérifiées
              {review.organicViews !== null
                ? `, dont ${review.organicViews.toLocaleString('fr-FR')} organiques`
                : ''}
              .
            </p>
          )}
          <p>{review.note}</p>
        </div>
      ))}
      {claim.recheckAt && (
        <p className={styles.notice}>
          Nouveau relevé demandé le {formatDate(claim.recheckAt)}. {claim.recheckNote}
        </p>
      )}
      {eligible && (
        <form onSubmit={recheck} className={styles.stack}>
          <label className={styles.field}>
            Nouveau relevé de vues organiques
            <textarea
              required
              maxLength={1500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Indique le nombre, la date et la source du relevé."
            />
          </label>
          <button type="submit" disabled={busy} className={styles.secondary}>
            Demander une nouvelle vérification
          </button>
        </form>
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
    <section className={styles.panel}>
      <h2>Historique des dépôts</h2>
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
