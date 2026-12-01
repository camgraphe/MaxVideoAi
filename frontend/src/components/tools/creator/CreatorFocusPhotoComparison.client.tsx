'use client';

import { useState } from 'react';
import { useLibrarySourceAccess } from '@/hooks/useLibrarySourceAccess';
import type { CreatorSource } from './creator-source-selection';
import { creatorWorkspaceCopy } from './creator-workspace-copy';
import { videoFocusWorkspaceCopy } from './video-focus-fix-workspace-copy';
import styles from './creator-workspace.module.css';

export function CreatorFocusPhotoComparison({ locale, source, resultUrl, onRetry }: {
  locale: string; source: CreatorSource; resultUrl: string; onRetry(): void;
}) {
  const copy = videoFocusWorkspaceCopy(locale), workspace = creatorWorkspaceCopy(locale);
  const access = useLibrarySourceAccess(source, source.url);
  const [position, setPosition] = useState(50);
  const [failedUrl, setFailedUrl] = useState<string>();
  if (access.pending) return <p className={styles.stageStatus} role="status">{workspace.loading}</p>;
  if (!access.url || (failedUrl && (failedUrl === access.url || failedUrl === resultUrl))) {
    return <p className={styles.error} role="alert">{workspace.previewError} <button type="button" onClick={() => {
      if (!access.url) access.retry();
      setFailedUrl(undefined);
      onRetry();
    }}>{workspace.retry}</button></p>;
  }
  return <div>
    <div className={`${styles.media} ${styles.photoComparison}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Compare exact private originals. */}
      <img src={resultUrl} alt={copy.after} onError={() => setFailedUrl(resultUrl)} />
      {/* eslint-disable-next-line @next/next/no-img-element -- Compare exact private originals. */}
      <img src={access.url} alt={copy.before} style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }} onError={() => {
        if (access.privateSource) access.onError();
        else setFailedUrl(access.url);
      }} />
      <div aria-hidden="true" className={styles.photoDivider} style={{ left: `${position}%` }} />
    </div>
    <div className={styles.photoComparisonControls}>
      <span>{copy.before}</span>
      <input type="range" min={0} max={100} value={position} aria-label={copy.divider} onChange={(event) => setPosition(Number(event.currentTarget.value))} />
      <span>{copy.after}</span>
    </div>
  </div>;
}
