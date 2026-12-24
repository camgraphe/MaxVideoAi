'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import type { BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { ToolImageComparison } from '../../ToolImageComparison.client';
import { backgroundSwatch } from '../_lib/background-swatches';
import styles from './cutout.module.css';

const file = '/assets/tools/cutout/motion-e1b08920ee83.mp4';
const width = 854;
const height = 480;

/** One silent display file packs the original, the returned foreground and
 * its alpha in three bands. One clock keeps both sides aligned, including on
 * browsers without WebM alpha playback. No canvas is read from private media. */
function painter(video: HTMLVideoElement, before: HTMLCanvasElement, after: HTMLCanvasElement) {
  const first = before.getContext('2d');
  const second = after.getContext('2d', { willReadFrequently: true });
  const matte = document.createElement('canvas');
  matte.width = width;
  matte.height = height;
  const alpha = matte.getContext('2d', { willReadFrequently: true });
  if (!first || !second || !alpha) throw new Error('Canvas unavailable');
  return () => {
    first.drawImage(video, 0, 0, width, height, 0, 0, width, height);
    second.drawImage(video, 0, height, width, height, 0, 0, width, height);
    alpha.drawImage(video, 0, height * 2, width, height, 0, 0, width, height);
    const frame = second.getImageData(0, 0, width, height);
    const mask = alpha.getImageData(0, 0, width, height).data;
    for (let i = 0; i < mask.length; i += 4) frame.data[i + 3] = mask[i];
    second.putImageData(frame, 0, 0);
  };
}

export function CutoutMotion({ locale, color, onClose }: { locale: string; color: Color; onClose(): void }) {
  const player = useRef<HTMLVideoElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const result = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'playing' | 'paused' | 'ended' | 'failed'>('loading');
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;

  useEffect(() => {
    const video = player.current;
    if (!video || !original.current || !result.current) return;
    let disposed = false;
    let id: number | null = null;
    const nativeFrames = typeof video.requestVideoFrameCallback === 'function';
    const cancel = () => {
      if (id !== null) {
        if (nativeFrames) video.cancelVideoFrameCallback(id);
        else cancelAnimationFrame(id);
      }
      id = null;
    };
    const fail = () => { if (!disposed) { cancel(); setState('failed'); } };
    let paint: () => void;
    try { paint = painter(video, original.current, result.current); } catch { fail(); return; }
    function draw() {
      if (disposed || !video || video.readyState < 2) return;
      try { paint(); } catch { fail(); }
    }
    function next() {
      cancel();
      if (disposed || !video || video.paused || video.ended) return;
      draw();
      id = nativeFrames ? video.requestVideoFrameCallback(next) : requestAnimationFrame(next);
    }
    function start() { setState('playing'); next(); }
    function pause() { cancel(); draw(); setState(video?.ended ? 'ended' : 'paused'); }
    function hide() { if (document.hidden) video?.pause(); }
    video.addEventListener('loadeddata', draw);
    video.addEventListener('playing', start);
    video.addEventListener('pause', pause);
    video.addEventListener('ended', pause);
    video.addEventListener('error', fail);
    document.addEventListener('visibilitychange', hide);
    video.play().catch(() => { if (!disposed && !video.error) setState('paused'); });
    return () => {
      disposed = true;
      cancel();
      video.removeEventListener('loadeddata', draw);
      video.removeEventListener('playing', start);
      video.removeEventListener('pause', pause);
      video.removeEventListener('ended', pause);
      video.removeEventListener('error', fail);
      document.removeEventListener('visibilitychange', hide);
      video.pause();
    };
  }, []);
  const playing = state === 'playing';
  const replay = state === 'ended';
  const Icon = playing ? Pause : replay ? RotateCcw : Play;
  const action = playing ? localize('Pause', 'Pause', 'Pausa') : replay ? localize('Replay', 'Revoir', 'Repetir') : localize('Play', 'Lire', 'Reproducir');
  return <div className={styles.motion}>
    <video ref={player} src={file} muted playsInline preload="none" aria-hidden="true" tabIndex={-1} />
    <ToolImageComparison className={styles.frame} background={backgroundSwatch(color, 28)}
      label={localize('Compare video backgrounds', 'Comparer les fonds vidéo', 'Comparar los fondos de video')}
      valueText={localize('{percent}% original video', '{percent} % de la vidéo d’origine', '{percent} % del video original')}
      before={<canvas ref={original} width={width} height={height} />}
      after={<canvas ref={result} width={width} height={height} />} />
    <button type="button" className={styles.close} onClick={onClose} aria-label={localize('Close example', 'Fermer l’exemple', 'Cerrar ejemplo')}><X size={17} /></button>
    {state === 'failed'
      ? <p role="alert" className={styles.legend}>{localize('Example unavailable', 'Exemple indisponible', 'Ejemplo no disponible')}</p>
      : <button type="button" className={styles.play} disabled={state === 'loading'} onClick={() => {
        if (playing) player.current?.pause();
        else void player.current?.play().catch(() => setState('failed'));
      }}><Icon size={15} aria-hidden />{state === 'loading' ? '…' : action}</button>}
  </div>;
}
