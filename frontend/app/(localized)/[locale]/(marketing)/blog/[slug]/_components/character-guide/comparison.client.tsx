'use client';

import Image from 'next/image';
import { ArrowLeftRight, Pause, Play, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePublicVideoControls } from '@/components/media/usePublicVideoControls';
import type { AppLocale } from '@/i18n/locales';
import s from './guide.module.css';

const labels = {
  en: ['Original', 'Edited', 'Compare', 'Play both', 'Pause', 'Retry'],
  fr: ['Original', 'Retouche', 'Comparer', 'Lire les deux', 'Pause', 'Réessayer'],
  es: ['Original', 'Edición', 'Comparar', 'Reproducir ambos', 'Pausa', 'Reintentar'],
};
const clips = {
  popcorn: { prefix: 'p', times: ['0.5', '1.65', '3.25'], split: 26 },
  gorilla: { prefix: 'g', times: ['1.18', '11.4', '14.94'], split: 50 },
};
const base = '/assets/blog/sol/';

// Each silent source contains two aligned 896 × 504 views on the same media clock.
export function Comparison({ locale, name }: { locale: AppLocale; name: keyof typeof clips }) {
  const { prefix, times, split } = clips[name];
  const [before, after, compare, play, stop, retry] = labels[locale];
  const [cut, setCut] = useState(split);
  const [still, setStill] = useState<number | null>(1);
  const [ready, setReady] = useState(false);
  const src = base + name + '.mp4';
  const display = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { videoRef, events, isPlaying, togglePlayback, pause, terminalError } = usePublicVideoControls(
    src,
    'comparison',
    'original',
    display,
  );
  const frame = times[still ?? 1];
  useEffect(() => {
    const video = videoRef.current;
    const target = canvas.current;
    const ctx = target?.getContext('2d');
    if (!video || !target || !ctx || still !== null) return;
    let animation = 0;
    let displayed = false;
    const draw = () => {
      if (video.readyState >= 2 && video.videoWidth) {
        const { width: w, height: h } = target;
        const x = Math.round((w * cut) / 100);
        if (x) ctx.drawImage(video, 0, 0, x, h, 0, 0, x, h);
        if (x < w) ctx.drawImage(video, w + x, 0, w - x, h, x, 0, w - x, h);
        if (!displayed) {
          displayed = true;
          setReady(true);
        }
      }
      if (isPlaying) animation = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animation);
  }, [cut, isPlaying, still, videoRef]);

  function select(index: number) {
    pause();
    setStill(index);
    setReady(false);
  }
  function toggle() {
    const node = videoRef.current;
    if (node && (node.ended || still !== null) && node.readyState >= 1) node.currentTime = 0;
    setStill(null);
    togglePlayback();
  }
  return (
    <div className={s.comparison}>
      <div className={s.splitter} ref={display} style={{ '--cut': cut + '%' } as CSSProperties}>
        <Image
          fill
          sizes="(min-width: 900px) 620px, 94vw"
          src={base + prefix + 'old-' + frame + '.webp'}
          alt={before}
        />
        <Image fill sizes="(min-width: 900px) 620px, 94vw" src={base + prefix + 'new-' + frame + '.webp'} alt={after} />
        <video ref={videoRef} muted playsInline src={src} {...events} preload="none" aria-hidden="true" />
        <canvas hidden={!ready || terminalError} ref={canvas} width="896" height="504" aria-hidden="true" />
        <div className={s.rule}>
          <ArrowLeftRight size={20} aria-hidden />
        </div>
        <span>{before}</span>
        <span>{after}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={cut}
          aria-label={compare + ' · ' + name}
          aria-valuetext={before + ' ' + cut + '%'}
          onChange={(event) => setCut(Number(event.currentTarget.value))}
        />
      </div>
      <div className={s.transport}>
        <button type="button" onClick={toggle}>
          {terminalError ? <RotateCw size={16} /> : isPlaying ? <Pause size={16} /> : <Play size={16} />}
          {terminalError ? retry : isPlaying ? stop : play}
        </button>
        {times.map((t, i) => (
          <button type="button" key={t} aria-pressed={i === still} onClick={() => select(i)}>
            {locale === 'en' ? t : t.replace('.', ',')} s
          </button>
        ))}
      </div>
    </div>
  );
}
