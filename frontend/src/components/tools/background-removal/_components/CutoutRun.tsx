import { Check } from 'lucide-react';
import { toolboxCopy } from '../../toolbox-copy';
import styles from './cutout.module.css';

export function CutoutSaved({ locale }: { locale: string }) {
  return <p role="status" className={styles.done}><Check size={16} aria-hidden />
    {locale === 'fr' ? 'Dans votre bibliothèque' : locale === 'es' ? 'Guardado en tu biblioteca' : 'Saved to your library'}
  </p>;
}

export function CutoutRun({ locale, ready, running, loading, price, error, onRetry, onRun }: {
  locale: string;
  ready: boolean;
  running: boolean;
  loading?: boolean;
  price?: string;
  error?: string | null;
  onRetry: () => void;
  onRun: () => void;
}) {
  const copy = toolboxCopy(locale);
  return <>
    <button type="button" onClick={onRun} disabled={!ready || running || loading}
      className="min-h-12 w-full rounded-xl bg-brand px-3 text-sm font-semibold text-on-brand">
      {running ? copy.processing : loading ? copy.priceLoading : copy.removeBackground}
      {price && price !== '—' && !loading && <span aria-live="polite"> · {price}</span>}
    </button>
    {error && <div role="alert" className="mt-2 text-xs">
      <span className="text-danger">{error}</span>{' '}
      <button type="button" className="min-h-11 underline" onClick={onRetry}>{copy.retryPrice}</button>
    </div>}
  </>;
}
