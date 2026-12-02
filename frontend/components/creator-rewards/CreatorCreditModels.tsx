import { CREATOR_CREDIT_MODELS } from '@/lib/creator-credit-engines';
import styles from './creator-credit-models.module.css';

export function CreatorCreditModels({
  emptyMessage = 'La génération en mode créateur est momentanément suspendue.',
}: {
  emptyMessage?: string;
}) {
  if (!CREATOR_CREDIT_MODELS.length) return <p>{emptyMessage}</p>;

  return (
    <dl className={styles.models}>
      {CREATOR_CREDIT_MODELS.map(({ engineId, label, resolutions }) => (
        <div key={engineId}>
          <dt>{label}</dt>
          <dd>{resolutions.join(' · ')}</dd>
        </div>
      ))}
    </dl>
  );
}
