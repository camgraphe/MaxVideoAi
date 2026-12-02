import { useState, type FormEvent } from 'react';
import type { CreatorAdminAction, CreatorAdminClaim } from '@/lib/creator-rewards-contract';
import { CreatorInspectionFacts } from '@/components/creator-rewards/CreatorInspectionFacts';
import { OriginalPostSelect } from './OriginalPostSelect';
import styles from './review.module.css';

const date = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'UTC' }) + ' UTC';
const statuses = { submitted: 'À vérifier', approved: 'Publié', rejected: 'Refusé', withdrawn: 'Retiré' };
const analyticsSource: Record<string, string> = {
  youtube: 'YouTube Studio et la répartition des sources de trafic',
  instagram: 'les statistiques du Reel dans le tableau de bord Instagram',
  tiktok: 'TikTok Studio et les données de mise en avant du post',
};

export function CreatorReviewCard({
  claim,
  busy,
  onAction,
  onFilter,
}: {
  claim: CreatorAdminClaim;
  busy: boolean;
  onAction: (action: CreatorAdminAction) => Promise<void>;
  onFilter: (userId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [requestedDecision, setDecision] = useState('approve');
  const decision =
    requestedDecision === 'qualify' && claim.automation?.qualifiedAt ? 'approve' : requestedDecision;
  const recent = claim.history.find((review) => review.status === 'approved');
  const evidence = claim.evidence;
  const canReview = ['submitted', 'approved'].includes(claim.status);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const note = String(form.get('note') ?? '').trim();
    if (decision === 'reject')
      return onAction({ action: 'review', claimId: claim.id, decision: 'reject', note });
    if (decision === 'withdraw')
      return onAction({ action: 'review', claimId: claim.id, decision: 'withdraw', note });
    const original = form.get('original');
    if (typeof original !== 'string' || !original) return;
    const originalClaimId = original === 'new' ? null : original;
    if (decision === 'qualify') {
      if (!form.has('disclosureAtPublication')) return;
      return onAction({
        action: 'qualify',
        claimId: claim.id,
        originalClaimId,
        disclosureAtPublication: true,
      });
    }
    const organic = form.get('organicViews')?.toString().trim();
    const publicViews = form.get('views')?.toString().trim();
    await onAction({
      action: 'review',
      claimId: claim.id,
      decision: 'approve',
      note,
      originalClaimId,
      author: String(form.get('author')).trim(),
      verifiedViews: publicViews ? Number(publicViews) : null,
      organicViews: organic ? Number(organic) : null,
      organicEvidence: String(form.get('proof') ?? '').trim(),
      ownershipVerified: form.has('owner'),
      brandVerified: form.has('brand'),
      linkVerified: form.has('link'),
      disclosureVerified: form.has('disclosure'),
    });
  }
  return (
    <article className={styles.card}>
      <header className={styles.head}>
        <div>
          <strong>
            {statuses[claim.status]} · {claim.platform}
          </strong>
          <p>Déposé le {date(claim.submittedAt)}</p>
        </div>
        <a href={claim.postUrl} target="_blank" rel="noopener noreferrer">
          Ouvrir le post original ↗
        </a>
      </header>
      <CreatorInspectionFacts claim={claim} />
      {claim.proofNote && <p>Indication du créateur · {claim.proofNote}</p>}
      <p>
        Crédits attribués à ce post ·{' '}
        {(claim.awardedCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'USD' })}
      </p>
      <button className={styles.textButton} type="button" onClick={() => onFilter(claim.userId)}>
        Voir les antécédents de ce compte →
      </button>
      <p>
        {claim.reviewAccount.admitted ? 'Membre admis' : 'Candidature en attente'} · Lien personnel{' '}
        <code>{claim.reviewAccount.trackingPath}</code>
      </p>
      {claim.recheckAt && (
        <p className={styles.highlight}>
          Vérification du bonus demandée le {date(claim.recheckAt)}. {claim.recheckNote}
        </p>
      )}
      <details className={styles.details} open={claim.status === 'submitted'}>
        <summary>Indices relevés sur la publication</summary>
        <p>
          {evidence.status === 'available' ? `Source ${evidence.source}` : 'Lecture manuelle nécessaire'} ·{' '}
          {date(evidence.checkedAt)}
        </p>
        {[evidence.author, evidence.title, evidence.text].filter(Boolean).map((text, index) => (
          <p key={index}>{text}</p>
        ))}
        {evidence.views !== null && <p>{evidence.views.toLocaleString('fr-FR')} vues publiques au relevé.</p>}
        <p>
          Mention dans le texte · {evidence.brandMention ? 'détectée' : 'à vérifier'}
          <br />
          Lien MaxVideoAI · {evidence.brandLink ? 'détecté' : 'à vérifier'}
          <br />
          Lien personnel · {evidence.creatorLink ? 'détecté' : 'à vérifier'}
        </p>
      </details>
      {claim.history.length > 0 && (
        <details className={styles.details}>
          <summary>Historique des décisions ({claim.history.length})</summary>
          {claim.history.map((review, index) => (
            <div key={review.at + index}>
              <strong>
                {statuses[review.status]} · {date(review.at)}
              </strong>
              {review.note && <p>{review.note}</p>}
              <p>
                Compte {review.author || '—'} · vues {review.verifiedViews ?? '—'} · organiques{' '}
                {review.organicViews ?? '—'}
              </p>
              {review.source === 'youtube-analytics' && (
                <p>Source · YouTube Analytics de la chaîne connectée.</p>
              )}
              {review.organicEvidence && <p>{review.organicEvidence}</p>}
              {review.creatorNote && <p>Demande du créateur · {review.creatorNote}</p>}
            </div>
          ))}
        </details>
      )}
      {claim.automation?.qualifiedAt && (
        <p>Création qualifiée le {date(claim.automation.qualifiedAt)} pour le suivi automatique.</p>
      )}
      {canReview && (
        <details className={styles.details} onToggle={(event) => setEditing(event.currentTarget.open)}>
          <summary>
            {claim.recheckAt ? 'Examiner la demande de bonus' : claim.status === 'approved' ? 'Actualiser le relevé ou retirer le post' : 'Examiner le dépôt'}
          </summary>
          <form className={styles.form} onSubmit={submit}>
            <label>
              Décision
              <select value={decision} onChange={(event) => setDecision(event.target.value)}>
                <option value="approve">
                  {claim.status === 'approved' ? 'Actualiser les vues' : 'Publier après contrôle'}
                </option>
                {claim.platform === 'youtube' && !claim.automation?.qualifiedAt && (
                  <option value="qualify">Qualifier pour le suivi YouTube automatique</option>
                )}
                {claim.status === 'submitted' ? (
                  <option value="reject">Refuser</option>
                ) : (
                  <option value="withdraw">Retirer de la galerie</option>
                )}
              </select>
            </label>
            {(decision === 'approve' || decision === 'qualify') && editing && (
              <OriginalPostSelect claim={claim} />
            )}
            {decision === 'qualify' && (
              <>
                <p>
                  Vérifiez le contenu et son rattachement à la création. Une fois la vidéo publique, une
                  chaîne connectée et le suivi YouTube activé permettent de traiter les relevés exploitables
                  sans ressaisir les compteurs.
                </p>
                <label className={styles.check}>
                  <input name="disclosureAtPublication" type="checkbox" required /> J’ai vérifié la
                  déclaration commerciale dans la version préparée avant publication ou dans une preuve datée
                  de sa mise en ligne.
                </label>
              </>
            )}
            {decision === 'approve' && (
              <>
                <div className={styles.pair}>
                  <label>
                    Compte auteur public
                    <input
                      name="author"
                      required
                      maxLength={120}
                      defaultValue={recent?.author ?? evidence.author ?? ''}
                      placeholder="@nom"
                    />
                  </label>
                  <label>
                    Vues publiques vérifiées
                    <input
                      name="views"
                      type="number"
                      min={0}
                      step={1}
                      placeholder="Laisser vide si le compteur est indisponible"
                    />
                  </label>
                </div>
                <label className={styles.check}>
                  <input name="owner" type="checkbox" required /> J’ai vérifié que cette personne contrôle le
                  compte auteur.
                </label>
                <label className={styles.check}>
                  <input name="brand" type="checkbox" required /> J’ai contrôlé la présence de MaxVideoAI dans
                  la publication.
                </label>
                {claim.reviewAccount.platformEligible && (
                  <>
                    <label className={styles.check}>
                      <input name="link" type="checkbox" /> J’ai vérifié le lien personnel publié dans le post
                      ou la bio.
                    </label>
                    <label className={styles.check}>
                      <input name="disclosure" type="checkbox" /> La collaboration était signalée dès la
                      publication. J’ai vérifié le post ou sa preuve d’origine et la déclaration sur la
                      plateforme.
                    </label>
                    <p className={styles.evidenceGuide}>
                      Compare le compteur public avec {analyticsSource[claim.platform] ?? 'les statistiques du réseau'}.
                      Période enregistrée du <time dateTime={claim.reviewAccount.observedFrom}>{date(claim.reviewAccount.observedFrom)}</time>
                      {' '}au <time dateTime={claim.reviewAccount.observedUntil}>{date(claim.reviewAccount.observedUntil)}</time>,
                      retiens les vues dont la source organique est établie.
                      Si le post a été boosté, relève la ventilation de la plateforme. Pour une reprise, pars de la période de l’original. Laisse le champ vide si l’origine des vues reste à confirmer.
                    </p>
                    <label>
                      Vues organiques vérifiées
                      <input
                        name="organicViews"
                        type="number"
                        min={0}
                        step={1}
                        placeholder="Laisser vide si le justificatif manque"
                      />
                    </label>
                    <label>
                      Justificatif organique privé
                      <textarea
                        name="proof"
                        maxLength={1500}
                        placeholder="Source, compte, post, période et compteur exact."
                      />
                    </label>
                  </>
                )}
              </>
            )}
            {decision !== 'qualify' && (
              <label>
                {decision === 'reject' ? 'Motif visible par le créateur' : 'Note de l’équipe'}
                <textarea name="note" required={decision !== 'approve'} maxLength={1500} />
              </label>
            )}
            <button type="submit" disabled={busy}>
              {decision === 'approve'
                ? 'Valider ce relevé'
                : decision === 'qualify'
                  ? 'Qualifier la création'
                  : 'Enregistrer la décision'}
            </button>
          </form>
        </details>
      )}
    </article>
  );
}
