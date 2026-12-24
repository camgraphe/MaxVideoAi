'use client';
import React, { useState } from 'react';
import { ArrowRight, ChevronDown, Download, Play } from 'lucide-react';
import Image from 'next/image';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardPlayback } from '../_lib/storyboard-lineage';
import { StoryboardPromptSample, type PromptSampleCopy } from '../_components/StoryboardPromptSample.client';
import { StoryboardSceneViewer, type ViewerCopy } from '../_components/StoryboardViewer.client';
import type { DrawExample } from './storyboard-draw';
import styles from './storyboard-guide.module.css';

const cuts = storyboardCuts(4);
const number = (index: number) => String(index + 1).padStart(2, '0');

export function StoryboardContinuationDemo({ story, copy }: { story: DrawExample; copy: ViewerCopy & PromptSampleCopy }) {
  const [preview, setPreview] = useState<{ start: number; play: boolean } | null>(null);
  const sequence = preview && storyboardPlayback(story.boards.map(({ id, src, directions }, i) => ({
    jobId: id, src, sheetAspect: 1672 / 941, count: 4, number: i + 1, start: 6 * i, end: 6 * (i + 1),
    directions, portrait: false, visual: true, cuts, previous: story.boards[i - 1]?.id,
  })));
  return <section className={styles.draw} id="continue-storyboard" aria-labelledby="storyboard-continue-title">
    <div className={styles.drawIntro}>
      <div>
        <h2 id="storyboard-continue-title">{story.heading}</h2>
        <p>{story.answer}</p>
      </div>
      <button type="button" aria-haspopup="dialog" className={styles.playBoth} onClick={() => setPreview({ start: 0, play: true })}>
        <Play size={18} fill="currentColor" aria-hidden />{story.playback}<span>12 s</span>
      </button>
    </div>
    <div className={styles.pair}>
      {story.boards.map((board, i) => {
        const times = cuts.map(t => 6 * i + t);
        return <React.Fragment key={board.id}>
          {i > 0 && <ArrowRight size={25} aria-hidden />}
          <figure>
            <h3><span>{story.board} {number(i)}</span> {board.name}</h3>
            <div className={styles.sheet}>
              <Image src={board.src} width={1672} height={941} sizes="(max-width: 760px) 94vw, (min-width: 1580px) 720px, 46vw"
                loading="lazy" alt={board.subject} />
              <div role="group" aria-label={board.name}>
                {board.directions.map((text, index) => <button key={text} type="button" aria-haspopup="dialog"
                  aria-label={`${story.board} ${i + 1} · ${copy.shotLabel} ${index + 1} · ${shotTime(times, index)} · ${text}`}
                  onClick={() => setPreview({ start: index + i * 4, play: false })} />)}
              </div>
            </div>
            <figcaption className={styles.drawCaption}>
              <p>{board.beat}</p>
              <details>
                <summary>{story.sample} <ChevronDown size={16} aria-hidden /></summary>
                <StoryboardPromptSample copy={copy} text={board.prompt} />
                <a download href={board.src}><Download size={16} aria-hidden />{story.download}</a>
              </details>
            </figcaption>
          </figure>
        </React.Fragment>;
      })}
    </div>
    <p className={styles.drawTiming}>{story.timing}</p>
    {preview && sequence && <StoryboardSceneViewer {...preview} copy={{ ...copy, boardLabel: story.board, series: story.title }}
      sequence={sequence} onClose={() => setPreview(null)} />}
  </section>;
}
