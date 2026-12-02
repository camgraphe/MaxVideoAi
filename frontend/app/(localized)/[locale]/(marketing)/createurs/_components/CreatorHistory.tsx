import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Clock3,
  ChevronDown,
  Film,
  History,
  Layers3,
  Link2,
  ScanEye,
  Plus,
  Video,
  WalletCards,
} from 'lucide-react';
import { useState } from 'react';
import { CreatorCreditModels } from '@/components/creator-rewards/CreatorCreditModels';
import { CREATOR_CREDIT_MODELS } from '@/lib/creator-credit-engines';
import { CreatorInspectionFacts } from '@/components/creator-rewards/CreatorInspectionFacts';
import {
  getCreatorViewBonus,
  type CreatorRewardPolicy,
  type CreatorAction,
  type CreatorClaim,
  type CreatorLot,
  type CreatorMember,
} from '@/lib/creator-rewards-contract';
import { creatorFilmFor } from '../_lib/creator-films';
import { creatorLink } from '../_lib/creator-draft';
import { editorialPosts, formatDate, platformNames } from '../_lib/gallery';
import space from './espace.module.css';

const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });
const statusName = {
  submitted: 'En vérification',
  approved: 'Validé',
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

export function WalletLots({ lots, monthly }: {
  lots: CreatorLot[];
  monthly?: CreatorMember['monthlyUsage'];
}) {
  const available = lots.reduce((sum, lot) => sum + lot.remainingCents, 0);
  const byExpiry = [...lots].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
  const next = byExpiry.find((lot) => lot.remainingCents > 0);
  const expiringCents = next
    ? byExpiry.reduce(
        (sum, lot) =>
          Date.parse(lot.expiresAt) === Date.parse(next.expiresAt) ? sum + lot.remainingCents : sum,
        0,
      )
    : 0;
  return (
    <section className={space.wallet}>
      <div className={space.walletFace}>
        <div className={space.walletTop}>
          <WalletCards size={21} aria-hidden="true" />
          <h2>Mes crédits créateurs</h2>
        </div>
        <div className={space.walletBottom}>
          <div className={space.walletMetric}>
            <span>Solde disponible</span>
            <strong className={space.balance}>{money.format(available / 100)}</strong>
          </div>
          {next && (
            <div className={space.walletMetric}>
              <span><CalendarClock size={14} aria-hidden="true" /> Prochaine échéance</span>
              <strong>Échéance de {money.format(expiringCents / 100)} le <time dateTime={next.expiresAt}>{formatDate(next.expiresAt)}</time></strong>
            </div>
          )}
          {monthly && (
            <div className={space.walletMetric}>
              <span>Publications récompensées</span>
              <strong>{monthly.used} sur {monthly.limit} ce mois-ci</strong>
              <small>Renouvellement le <time dateTime={monthly.resetsAt}>{formatDate(monthly.resetsAt)}</time> (UTC)</small>
            </div>
          )}
          {available > 0 && CREATOR_CREDIT_MODELS.length > 0 && (
            <Link className={space.primaryButton} href="/app?creator=1">
              Utiliser mes crédits <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
      <div className={space.walletInfo}>
        <details className={space.disclosure}>
          <summary>
            <span>
              <Layers3 size={15} aria-hidden="true" /> Modèles et résolutions éligibles
            </span>
            <Plus size={16} aria-hidden="true" />
          </summary>
          <CreatorCreditModels />
          {CREATOR_CREDIT_MODELS.length > 0 && (
            <p>
              Le mode créateur utilise uniquement ces crédits, en prenant d’abord ceux qui expirent le plus
              tôt. Le générateur classique peut compléter avec ton solde ordinaire.
            </p>
          )}
        </details>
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
        <Link className={space.billingLink} href="/billing">
          Ouvrir mon portefeuille <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

const editorialThumbnails = new Map(
  editorialPosts.flatMap((post) => {
    const link = creatorLink(post.url);
    const poster = creatorFilmFor(post.id)?.poster ?? post.image;
    return link && poster ? [[link.url, poster] as const] : [];
  }),
);

function PostRecord({
  claim,
  lots,
  busy,
  onAction,
  policy,
  remainingAllowanceCents,
  original,
  workBonusCents,
  open,
}: {
  open: boolean;
  original?: CreatorClaim;
  workBonusCents: number;
  policy: CreatorRewardPolicy;
  remainingAllowanceCents: number;
  claim: CreatorClaim;
  lots: CreatorLot[];
  busy: boolean;
  onAction: ActionHandler;
}) {
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const postUrl = creatorLink(claim.postUrl)?.url;
  const thumbnail = postUrl && editorialThumbnails.get(postUrl);
  const bonuses = lots.filter((lot) => lot.kind === 'bonus' && lot.postId === claim.id);
  const bonusCents = bonuses.reduce((total, lot) => total + lot.amountCents, 0);
  const latestBonus = [...bonuses].sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0];
  const nextTier = policy.viewTiers
    .filter((tier) => tier.bonusCents > workBonusCents)
    .sort((a, b) => a.minViews - b.minViews)[0];
  const lastRequestIndex = claim.history.findIndex((review) => review.creatorNote != null);
  const lastRequest = claim.history[lastRequestIndex];
  const lastRequestedViews = lastRequest?.status === 'approved' ? lastRequest.organicViews : null;
  const previousReading =
    lastRequestIndex >= 0
      ? claim.history
          .slice(lastRequestIndex + 1)
          .find((review) => review.status === 'approved' && review.organicViews != null)
      : undefined;
  const sameOrLowerTier =
    lastRequestedViews != null &&
    getCreatorViewBonus(policy, lastRequestedViews) <=
      getCreatorViewBonus(policy, previousReading?.organicViews ?? 0);
  const eligible =
    policy.eligiblePlatforms.includes(claim.platform) &&
    (!claim.originalClaimId || Boolean(original)) &&
    claim.status === 'approved' &&
    !claim.recheckAt &&
    Date.now() <= Date.parse(original?.submittedAt ?? claim.submittedAt) + policy.observationDays * 86400000;
  const claimableTier =
    eligible && !claim.monthlyLimitReached && nextTier && nextTier.bonusCents - workBonusCents <= remainingAllowanceCents
      ? nextTier
      : undefined;
  return (
    <article className={space.record} aria-labelledby={`publication-${claim.id}`}>
      <header className={space.recordHead}>
        <span className={space.recordIcon} data-thumbnail={Boolean(thumbnail)}>
          {thumbnail ? (
            <Image src={thumbnail} alt="" aria-hidden="true" width={80} height={108} sizes="54px" />
          ) : <Video size={20} aria-hidden="true" />}
        </span>
        <div className={space.recordName}>
          <h3 id={`publication-${claim.id}`}>
            {claim.evidence.title ||
              (claim.originalClaimId ? 'Republication' : 'Publication') +
                ' sur ' +
                platformNames[claim.platform]}
          </h3>
          <small>
            {platformNames[claim.platform]} ·{' '}
            <time dateTime={claim.submittedAt}>{formatDate(claim.submittedAt)}</time>
          </small>
        </div>
        <span className={space.tag} data-status={claim.status}>
          {statusName[claim.status]}
        </span>
        {claim.awardedCents > 0 && (
          <strong className={space.recordAward}>{money.format(claim.awardedCents / 100)}</strong>
        )}
      </header>
      {claim.recheckAt ? (
        <div className={space.bonusRequest} role="status">
          <Clock3 size={17} aria-hidden="true" />
          <div>
            <strong>Vérification demandée</strong>
            <p>
              Demande reçue le <time dateTime={claim.recheckAt}>{formatDate(claim.recheckAt)}</time>. Tu
              retrouveras le résultat ici.
            </p>
            {claim.recheckNote && <p>{claim.recheckNote}</p>}
          </div>
        </div>
      ) : (
        <>
          {lastRequest?.status === 'approved' && (
            <p className={space.bonusResult}>
              Dernière demande vérifiée le <time dateTime={lastRequest.at}>{formatDate(lastRequest.at)}</time>
              .{' '}
              {lastRequestedViews == null
                ? 'Les vues organiques restent à confirmer.'
                : `${lastRequest.source === 'youtube-analytics' ? 'Au moins ' : ''}${lastRequestedViews.toLocaleString('fr-FR')} vues organiques vérifiées.`}
              {sameOrLowerTier && ' Aucun nouveau palier confirmé sur ce post.'}
              {latestBonus && (
                <> Dernier bonus de <strong>{money.format(latestBonus.amountCents / 100)}</strong> le{' '}
                  <time dateTime={latestBonus.grantedAt}>{formatDate(latestBonus.grantedAt)}</time>.</>
              )}
              {workBonusCents > 0 &&
                ` Cette création a déjà reçu ${money.format(workBonusCents / 100)} de bonus.`}
            </p>
          )}
          {claimableTier && (
            <div className={space.bonusRequest}>
              <div>
                <strong>
                  Prochain palier · {claimableTier.minViews.toLocaleString('fr-FR')} vues organiques
                </strong>
                <p>
                  Jusqu’à {money.format((claimableTier.bonusCents - workBonusCents) / 100)} de crédits
                  supplémentaires à ce palier.
                </p>
              </div>
              <button
                type="button"
                className={space.quietButton}
                disabled={busy}
                onClick={() =>
                  void onAction(
                    { action: 'requestRecheck', claimId: claim.id },
                    'Vérification du bonus demandée.',
                  )
                }
              >
                <ScanEye size={16} aria-hidden="true" /> Vérifier mon bonus
              </button>
            </div>
          )}
        </>
      )}
      <details open={open}>
        <summary>
          Vues et crédits de la publication <ChevronDown size={15} aria-hidden="true" />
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
                {latestBonus && ` (dernière attribution le ${formatDate(latestBonus.grantedAt)})`}.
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
          {claimableTier && (
            <p>
              Si plusieurs paliers sont franchis, le plus élevé confirmé fixe le bonus de la création. Les
              crédits déjà attribués pour ses vues sont déduits.
            </p>
          )}
          {eligible && !claimableTier && (
            <button
              type="button"
              disabled={busy}
              className={space.textLink}
              onClick={() =>
                void onAction(
                  { action: 'requestRecheck', claimId: claim.id },
                  'Vérification des vues demandée.',
                )
              }
            >
              Actualiser mes vues
            </button>
          )}
          {['submitted', 'approved'].includes(claim.status) && (
            <div className={space.actions}>
              {confirmWithdraw ? (
                <>
                  <span>Retirer ce post de ton espace public ?</span>
                  <button
                    type="button"
                    className={space.quietButton}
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
                <button type="button" className={space.quietButton} onClick={() => setConfirmWithdraw(true)}>
                  Retirer ce post
                </button>
              )}
            </div>
          )}
        </div>
      </details>
    </article>
  );
}

export function PostHistory({
  claims,
  lots,
  busy,
  onAction,
  policy,
  remainingAllowanceCents,
  submit,
}: {
  submit: boolean;
  policy: CreatorRewardPolicy;
  remainingAllowanceCents: number;
  claims: CreatorClaim[];
  lots: CreatorLot[];
  busy: boolean;
  onAction: ActionHandler;
}) {
  const byId = new Map(claims.map((claim) => [claim.id, claim]));
  const workBonuses = new Map<string, number>();
  for (const lot of lots) {
    const workId = lot.postId && byId.get(lot.postId)?.workId;
    if (lot.kind === 'bonus' && workId) {
      workBonuses.set(workId, (workBonuses.get(workId) ?? 0) + lot.amountCents);
    }
  }
  const [selected, setSelected] = useState<CreatorClaim['status'] | 'all'>('all');
  const statuses = (Object.keys(statusName) as CreatorClaim['status'][]).filter((status) =>
    claims.some((claim) => claim.status === status),
  );
  const active = selected === 'all' || statuses.includes(selected) ? selected : 'all';
  const visible = active === 'all' ? claims : claims.filter((claim) => claim.status === active);
  return (
    <section id="mes-depots" className={space.history}>
      <div className={space.historyHead}>
        <div className={space.sectionHead}>
          <span className={space.icon}>
            <History size={19} aria-hidden="true" />
          </span>
          <h2>Mes publications</h2>
          <span className={space.count}>{claims.length}</span>
        </div>
        {statuses.length > 1 && (
          <div role="group" aria-label="Filtrer les publications par statut" className={space.filters}>
            <button type="button" aria-pressed={active === 'all'} onClick={() => setSelected('all')}>
              Toutes
            </button>
            {statuses.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={active === status}
                onClick={() => setSelected(status)}
              >
                {statusName[status]}
              </button>
            ))}
          </div>
        )}
      </div>
      {claims.length === 0 ? (
        <div className={space.empty}>
          <div className={space.emptyMark}>
            <Film size={26} strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div>
            <h3>Aucune publication reliée</h3>
            <p>Le statut de tes posts et leurs crédits apparaîtront ici.</p>
          </div>
          {submit ? (
            <a href="#creator-post-url" className={space.textLink}>
              <Link2 size={15} aria-hidden="true" /> Ajouter un lien
            </a>
          ) : (
            <Link className={space.textLink} href="?vue=relier">
              <Link2 size={15} aria-hidden="true" /> Relier mon premier post
            </Link>
          )}
        </div>
      ) : (
        visible.map((claim, index) => (
          <PostRecord
            key={claim.id}
            open={index === 0 && visible.length === 1}
            policy={policy}
            original={claim.originalClaimId ? byId.get(claim.originalClaimId) : undefined}
            claim={claim}
            workBonusCents={workBonuses.get(claim.workId) ?? 0}
            remainingAllowanceCents={remainingAllowanceCents}
            lots={lots}
            busy={busy}
            onAction={onAction}
          />
        ))
      )}
    </section>
  );
}
