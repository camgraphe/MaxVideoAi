'use client';

import { lazy, Suspense, useState } from 'react';
import { Scissors } from 'lucide-react';
import { useLibrarySourceAccess } from '@/hooks/useLibrarySourceAccess';
import { CREATOR_FOCUS_DURATION, type CreatorSegment } from '@/lib/toolbox/creator-tools';
import { videoExcerptCopy } from '@/lib/video-excerpt-copy';
import type { VideoExcerptLimits } from '@/lib/video-excerpt';
import type { CreatorSource } from './creator-source-selection';
import { videoFocusWorkspaceCopy } from './video-focus-fix-workspace-copy';
import styles from './creator-workspace.module.css';

const Selector = lazy(() => import('@/components/media/VideoExcerptSelector.client')
  .then(({ VideoExcerptSelector }) => ({ default: VideoExcerptSelector })));
const limits: VideoExcerptLimits = {
  sourceFieldId: 'source', minDurationSec: CREATOR_FOCUS_DURATION.min,
  maxDurationSec: CREATOR_FOCUS_DURATION.maxSegmentSeconds, maxSizeMB: 100, durationPolicy: 'source_video',
};

export function VideoFocusExcerpt({ locale, source, range, disabled, onChange }: {
  locale: string; source: CreatorSource; range?: CreatorSegment; disabled: boolean;
  onChange(range?: CreatorSegment): void;
}) {
  const copy = videoFocusWorkspaceCopy(locale), excerpt = videoExcerptCopy(locale);
  const access = useLibrarySourceAccess(source, source.url);
  const [open, setOpen] = useState(false);
  const [measuredDuration, setMeasuredDuration] = useState<number>();
  const [failedUrl, setFailedUrl] = useState<string>();
  const duration = source.durationSec ?? measuredDuration;
  const loading = open && !access.retired && !access.unavailable && (!access.url || (duration === undefined && failedUrl !== access.url));
  const failed = open && (access.unavailable || access.retired || Boolean(access.url && duration === undefined && failedUrl === access.url));
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const close = () => setOpen(false);
  return <div className={styles.focusExcerpt}>
    <button className={styles.adaptPassage} type="button" disabled={disabled || access.retired} aria-expanded={open} onClick={(event) => {
      event.currentTarget.focus();
      if (access.unavailable) access.retry();
      setFailedUrl(undefined); setOpen(true);
    }}><Scissors size={15} aria-hidden="true" />{range ? copy.editClip : excerpt.choose}</button>
    {range ? <>
      <small aria-live="polite">{copy.clip} · {format.format(range.startSec)}–{format.format(range.endSec)} s</small>
      {(duration === undefined || duration <= CREATOR_FOCUS_DURATION.max) ? <button className={styles.wholeVideo} type="button" disabled={disabled} onClick={() => onChange()}>{copy.whole}</button> : null}
    </> : null}
    {loading ? <p role="status">{excerpt.loadingPreview} <button type="button" onClick={close}>{excerpt.cancel}</button></p> : null}
    {failed ? <p role="alert">{excerpt.source} <button type="button" onClick={close}>{excerpt.close}</button></p> : null}
    {loading && access.url ? <video key={access.url} src={access.url} hidden preload="metadata"
      onLoadedMetadata={({ currentTarget }) => {
        if (Number.isFinite(currentTarget.duration) && currentTarget.duration > 0) setMeasuredDuration(currentTarget.duration);
        else setFailedUrl(access.url);
      }} onError={() => {
        setFailedUrl(access.url);
        if (access.privateSource) access.onError();
      }} /> : null}
    {open && access.url && duration !== undefined && !access.retired ? <Suspense fallback={<p role="status">{excerpt.loadingPreview} <button type="button" onClick={close}>{excerpt.cancel}</button></p>}>
      <Selector locale={locale} hint={copy.excerptHint} previewUrl={access.url} durationSec={duration} limits={limits}
        initialRange={range ?? { startSec: 0, endSec: Math.min(duration, CREATOR_FOCUS_DURATION.maxSegmentSeconds) }}
        onCancel={close} onApply={async (selection) => { if (!disabled) onChange(selection); close(); }} />
    </Suspense> : null}
  </div>;
}
