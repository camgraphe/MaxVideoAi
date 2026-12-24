'use client';

import React, { useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Download, Maximize2, Pause, Play, Replace, RotateCcw } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import { storyboardExample, type StoryboardExample } from '@/lib/storyboard-example';
import { buildStoryboardGeneratorPrompt } from '@/lib/storyboard-generator-handoff';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { StoryboardExampleViewer, type ViewerCopy } from '../_components/StoryboardViewer.client';
import { StoryboardTiming, shotNumber, timecode } from '../_components/StoryboardTiming.client';
import { useStoryboardPlayback } from '../_hooks/useStoryboardPlayback';
import type { WalkthroughLabels } from './storyboard-walkthrough';
import { StoryboardSampleFrame } from './StoryboardSampleFrame';
import styles from './storyboard-guide.module.css';

type Props = {
  locale: string;
  scene: StoryboardExample;
  labels: ViewerCopy & WalkthroughLabels & {
    previous: string; next: string; shots: string; enlarge: string;
    create: string; tryScene: string; heading: readonly string[]; intro: string;
  };
  navigation: ReactNode;
  steps: ReactNode;
};
const original = storyboardCuts(6);

export function StoryboardSequence({ locale, scene: initial, labels: c, navigation, steps }: Props) {
  const [rescue, setRescue] = useState(false);
  const scene = useMemo(() => rescue ? storyboardExample(locale, 6, true) : initial, [locale, rescue, initial]);
  const sheet = storyboardSampleSheet(6, false, rescue).src;
  const [cuts, setCuts] = useState(original);
  const player = useStoryboardPlayback(cuts);
  const { index, playing } = player;
  const [reviewing, setReviewing] = useState(false);
  const select = (i: number) => { setReviewing(true); player.select(i); };
  const seek = (t: number) => { setReviewing(true); player.seek(t); };
  const toggle = () => { setReviewing(true); player.toggle(); };
  const [viewer, setViewer] = useState<number | null>(null);
  const shot = scene.shots[index];
  const count = scene.shots.length;
  const move = (offset: number) => select((index + offset + count) % count);
  const changed = cuts.some((t, i) => original[i] !== t);
  const edit = `/app/tools/storyboard?example=high-tide&lang=${locale}` + (rescue ? '&revision=rescue' : '') + (changed ? '&cuts=' + cuts.join(',') : '');
  const prompt = useMemo(() => buildStoryboardGeneratorPrompt({
    subject: scene.subject, directions: scene.directions, layout: 'visual',
    orientation: 'landscape', frameCount: 6, durationSec: 10, cuts, targetModel: 'universal',
  }), [cuts, scene]);

  return <>
    <section className={styles.cinema} aria-labelledby="storyboard-maker">
      <div className={styles.hero}>
        {!reviewing && <div className={styles.backdrop}>
          <Image src={initial.shots[0].src} alt={initial.shots[0].beat} fill priority
            sizes="(max-width: 760px) 100vw, (min-width: 1800px) 1440px, 80vw"
            style={{ objectPosition: initial.shots[0].position }} />
        </div>}
        <div className={styles.wrap}>
          {navigation}
          <div className={styles.lead}>
            {reviewing && <div className={styles.live} data-storyboard-preview={index + 1}>
              <StoryboardSampleFrame live index={index} rescue={rescue} alt={shot.beat}
                sizes="(max-width: 760px) 190vw, (min-width: 1500px) 1536px, 100vw" />
            </div>}
            <h1 id="storyboard-maker">{c.heading[0]} <span>{c.heading[1]}</span></h1>
            <p>{c.intro}</p>
            <div className={styles.actions}>
              <Link href={`/app/tools/storyboard?lang=${locale}`} prefetch={false} data-analytics-event="tool_cta_click"
                data-analytics-tool-name="storyboard" data-analytics-tool-surface="public" data-analytics-cta-location="hero">
                {c.create}<ArrowUpRight size={19} aria-hidden />
              </Link>
              <Link href={edit} prefetch={false} data-analytics-event="tool_cta_click" data-analytics-tool-name="storyboard"
                data-analytics-tool-surface="public" data-analytics-cta-location="example">{c.tryScene}</Link>
            </div>
          </div>
        </div>
      </div>
      <figure className={styles.wrap}>
        <figcaption className={styles.player}>
          <button type="button" className={styles.play} onClick={toggle} aria-label={playing ? c.pause : c.play}>
            {playing ? <Pause size={17} fill="currentColor" aria-hidden /> : <Play size={17} fill="currentColor" aria-hidden />}
          </button>
          <strong>{scene.title}</strong>
          <span role="timer">{timecode(player.time)} <i>/ {timecode(player.end)}</i></span>
          <p aria-live={playing ? 'off' : 'polite'}>{shot.beat}</p>
          <div className={styles.arrows}>
            <button type="button" aria-label={c.previous} onClick={() => move(-1)}><ChevronLeft /></button>
            <button type="button" aria-label={c.next} onClick={() => move(1)}><ChevronRight /></button>
            <button type="button" aria-label={c.enlarge} aria-haspopup="dialog" onClick={() => { player.pause(); setViewer(index); }}>
              <Maximize2 size={20} aria-hidden />
            </button>
          </div>
        </figcaption>
        <div className={styles.strip} role="group" aria-label={c.shots} data-storyboard-shots>
          {scene.shots.map((item, i) => <button key={item.src} type="button" data-revised={rescue && (i === 2 || i === 4)} onClick={() => select(i)}
            aria-pressed={i === index} aria-label={`${c.shotLabel} ${i + 1} · ${item.label} · ${shotTime(cuts, i)}`} onKeyDown={event => {
              const offset = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 } as Record<string, number>)[event.key];
              if (!offset) return;
              event.preventDefault();
              const next = (i + offset + count) % count;
              select(next);
              event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
            }}>
            <StoryboardSampleFrame index={i} rescue={rescue}
              sizes="(min-width: 1580px) 480px, (min-width: 761px) 31vw, 63vw" />
            <span className={styles.caption}><b>{shotNumber(i + 1)}</b>{item.label}</span>
          </button>)}
        </div>
        <StoryboardTiming player={{ ...player, select, seek }} cuts={cuts} copy={c} onChange={setCuts}
          onDrag={active => { if (active) setReviewing(true); }} />
        <div className={styles.try}>
          <button type="button" className={styles.tryEdit} aria-pressed={rescue} data-try-retouch
            onClick={() => { player.pause(); setRescue(!rescue); select(2); }}>
            {rescue ? <RotateCcw size={16}/> : <Replace size={16}/>}{rescue ? c.restore : c.previewEdit}
          </button>
          <span aria-live="polite">{rescue ? c.editNote : c.follow}</span>
          {changed && <button type="button" onClick={() => setCuts(original)}><RotateCcw size={14} />{c.resetCuts}</button>}
          <a href="#video-prompt">{c.seePrompt} <ArrowDown size={15}/></a>
        </div>
        {viewer !== null && <StoryboardExampleViewer start={viewer} play={false} example={scene} sheet={sheet} cuts={cuts} copy={c}
          durationSec={10} onClose={() => setViewer(null)} />}
      </figure>
    </section>
    <section className={styles.guide}>
      <div>{steps}<a href="#continue-storyboard">{c.nextStory}<ArrowDown size={16}/></a></div>
      <TimedScript labels={c} scene={scene} index={index} prompt={prompt} cuts={cuts} select={select} edit={edit} />
    </section>
  </>;
}

function TimedScript({ labels: c, scene, index, select, cuts, prompt, edit }: {
  labels: Props['labels']; scene: StoryboardExample; index: number; select: (i: number) => void; cuts: number[]; prompt: string; edit: string;
}) {
  const [last, setLast] = useState<{ prompt: string; copied: boolean }>();
  const full = useRef<HTMLDetailsElement>(null);
  const text = useRef<HTMLPreElement>(null);
  const status = last?.prompt === prompt ? last.copied : undefined;
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setLast({ prompt, copied: true });
    } catch {
      if (full.current) full.current.open = true;
      const selection = window.getSelection();
      if (selection && text.current) selection.selectAllChildren(text.current);
      setLast({ prompt, copied: false });
    }
  }
  return <div id="video-prompt" className={styles.script}>
    <div>
      <h3>{scene.title} <span>/</span> {c.videoPrompt}</h3>
      <button type="button" onClick={copy} aria-live="polite">
        {status ? <Check size={15}/> : <Copy size={15}/>} {status ? c.copied : c.copyPrompt}
      </button>
    </div>
    <ol>{scene.shots.map((shot, i) => <li key={shot.src}>
      <button type="button" onClick={() => select(i)} aria-pressed={index === i}>
        <b>{shotNumber(i + 1)}</b>
        <span>{shotTime(cuts, i)}</span>
        {shot.beat}
      </button>
    </li>)}</ol>
    <div>
      <Link href={edit} prefetch={false} data-analytics-event="tool_cta_click" data-analytics-tool-name="storyboard"
        data-analytics-tool-surface="public" data-analytics-cta-location="shot_list">{c.edit}<ArrowUpRight size={16}/></Link>
      <a href={storyboardSampleSheet(6, false, scene.rescue).src} download aria-label={c.download} title={c.download}><Download size={17}/></a>
    </div>
    <details ref={full}>
      <summary>{c.full}<ChevronDown size={16}/></summary>
      {status === false && <p role="status">{c.copyManually}</p>}
      <pre ref={text} tabIndex={0} data-storyboard-prompt-sample>{prompt}</pre>
    </details>
  </div>;
}
