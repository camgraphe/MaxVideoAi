'use client';

import Image from 'next/image';
import { isGridCount, type StoryboardLayout } from '@/lib/storyboard-grid';
import type { StoryboardOrientation } from '../_lib/storyboard-templates';
import { StoryboardGridExample } from './StoryboardGridExample.client';
import { useRef, useState } from 'react';
import { Play, Maximize2 } from 'lucide-react';
import { StoryboardExampleViewer } from './StoryboardViewer.client';
import { Button } from '@/components/ui/Button';
import { HIGH_TIDE_SHEET, type StoryboardExample } from '@/lib/storyboard-example';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

export function StoryboardIllustration({ example, cuts, durationSec, layout, orientation, copy, usingExample, onToggle, running }: {
  example: StoryboardExample;
  cuts: number[];
  layout: StoryboardLayout;
  orientation: StoryboardOrientation;
  durationSec: number;
  copy: StoryboardCopy;
  usingExample: boolean;
  running: boolean;
  onToggle: () => void;
}) {
  const sheet = layout === 'visual' && orientation === 'landscape' && example.shots.length === 6 ? HIGH_TIDE_SHEET : undefined;
  const strip = useRef<HTMLOListElement>(null);
  const [visible, setVisible] = useState(0);
  const [viewer, setViewer] = useState<{ start: number; play: boolean } | null>(null);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[26px] font-bold leading-tight tracking-tight">{example.title}</h2>
          <p className="text-xs leading-5 text-text-secondary">{copy.exampleLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setViewer({ start: 0, play: true })}>
            <Play size={14} />{copy.play} · {durationSec} s
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onToggle} disabled={running}>
            {usingExample ? copy.undoBrief : copy.useBrief}
          </Button>
        </div>
      </div>
      {layout === 'visual' && isGridCount(example.shots.length) ? (
        <StoryboardGridExample cuts={cuts} sheet={sheet} copy={copy} example={example} count={example.shots.length} portrait={orientation === 'portrait'}
          onEnlarge={start => setViewer({ start, play: false })} />
      ) : <><ol ref={strip} onScroll={event => {
        const node = event.currentTarget;
        const stride = node.children[1]?.getBoundingClientRect().left - node.children[0]?.getBoundingClientRect().left;
        if (stride > 0) setVisible(Math.max(0, Math.min(example.shots.length - 1, Math.round(node.scrollLeft / stride))));
      }} className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:gap-4">
        {example.shots.map((shot, i) => (
          <li key={shot.src} className="min-w-full snap-start sm:min-w-0">
            <button type="button" className="group relative block w-full text-left" aria-label={`${copy.enlarge} · ${i + 1} · ${shot.beat}`}
              onClick={() => setViewer({ start: i, play: false })}>
              <span className="relative block aspect-[2/1] overflow-hidden rounded-xl bg-surface-2 sm:aspect-[2.4/1] xl:aspect-[2.55/1]">
                <Image src={shot.src} alt="" fill sizes="(max-width: 639px) 85vw, (max-width: 1023px) 44vw, (max-width: 1600px) 31vw, 494px"
                  priority={i === 0} style={{ objectPosition: shot.position }} className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]" />
                <Maximize2 className="absolute right-2 top-2 size-7 rounded-lg bg-black/50 p-1.5 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
              </span>
            </button>
            <p className="mt-1.5 text-[13px] leading-[1.4] text-text-secondary">
              <strong className="font-semibold text-text-primary">{String(i + 1).padStart(2, '0')} {shot.label}</strong> — {shot.beat}
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-1 flex justify-center gap-1 sm:hidden">
        {example.shots.map((shot, i) => (
          <button type="button" key={shot.src} aria-label={`${copy.shotLabel} ${i + 1} · ${shot.label}`}
            aria-pressed={i === Math.min(visible, example.shots.length - 1)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface text-xs font-medium tabular-nums hover:bg-surface-2 aria-pressed:bg-text-primary aria-pressed:text-bg"
            onClick={() => strip.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'start' })}>
            {String(i + 1).padStart(2, '0')}
          </button>
        ))}
      </div>
      </>}
      <p className="mt-2 text-sm leading-5 text-text-secondary">{layout === 'visual' ? copy.visualGuide : copy.annotatedGuide}</p>
      {viewer && <StoryboardExampleViewer {...viewer} sheet={sheet} cuts={cuts} example={example} copy={copy} durationSec={durationSec} onClose={() => setViewer(null)} />}
    </div>
  );
}
