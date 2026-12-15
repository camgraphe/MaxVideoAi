'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { authFetch } from '@/lib/authFetch';
import { moderationOutputs } from '@/lib/admin/moderation-media';
import { cueText, matchCue } from '@/lib/admin/review-cue';
import { surfaceLabel } from '@/lib/admin/quality-history';
import { qualityReasons, type reviewSelection } from '@/lib/admin/quality-review';
import { ReviewQuality, type useReviewQuality } from './ReviewQuality.client';
import { ReviewViewer, type ReviewHandle } from './ReviewViewer.client';
import type { ModerationVideo } from './moderation-types';
import { formatDate, isFailedVideo, reviewWaiting } from './moderation-table-utils';

type Selection = ReturnType<typeof reviewSelection>;
type Props = {
  entries: Selection;
  quality: ReturnType<typeof useReviewQuality>;
  onBack: () => void;
  onClose: () => void;
};

function ReplayItem({ entry, quality }: { entry: Selection[number]; quality: Props['quality'] }) {
  const { id, sample: { surface, cue } } = entry;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ModerationVideo | null | undefined>();
  const viewer = useRef<ReviewHandle>(null);
  const retry = () => { setResult(undefined); setAttempt(value => value + 1); };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // The creation may since have been hidden or deleted. Never replay a URL
    // retained in the original queue, or substitute another result.
    const load = async () => {
      const params = new URLSearchParams({ surface, jobId: id, bucket: 'all', limit: '1' });
      const response = await authFetch('/api/admin/videos/pending?' + params, { cache: 'no-store', signal });
      if (!response.ok) throw new Error();
      const page = await response.json();
      const item: ModerationVideo | undefined = page.ok && page.surface === surface &&
        page.videos?.find((row: ModerationVideo) => row.id === id);
      if (!item || isFailedVideo(item) || reviewWaiting(item)) throw new Error();
      if (!signal.aborted) setResult(item);
    };
    void load().catch(() => { if (!signal.aborted) setResult(null); });
    return () => controller.abort();
  }, [attempt, id, surface]);

  if (result === undefined) return <p role="status" className="ar-note">Chargement de la création…</p>;
  const outputs = result && moderationOutputs(result, surface);
  if (!result || !outputs?.some(output => !output.thumbnailOnly)) return <div className="ar-line">
    <p role="alert" className="ar-note">Aperçu indisponible. Le média peut avoir été retiré ou masqué.</p>
    <button className="ad-button" type="button" onClick={retry}><RefreshCw size={14}/>Réessayer</button>
  </div>;
  const initialCue = matchCue(cue, outputs);
  return <>
    {cue && !initialCue && <p className="review-issue">Les fichiers ont changé. Vérifie la variante avant de corriger ton avis.</p>}
    <ReviewViewer single controlsRef={viewer} initialCue={initialCue} video={result} items={[result]}
      surface={surface} onSelect={() => undefined} onRefresh={retry}/>
    <div className="qa-replay-meta">
      <ReviewQuality viewer={viewer} item={result} surface={surface} marks={quality.marks} onMark={quality.onMark}/>
      <span>{formatDate(result.createdAt)}</span>
    </div>
    {result.prompt && <p className="qa-replay-prompt">{result.prompt}</p>}
  </>;
}

/** Keep the sequence stable if the reviewer changes an opinion while stepping through it. */
export function ReviewReplay({ entries, quality, onBack, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const entry = entries[index];
  const { sample } = entry;
  const label = sample.mark === 'good' ? 'Réussi' : qualityReasons[sample.reason];
  return <AdminDrawer wide title={sample.model}
    subtitle={`${surfaceLabel(sample.surface)} · ${index + 1} sur ${entries.length}`} label="Résultat"
    onClose={onClose} previous={index > 0 ? () => setIndex(index - 1) : undefined}
    next={index + 1 < entries.length ? () => setIndex(index + 1) : undefined}>
    <div className="qa-report qa-replay">
      <div className="qa-replay-meta">
        <button type="button" className="ad-button" onClick={onBack}><ArrowLeft size={15}/>Retour au bilan</button>
        <span>Repère initial · {label}{sample.cue ? ' · ' + cueText(sample.cue) : ''}</span>
      </div>
      <ReplayItem key={entry.id} entry={entry} quality={quality}/>
    </div>
  </AdminDrawer>;
}
