'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Maximize2, Play } from 'lucide-react';
import Image from 'next/image';
import { HIGH_TIDE_SHEET, type StoryboardExample } from '@/lib/storyboard-example';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { StoryboardExampleViewer, type ViewerCopy } from '../_components/StoryboardViewer.client';
import styles from './storyboard-guide.module.css';

type Props = {
  scene: StoryboardExample;
  labels: ViewerCopy & { previous: string; next: string; shots: string; enlarge: string; nextBoard: string };
};

const cuts = storyboardCuts(6);

export function StoryboardSequence({ scene, labels }: Props) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<{ start: number; play: boolean } | null>(null);
  const shot = scene.shots[index];
  const count = scene.shots.length;
  const move = (offset: number) => setIndex(current => (current + offset + count) % count);
  return (
    <figure className={styles.sequence}>
      <div className={styles.still}>
        <Image src={HIGH_TIDE_SHEET} alt={scene.subject} fill priority
          sizes="(max-width: 860px) 94vw, (min-width: 1348px) 830px, 60vw" />
        <div className={styles.strip} role="group" aria-label={labels.shots}>
          {scene.shots.map((item, i) => <button key={item.src} type="button" onClick={() => setIndex(i)}
            aria-pressed={i === index} aria-label={`${i + 1} · ${item.label} · ${shotTime(cuts, i)}`} onKeyDown={event => {
              const offset = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 } as Record<string, number>)[event.key];
              if (!offset) return;
              event.preventDefault();
              const next = (i + offset + count) % count;
              setIndex(next);
              event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
            }}>
            <span>{String(i + 1).padStart(2, '0')}<small>{shotTime(cuts, i)}</small></span>
          </button>)}
        </div>
      </div>
      <figcaption className={styles.legend}>
        <div aria-live="polite" aria-atomic="true">
          <div className={styles.shot}><span>{String(index + 1).padStart(2, '0')} · {shotTime(cuts, index)}</span>{shot.label}</div>
          <p>{shot.beat}</p>
          <small>{scene.title} · {labels.exampleLabel} · <a href="#continue-storyboard">{labels.nextBoard}</a></small>
        </div>
        <div className={styles.arrows}>
          <button type="button" className={styles.play} onClick={() => setViewer({ start: 0, play: true })} aria-haspopup="dialog">
            <Play size={16} aria-hidden />{labels.play} · 10 s
          </button>
          <button type="button" aria-label={labels.enlarge} aria-haspopup="dialog" onClick={() => setViewer({ start: index, play: false })}>
            <Maximize2 size={17} aria-hidden />
          </button>
          <button type="button" aria-label={labels.previous} onClick={() => move(-1)}><ArrowLeft size={18} aria-hidden /></button>
          <button type="button" aria-label={labels.next} onClick={() => move(1)}><ArrowRight size={18} aria-hidden /></button>
        </div>
      </figcaption>
      {viewer && <StoryboardExampleViewer {...viewer} example={scene} sheet={HIGH_TIDE_SHEET} cuts={cuts} copy={labels}
        durationSec={10} onClose={() => setViewer(null)} />}
    </figure>
  );
}
