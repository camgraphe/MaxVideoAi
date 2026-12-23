'use client';
import dynamic from 'next/dynamic';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ChevronDown, Clapperboard, Film, ScanFace, Video, X } from 'lucide-react';
import { FEATURES } from '@/content/feature-flags';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import { audioHandoffAsset, audioVideoTargets, stageAudioVideoHandoff, type AudioVideoMode } from '@/lib/audio-result-continuation';
import { stageMediaHandoff } from '@/lib/media-handoff';
import { resolveMediaContinuationOriginal } from '@/lib/video-continuation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import styles from './audio-creation.module.css';

const StudioMediaAction = dynamic(() => import('@/components/library/StudioMediaAction.client').then(module => module.StudioMediaAction));

type Props = { userId: string; locale: string; copy: AudioCreationCopy; jobId: string; url: string; lipSync: boolean };
type Destination = AudioVideoMode | 'lip-sync';

export function AudioResultDestinations(props: Props) {
  const [visible, setVisible] = useState(false);
  const title = audioConsoleCopy(props.locale).next;
  return <>
    <button className={styles.next} type="button" aria-haspopup="dialog" aria-expanded={visible}
      onClick={() => setVisible(true)}>{title}<ArrowUpRight size={16} aria-hidden /></button>
    {visible && <DestinationDialog {...props} title={title} onDismiss={() => setVisible(false)} />}
  </>;
}

function DestinationDialog({ userId, locale, copy, jobId, url, lipSync, title, onDismiss }: Props & { title: string; onDismiss(): void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const current = modal.current;
    current?.showModal();
    return () => current?.close();
  }, []);

  const router = useRouter();
  const active = useRef<AbortController | null>(null);
  const [pending, setPending] = useState<Destination | null>(null);
  const [excerpt, setExcerpt] = useState<{ mode: AudioVideoMode; maxDurationSec?: number | null } | null>(null);
  const [error, setError] = useState('');
  useLayoutEffect(() => () => { active.current?.abort(); active.current = null; }, [userId, jobId, url]);
  const output = { id: jobId, kind: 'audio' as const, jobId, url };

  async function open(destination: Destination, confirmedExcerpt = false) {
    if (active.current || (destination === 'lip-sync' && !lipSync)) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setExcerpt(null);
    setError('');
    setPending(destination);
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let unavailable = copy.destinationError;
    try {
      const original = audioHandoffAsset(await resolveMediaContinuationOriginal({ ...output, source: 'gallery' },
        (path, init) => ownedAuthFetch(path, userId, { ...init, signal, cache: 'no-store' })));
      signal.throwIfAborted();
      const token = crypto.randomUUID();
      if (destination === 'lip-sync') {
        router.push(stageMediaHandoff(window.sessionStorage, userId, original, destination, token));
        return;
      }
      unavailable = copy.videoUnavailable;
      const response = await ownedAuthFetch('/api/engines', userId, { cache: 'no-store', signal });
      const data = await response.json();
      signal.throwIfAborted();
      if (!response.ok || !data?.ok || data.degraded || !Array.isArray(data.engines)) throw new Error('Unavailable catalog');
      const [target] = audioVideoTargets(data.engines, original, destination);
      if (!target) throw new Error('No matching model');
      if (target.needsExcerpt && (!confirmedExcerpt || excerpt?.mode !== destination || excerpt.maxDurationSec !== target.maxDurationSec)) {
        setExcerpt({ mode: destination, maxDurationSec: target.maxDurationSec });
        return;
      }
      unavailable = copy.error;
      router.push(stageAudioVideoHandoff(window.sessionStorage, userId, original, target.engine, destination, token));
    } catch {
      if (active.current === controller) setError(unavailable);
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) { active.current = null; setPending(null); }
    }
  }

  return <dialog className={styles.videoDialog} ref={modal} aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); onDismiss(); }}>
    <header>
      <h2 id={heading}>{title}</h2>
      <button type="button" aria-label={copy.close} onClick={onDismiss}><X size={18} aria-hidden /></button>
    </header>
    <div className={styles.destinations}>
    {FEATURES.studio.maxVideoAiEditor && <StudioMediaAction output={output} locale={locale} userId={userId} startAudioAtZero
      summary={<><Clapperboard size={18} aria-hidden /><span>{copy.originalTrack}<small>{copy.originalHint}</small></span><ChevronDown size={16} aria-hidden /></>} />}
    <button type="button" disabled={!!pending} aria-busy={pending === 'a2v'} onClick={() => void open('a2v')}>
      <Film size={18} aria-hidden /><span>{copy.animateAudio}<small>{copy.animateHint}</small></span><ArrowUpRight size={16} aria-hidden />
    </button>
    {lipSync && <button type="button" disabled={!!pending} aria-busy={pending === 'lip-sync'} onClick={() => void open('lip-sync')}>
      <ScanFace size={18} aria-hidden /><span>{copy.lipSync}<small>{copy.lipSyncHint}</small></span><ArrowUpRight size={16} aria-hidden />
    </button>}
    <button type="button" disabled={!!pending} aria-busy={pending === 'ref2v'} onClick={() => void open('ref2v')}>
      <Video size={18} aria-hidden /><span>{copy.videoRef}<small>{copy.videoHint}</small></span><ArrowUpRight size={16} aria-hidden />
    </button>
    {excerpt && <div className={styles.excerpt}>
      <p role="status">{copy.excerptHint}{excerpt.maxDurationSec ? ` · ${excerpt.maxDurationSec} s max.` : ''}</p>
      <button type="button" onClick={() => void open(excerpt.mode, true)}>{copy.chooseExcerpt}</button>
      <button type="button" onClick={() => setExcerpt(null)}>{copy.close}</button>
    </div>}
    {pending && <p role="status">{copy.loading}</p>}
    {error && <p role="alert">{error}</p>}
    </div>
  </dialog>;
}
