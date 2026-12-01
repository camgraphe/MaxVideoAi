'use client';
import { useEffect, useRef, useState } from 'react';
import { useLibrarySourceAccess } from '@/hooks/useLibrarySourceAccess';
import type { CreatorSegment } from '@/lib/toolbox/creator-tools';
import type { CreatorSource } from './creator-source-selection';
import { Upload } from 'lucide-react';
import { creatorWorkspaceCopy } from './creator-workspace-copy';
import styles from './creator-workspace.module.css';
/** Private media uses its original URL and native, manual playback. No public optimizer. */
export function CreatorMediaPreview({ locale, url: original, source, kind, poster: originalPoster, name, segment, unavailable = false, onRetry }: { locale: string; url?: string; source?: CreatorSource; kind: 'image' | 'video' | 'audio'; poster?: string | null; name?: string; segment?: CreatorSegment; unavailable?: boolean; onRetry?(): void }) {
  const access = useLibrarySourceAccess(source, original, originalPoster);
  const { poster } = access;
  const url = access.url && segment ? `${access.url.split('#')[0]}#t=${segment.startSec},${segment.endSec}` : access.url;
  const player = useRef<HTMLMediaElement>(null);
  useEffect(() => { const node = player.current; if (node && url && node.getAttribute('src') !== url) node.setAttribute('src', url); return () => { if (node) { if (!node.paused) node.pause(); node.removeAttribute('src'); } }; }, [url]);
  const retry = source && access.privateSource ? access.retry : onRetry;
  const fail = () => { if (source && access.privateSource) access.onError(); else setFailed(url ?? null); };
  const [failed, setFailed] = useState<string | null>(null), copy = creatorWorkspaceCopy(locale);
  const failure = <p className={styles.error} role="alert">{copy.previewError}{retry ? <button type="button" onClick={retry}>{copy.retry}</button> : null}</p>;
  function keepPassage(video: HTMLVideoElement, playing = false) {
    if (!segment) return;
    if (video.currentTime < segment.startSec || (playing && video.currentTime >= segment.endSec - 0.001)) video.currentTime = segment.startSec;
    else if (video.currentTime > segment.endSec) { video.pause(); video.currentTime = segment.endSec; }
  }
  if (access.retired) return null;
  if (unavailable || access.unavailable) return failure;
  if (!url) return <div className={styles.media}><div className={styles.empty}><Upload size={28} aria-hidden="true" /><p>{copy.sourceHint}</p></div></div>;
  return <><div className={styles.media}>
    {kind === 'image' ? /* eslint-disable-next-line @next/next/no-img-element -- Private original; public optimization is forbidden. */
      <img src={url} alt={name ?? copy.source} onError={fail} />
      : kind === 'video' ? <video ref={player as React.Ref<HTMLVideoElement>} key={url} src={url} poster={poster ?? undefined} controls preload="none" playsInline onError={fail}
        onPlay={segment ? event => keepPassage(event.currentTarget, true) : undefined}
        onSeeked={segment ? event => keepPassage(event.currentTarget) : undefined}
        onTimeUpdate={segment ? event => keepPassage(event.currentTarget) : undefined} />
        : <audio ref={player as React.Ref<HTMLAudioElement>} key={url} src={url} controls preload="none" onError={fail} />}
  </div>{failed === url ? failure : null}</>;
}
