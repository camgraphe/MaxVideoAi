'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { ExampleReaderContent, ExampleReaderNavigation } from './ExampleReaderContent';
import { readerCopy } from './example-reader-copy';
import { DiscoveryVideoPlayer, type DiscoveryVideoDetail, type ReaderNavigation } from './DiscoveryVideoPlayer.client';
import styles, { ExampleReaderStyles } from './example-reader-styles';

type Props = {
  id: string;
  locale: string;
  onClose: () => void;
  navigation: ReaderNavigation;
  navigationError: boolean;
  onComparisonPlayback?: () => void;
  review?: DiscoveryVideoDetail & { engineLabel: string };
};
export default function ExampleReader({ id, locale, onClose, navigation, navigationError, onComparisonPlayback, review }: Props) {
  const copy = readerCopy(locale);
  const { dialogRef, onDialogKeyDown } = useAccessibleModal({ onClose });
  const [result, setResult] = useState<{ id: string; detail: ExampleWatchDetail | null; error: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const current = result?.id === id ? result : null;
  const hasReview = Boolean(review);
  useEffect(() => {
    setResult(null);
    dialogRef.current?.scrollTo?.(0, 0);
    if (hasReview) return;
    const controller = new AbortController();
    void fetch(`/api/examples/${encodeURIComponent(id)}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error('Unavailable'); return response.json() as Promise<{ detail: ExampleWatchDetail }>; })
      .then(({ detail }) => { if (!controller.signal.aborted && detail?.id === id) setResult({ id, detail, error: false }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ id, detail: null, error: true }); });
    return () => controller.abort();
  }, [id, retry, dialogRef, hasReview]);
  useEffect(() => {
    const dialog = dialogRef.current;
    // Navigation/retry can remove the focused control while fetching the next detail.
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, [id, current, dialogRef]);
  return createPortal(<div className={styles.backdrop} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <ExampleReaderStyles/>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-label={copy.reader} aria-labelledby={review || current?.detail ? 'example-reader-title' : undefined}
      tabIndex={-1} onKeyDown={onDialogKeyDown} className={styles.dialog}>
      {!review && !current?.detail && <button className={styles.close} onClick={onClose} aria-label={copy.close} data-modal-initial-focus="true"><X size={19}/></button>}
      {review ? <>
        <ExampleReaderNavigation copy={copy} navigation={navigation} onClose={onClose}/>
        <div className={styles.media}>
          <DiscoveryVideoPlayer key={id} detail={review} copy={copy} onComparisonPlayback={onComparisonPlayback}/>
          <header className={styles.heading}>
            <h2 id="example-reader-title">{review.title}</h2>
            <p className={styles.meta}>{review.engineLabel} · {review.durationSec} s</p>
          </header>
        </div>
      </> : current?.detail ? <ExampleReaderContent key={id} detail={current.detail} copy={copy} locale={locale} navigation={navigation} onClose={onClose} onComparisonPlayback={onComparisonPlayback}/> : <div className={styles.loading}>
        <p role="status">{current?.error ? copy.error : copy.loading}</p>
        {current?.error && <><button onClick={() => setRetry(value => value + 1)}>{copy.retry}</button><div className={styles.errorNavigation}>
          <button onClick={navigation.previous} disabled={!navigation.canPrevious || navigation.busy}><ChevronLeft size={16}/>{copy.previous}</button>
          <button onClick={navigation.next} disabled={!navigation.canNext || navigation.busy}>{copy.next}<ChevronRight size={16}/></button>
        </div></>}
      </div>}
      {navigationError && <p role="status" className={styles.navigationError}>{copy.navError}</p>}
    </section>
  </div>, document.body);
}
