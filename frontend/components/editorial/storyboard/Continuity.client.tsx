'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import type { EditorialBlock } from '@/lib/editorial/schema';
import { StoryboardPrompt } from './StoryboardPrompt.client';
import labels from './continuity-copy.json';

type Props = {
  blocks: EditorialBlock[];
  locale: keyof typeof labels;
  boards: { url: string; alt: string }[];
  onReplay: (film: 0 | 1, shot: number) => void;
};
type Passage = Extract<EditorialBlock, { type: 'text' }>;
type Prompt = Extract<EditorialBlock, { type: 'prompt' }>;
type Still = { name: string; alt: string; caption: string };
const assets = '/assets/editorial/storyboard/';
const angles = [{ shot: 2, frame: 60 }, { shot: 4, frame: 129 }, { shot: 6, frame: 213 }];

function Paragraphs({ parts }: { parts: Passage['paragraphs'] }) {
  return <>{parts.map((part, index) => <p key={index}>
    {part.text ?? part.spans?.map((span, i) => {
      const content = span.bold ? <strong>{span.text}</strong> : span.text;
      return span.href ? <a key={i} href={span.href}>{content}</a> : <React.Fragment key={i}>{content}</React.Fragment>;
    })}
  </p>)}</>;
}

function Direction({ prompt, locale, title, id }: {
  prompt?: Prompt; locale: Props['locale']; title: string; id: string;
}) {
  if (!prompt) return null;
  return <details className="sb-direction" id={id}>
    <summary>{title}</summary>
    <div>
      <StoryboardPrompt template={prompt.template} id={prompt.id} locale={locale}
        heading={prompt.heading} note={prompt.note} />
    </div>
  </details>;
}

function Stills({ images, locale, onZoom, correction }: {
  images: Still[]; locale: Props['locale']; onZoom: (still: Still) => void; correction?: boolean;
}) {
  return <div className={correction ? 'sb-angle-pair sb-fixes' : 'sb-ingredients'}>
    {images.map(still => <figure key={still.name}>
      <button type="button" className="sb-enlarge" onClick={() => onZoom(still)}
        aria-haspopup="dialog" aria-label={labels[locale].enlarge + ' · ' + still.caption}>
        <Image src={assets + 'pit-' + still.name + '.webp'} alt={still.alt} width={1672} height={941}
          sizes={correction ? '(max-width: 800px) 46vw, 260px' : '(max-width: 500px) 28vw, 146px'} />
        <span aria-hidden="true">⤢</span>
      </button>
      <figcaption>{still.caption}</figcaption>
    </figure>)}
  </div>;
}

function AngleStudy({ locale, board, onReplay, correction, onZoom }: {
  locale: Props['locale']; board: Props['boards'][number]; onReplay: Props['onReplay'];
  correction: Passage['paragraphs']; onZoom: (still: Still) => void;
}) {
  const c = labels[locale];
  const [index, setIndex] = useState(2);
  const [showFix, setShowFix] = useState(false);
  const { shot, frame } = angles[index];
  const time = (frame / 24).toFixed(2).replace('.', locale === 'en' ? '.' : ',') + ' s';
  const controls = useRef<HTMLDivElement>(null);

  function navigate(event: React.KeyboardEvent<HTMLButtonElement>, current: number) {
    const count = angles.length;
    const target = new Map([
      ['Home', 0], ['End', count - 1], ['ArrowLeft', (current + count - 1) % count], ['ArrowRight', (current + 1) % count],
    ]).get(event.key);
    if (target === undefined) return;
    event.preventDefault();
    controls.current?.querySelectorAll('button')[target]?.focus({ preventScroll: true });
    setIndex(target);
  }

  return <div className="sb-angle-study">
    <div className="sb-angle-bar">
      <div className="sb-angles" ref={controls} role="group" aria-label={c.angleGroup}>
        {angles.map((angle, i) => <button key={angle.shot} type="button" data-lens={angle.shot}
          aria-pressed={i === index} onClick={() => setIndex(i)} onKeyDown={event => navigate(event, i)}>
          {c.angleLabels[i]}
        </button>)}
      </div>
      <button type="button" className="sb-replay-angle" onClick={() => onReplay(0, shot)}>{c.replay} ↻</button>
    </div>
    <div className="sb-angle-pair">
      <figure>
        <div className="sb-angle-crop">
          <Image alt={board.alt} src={board.url} width={1366} height={1152} unoptimized
            style={{ transform: 'translate(-50%, ' + (-100 * index / 3) + '%)' }} />
        </div>
        <figcaption>{c.panel} <b>{shot}</b></figcaption>
      </figure>
      <figure>
        <div className="sb-angle-frame">
          <Image key={shot} src={assets + 'angle-' + shot + '.webp'} width={854} height={480}
            alt={c.angleLabels[index]} unoptimized />
        </div>
        <figcaption>{c.video} <b>{time}</b></figcaption>
      </figure>
    </div>
    <p className="sb-observe" aria-live="polite">{c.observations[index]}</p>
    <details className="sb-correction" id="correction" onToggle={event => setShowFix(event.currentTarget.open)}>
      <summary>{c.correction}</summary>
      <Paragraphs parts={correction} />
      {showFix && <Stills images={c.fixes} locale={locale} onZoom={onZoom} correction />}
    </details>
  </div>;
}

function CutStudy({ boards, locale, onReplay, passage, prompt }: Omit<Props, 'blocks'> & {
  passage: Passage; prompt?: Prompt;
}) {
  const c = labels[locale];
  return <section className="sb-chapter" id="setup">
    <div className="sb-lesson">
      <span className="sb-number">02</span>
      <h2>{passage.heading}</h2>
      <Paragraphs parts={passage.paragraphs} />
      <button className="sb-handoff" type="button" aria-label={c.match + ' · ' + c.rawLabel} onClick={() => onReplay(1, 6)}>
        <span className="sb-case-crop">
          <Image src={boards[1].url} width={2160} height={2560} sizes="180px" alt="" />
        </span>
        <b aria-hidden="true">→</b>
        <span className="sb-case-crop">
          <Image src={boards[2].url} width={2160} height={2560} sizes="180px" alt="" />
        </span>
        <span>{c.match} ↗</span>
      </button>
      <Direction prompt={prompt} locale={locale} title={c.tryCut} id="match-prompt" />
    </div>
    <div className="sb-cut-study">
      <div className="sb-cut-pair">
        {[6, 7].map((shot, i) => <figure key={shot}>
          <div className="sb-angle-frame">
            <Image src={assets + 'cut-' + shot + '.webp'} alt={c.cutLabels[i]} width={480} height={854} unoptimized />
          </div>
          <figcaption>{c.cutLabels[i]} · {234 + i}</figcaption>
        </figure>)}
      </div>
      <a className="sb-compare-cut" href="#short">{c.compare} ↓</a>
    </div>
  </section>;
}

export function Continuity({ blocks, locale, boards, onReplay }: Props) {
  const c = labels[locale];
  const light = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState<Still | null>(null);
  const project = blocks.find(b => b.id === 'project');
  const continuation = blocks.find(b => b.id === 'continuation');
  const starter = blocks.find((b): b is Prompt => b.id === 'starter' && b.type === 'prompt');
  const second = blocks.find((b): b is Prompt => b.id === 'second-brief' && b.type === 'prompt');

  function enlarge(still: Still) {
    const dialog = light.current;
    if (!dialog) return;
    dialog.closest('.sb-article')?.querySelectorAll('video').forEach(player => player.pause());
    setZoom(still);
    dialog.showModal();
  }

  return <>
    {project?.type === 'text' && boards[0] && <section className="sb-chapter" id="workshop">
      <div className="sb-lesson">
        <span className="sb-number">01</span>
        <h2>{project.heading}</h2>
        <Paragraphs parts={project.paragraphs.slice(0, 2)} />
        <Stills images={c.ingredients} locale={locale} onZoom={enlarge} />
        <Direction prompt={starter} locale={locale} title={c.tryDirection} id="actor-prompt" />
      </div>
      <AngleStudy board={boards[0]} locale={locale} onReplay={onReplay}
        correction={project.paragraphs.slice(2)} onZoom={enlarge} />
    </section>}
    {continuation?.type === 'text' && boards[1] && boards[2] &&
      <CutStudy passage={continuation} prompt={second} boards={boards} locale={locale} onReplay={onReplay} />}
    <dialog ref={light} className="sb-still-dialog" aria-label={zoom?.caption ?? c.enlarge}
      onClose={() => setZoom(null)}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <button type="button" aria-label={c.close} onClick={() => light.current?.close()}>×</button>
      {zoom && <>
        <Image alt={zoom.alt} width={1672} height={941} src={assets + 'pit-' + zoom.name + '.webp'} unoptimized />
        <p>{zoom.caption}</p>
      </>}
    </dialog>
  </>;
}
