import type { CreatorClaim } from '@/lib/creator-rewards-contract';
import styles from './creator-inspection.module.css';

const statusLabels = {
  pending: 'Vérification en attente',
  needs_review: 'En attente d’examen par l’équipe',
  needs_connection: 'Connexion YouTube nécessaire pour le relevé automatique',
  waiting: 'En attente d’un nouveau contrôle',
  verified: 'Vérification automatique effectuée',
  unavailable: 'Source momentanément indisponible',
  ended: 'Suivi automatique terminé',
};
const reasons: Record<string, string> = {
  qualification_required:
    'L’équipe vérifie le rattachement de la création et la déclaration commerciale à sa publication.',
  publication_requirements: 'La mention, le lien personnel ou la déclaration commerciale reste à confirmer.',
  awaiting_publication: 'La vidéo doit être publique pour que des crédits puissent être attribués.',
  analytics_pending: 'Les données organiques ne sont pas encore établies.',
  original_pending: 'La publication d’origine est en cours de vérification.',
  window_closed: 'La période de relevé des vues est terminée.',
  awaiting_final_report: 'Le dernier rapport YouTube pour les vues de la période est en attente.',
  final_report_complete: 'Le dernier rapport YouTube disponible a été traité.',
};
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
function observed(value?: string | null) {
  const timestamp = value && Date.parse(value);
  return typeof timestamp === 'number' && Number.isFinite(timestamp) ? date.format(timestamp) + ' UTC' : null;
}
const publicSources = {
  'youtube-data': 'YouTube Data API',
  oembed: 'Métadonnées publiques de la plateforme',
  manual: 'Lecture publique indisponible',
};

/** Only named measurements and safe status labels belong in the creator-facing view. */
export function CreatorInspectionFacts({ claim }: { claim: CreatorClaim }) {
  const { automation, evidence } = claim;
  const publicReview = claim.history.find((item) => item.status === 'approved' && item.verifiedViews != null);
  const organicReview = claim.history.find((item) => item.status === 'approved' && item.organicViews != null);
  const useReviewedPublic =
    publicReview && (evidence.views == null || Date.parse(publicReview.at) >= Date.parse(evidence.checkedAt));
  const publicViews = useReviewedPublic ? publicReview.verifiedViews : evidence.views;
  const source = useReviewedPublic
    ? publicReview.source === 'youtube-analytics'
      ? 'YouTube Data API'
      : 'Relevé validé par l’équipe'
    : (publicSources[evidence.source] ?? 'Lecture publique indisponible');
  const publicAt = observed(useReviewedPublic ? publicReview.at : evidence.checkedAt);
  const organicAt = observed(organicReview?.at);
  const youtubeAnalytics = organicReview?.source === 'youtube-analytics';
  const queued = claim.status === 'submitted' || claim.status === 'approved';
  const reason =
    automation?.reason && Object.hasOwn(reasons, automation.reason) ? reasons[automation.reason] : null;
  return (
    <div className={styles.inspection}>
      {queued && (
        <p className={styles.status}>
          <strong>
            {automation
              ? statusLabels[automation.status]
              : claim.status === 'submitted'
                ? 'En attente de vérification par l’équipe'
                : 'Publication vérifiée'}
          </strong>
          {automation?.checkedAt && <> · Dernier contrôle le {observed(automation.checkedAt)}</>}
          {automation?.nextCheckAt && <> · Prochain contrôle prévu le {observed(automation.nextCheckAt)}</>}
          {reason && (
            <>
              <br />
              {reason}
            </>
          )}
        </p>
      )}
      {claim.monthlyLimitReached && (
        <p className={styles.status}>
          <strong>Quota atteint pour le mois de ce dépôt.</strong> Le lien reste enregistré. Ce post ne peut
          pas recevoir de crédits au titre de ce mois.
        </p>
      )}
      <dl>
        <div>
          <dt>Vues publiques</dt>
          <dd>
            <strong>
              {publicViews == null ? 'Compteur indisponible' : publicViews.toLocaleString('fr-FR')}
            </strong>
            <span>
              {source}
              {publicAt && ` · ${publicAt}`}
            </span>
          </dd>
        </div>
        <div>
          <dt>Vues organiques vérifiées</dt>
          <dd>
            <strong>
              {organicReview?.organicViews == null
                ? 'Non établies'
                : (youtubeAnalytics ? 'Au moins ' : '') + organicReview.organicViews.toLocaleString('fr-FR')}
            </strong>
            {organicAt && (
              <span>
                {youtubeAnalytics ? 'YouTube Analytics' : 'Relevé validé par l’équipe'} · {organicAt}
              </span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
