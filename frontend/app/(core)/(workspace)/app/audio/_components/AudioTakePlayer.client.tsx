'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Repeat, SkipBack, Volume1, VolumeX } from 'lucide-react';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import styles from './audio-take-player.module.css';

function clock(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':');
}
type Props = {
  source: string; seconds?: number | null; label: string; line?: string | null;
  peaks?: number[]; locale: string; copy: AudioCreationCopy;
  compact?: boolean; onSourceError?(): void;
};

/** Browser media time owns playback. A plain progress bar replaces missing legacy measurements. */
export function AudioTakePlayer(props: Props) {
  return <TakeTransport key={props.source} {...props} />;
}

function TakeTransport({ source, seconds, label, line, peaks, locale, copy, compact, onSourceError }: Props) {
  const ref = useRef<HTMLAudioElement>(null);
  const pendingSeek = useRef<number | null>(null);
  useEffect(() => {
    const audio = ref.current;
    if (audio && audio.getAttribute('src') !== source) audio.setAttribute('src', source);
    return () => {
      if (!audio) return;
      if (!audio.paused) audio.pause();
      audio.removeAttribute('src');
    };
  }, [source]);
  const text = audioConsoleCopy(locale);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [now, setNow] = useState(0);
  const [total, setTotal] = useState(0);
  const duration = total || (seconds && Number.isFinite(seconds) && seconds > 0 ? seconds : 0);
  const seek = (value: number) => {
    const audio = ref.current;
    if (!audio || !duration) return;
    const target = Math.min(duration, Math.max(0, value));
    // Keep preload=none for a user positioning the cursor before the first Play.
    if (!audio.readyState) pendingSeek.current = target;
    else audio.currentTime = target;
    setNow(target);
  };
  const toggle = async () => {
    const audio = ref.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    if (failed) audio.load();
    setFailed(false);
    try { await audio.play(); }
    catch (error) { if ((error as Error)?.name !== 'AbortError') setFailed(true); }
  };
  const path = useMemo(() => {
    if (!Array.isArray(peaks) || peaks.length !== 240 || peaks.some(n => !Number.isFinite(n) || n < 0 || n > 100)) return '';
    return peaks.map((p, index) => {
      const height = Math.max(2, Math.round(p * .9));
      return `M${index * 3 + 1} ${50 - height / 2}v${height}`;
    }).join('');
  }, [peaks]);
  const progress = `${duration ? Math.min(1, now / duration) * 100 : 0}%`;
  const PlayIcon = playing ? Pause : Play;
  const VolumeIcon = muted ? VolumeX : Volume1;
  const action = playing ? text.pause : copy.listen;
  const element = (
    <audio hidden ref={ref} src={source} preload="none" loop={loop} muted={muted} aria-label={compact ? label : copy.output}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); setFailed(true); onSourceError?.(); }}
      onTimeUpdate={event => { if (pendingSeek.current === null) setNow(event.currentTarget.currentTime); }}
      onEnded={() => { setPlaying(false); setNow(0); }}
      onLoadedMetadata={event => {
        const audio = event.currentTarget;
        const actual = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
        setTotal(actual);
        if (pendingSeek.current !== null) {
          const position = Math.min(actual, pendingSeek.current);
          pendingSeek.current = null;
          audio.currentTime = position;
          setNow(position);
        }
      }} />
  );
  const track = (
    <div className={styles.wave}>
      {path ? <svg viewBox="0 0 720 100" preserveAspectRatio="none" aria-hidden><path d={path} /></svg> : <div className={styles.rail} />}
      <div className={styles.progress} style={{ clipPath: `inset(0 calc(100% - ${progress}) 0 0)` }}>
        {path ? <svg viewBox="0 0 720 100" preserveAspectRatio="none" aria-hidden><path d={path} /></svg> : <div className={styles.rail} />}
      </div>
      <div className={styles.needle} style={{ left: progress }} />
      <input type="range" min="0" max={duration || 1} value={now} step=".01" disabled={!duration}
        aria-label={compact ? `${text.seek} · ${label}` : text.seek} aria-valuetext={clock(now)} onChange={event => seek(event.currentTarget.valueAsNumber)} />
    </div>
  );
  if (compact) return <div className={styles.inline}>
    {element}
    <button type="button" aria-label={`${action} · ${label}`} title={action} onClick={() => void toggle()}>
      <PlayIcon size={16} fill="currentColor" aria-hidden />
    </button>
    {track}
    {duration > 0 && <time>{now > 0 && <>{clock(now)} / </>}{clock(duration)}</time>}
    {failed && !onSourceError && <p role="status">{text.unavailable}</p>}
  </div>;
  return <div className={styles.transport}>
    {element}
    <div className={styles.keys}>
      <button type="button" aria-label={text.restart} title={text.restart} onClick={() => seek(0)} disabled={!duration}><SkipBack size={17} fill="currentColor" aria-hidden /></button>
      <button type="button" className={styles.play} aria-label={action} title={action}
        onClick={() => void toggle()}><PlayIcon size={20} fill="currentColor" aria-hidden /></button>
      <button type="button" aria-label={text.loop} aria-pressed={loop} title={text.loop} onClick={() => setLoop(!loop)}><Repeat size={17} aria-hidden /></button>
    </div>
    <div className={styles.display}>
      <div className={styles.readout}>
        <strong>{label}</strong>
        <span title={line || undefined}>{line}</span>
        <time>{clock(now)} <span>/ {duration ? clock(duration) : '–:––'}</span></time>
      </div>
      {track}
    </div>
    <button className={styles.volume} type="button" aria-label={text.volume} aria-pressed={!muted} title={text.volume}
      onClick={() => setMuted(!muted)}><VolumeIcon size={20} aria-hidden /></button>
    {failed && <p role="status">{text.unavailable}</p>}
  </div>;
}
