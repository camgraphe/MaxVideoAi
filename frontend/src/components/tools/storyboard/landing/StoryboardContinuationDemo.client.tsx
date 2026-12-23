'use client';
import React, { useState } from 'react';
import { Play } from 'lucide-react';
import Image from 'next/image';
import { HIGH_TIDE_SHEET } from '@/lib/storyboard-example';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardPlayback } from '../_lib/storyboard-lineage';
import { StoryboardSceneViewer, type ViewerCopy } from '../_components/StoryboardViewer.client';
import styles from './storyboard-guide.module.css';

const src = '/assets/tools/atelier-v1/high-tide-passenger.webp';
const times = storyboardCuts(8);
const cumulative = times.map(t => 10 + t);

type Props = {
  title: string;
  alt: string;
  first: string[];
  next: readonly string[];
  copy: ViewerCopy & { playback: string; boardLabel: string; series: string };
};

export function StoryboardContinuationDemo({ title, first, next, alt, copy }: Props) {
  const [preview, setPreview] = useState<{ start: number; play: boolean } | null>(null);
  const sequence = preview && storyboardPlayback([
    { jobId: 'high-tide', src: HIGH_TIDE_SHEET, sheetAspect: 1920 / 800, count: 6, number: 1, start: 0, end: 10,
      directions: first, portrait: false, visual: true, cuts: storyboardCuts(6) },
    { jobId: 'passenger', previous: 'high-tide', src, sheetAspect: 1672 / 941, count: 8, number: 2, start: 10, end: 25,
      directions: [...next], portrait: false, visual: true, cuts: times },
  ]);
  return <figure className={styles.sequence}>
    <div className={styles.passenger}>
      <Image src={src} width={1672} height={941} sizes="(max-width: 860px) 94vw, (min-width: 1348px) 706px, 52vw" loading="lazy" alt={alt} />
      <div className={styles.strip} role="group" aria-label={title}>
        {next.map((text, index) => <button key={text} type="button" aria-haspopup="dialog"
          aria-label={`${copy.shotLabel} ${index + 1} · ${shotTime(cumulative, index)} · ${text}`}
          onClick={() => setPreview({ start: index + 6, play: false })}>
          <span>{String(index + 1).padStart(2, '0')}<small>{shotTime(cumulative, index)}</small></span>
        </button>)}
      </div>
    </div>
    <figcaption className={styles.double}>
      <span>{title} · 10–25 s</span>
      <button type="button" aria-haspopup="dialog" onClick={() => setPreview({ start: 0, play: true })}>
        <Play size={16} aria-hidden />{copy.playback} · 25 s
      </button>
    </figcaption>
    {preview && sequence && <StoryboardSceneViewer {...preview} copy={copy} sequence={sequence} onClose={() => setPreview(null)} />}
  </figure>;
}
