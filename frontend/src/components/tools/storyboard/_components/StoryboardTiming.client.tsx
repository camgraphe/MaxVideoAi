'use client';
import React, { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Gauge, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { isGridCount } from '@/lib/storyboard-grid';
import { changeStoryboardCut, MIN_SHOT_TENTHS, shotTime, storyboardCuts, storyboardPace, type StoryboardPace } from '@/lib/storyboard-timing';
import type { BoardPlayer } from '../_hooks/useStoryboardPlayback';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import styles from './storyboard-track.module.css';

type TimingCopy = Record< 'cutAt' | 'shotLabel' | 'resetCuts' | 'shotTiming' | 'dragCuts' | 'movePlayhead', string>;
type Props = {
  copy: TimingCopy;
  player: BoardPlayer;
  cuts: number[];
  disabled?: boolean;
  onChange: (cuts: number[]) => void;
  onDrag?: (active: boolean) => void;
};

const hundred = (n: number) => `${n * 100}%`;
export const shotNumber = (n: number) => String(n).padStart(2, '0');
export const timecode = (seconds: number) => `${shotNumber(Math.floor(seconds / 60))}:${shotNumber(Math.floor(seconds % 60))}.${Math.floor(seconds * 10 + 0.0001) % 10}`;

export function StoryboardTransport({ copy, player, cuts, disabled, onChange, format }: Props & {
  copy: StoryboardCopy; format: string;
}) {
  const { index, end, time, playing, toggle, select } = player;
  const count = cuts.length - 1;
  const original = isGridCount(count) ? storyboardCuts(count, end) : cuts;
  const changed = cuts.some((cut, i) => original[i] !== cut);
  const paces: [StoryboardPace, string][] = [
    ['suggested', copy.suggestedPace], ['even', copy.evenPace], ['build', copy.fastPace], ['reveal', copy.revealPace],
  ];
  const options = isGridCount(count) ? paces.map(([id, name]) => ({ id, name, cuts: storyboardPace(count, end, id) }))
    .filter((pace, i, all) => all.findIndex(row => row.cuts.every((time, j) => time === pace.cuts[j])) === i) : [];
  const selected = options.find(row => row.cuts.every((time, i) => time === cuts[i]))?.id;
  return <div className={styles.transport}>
    <button type="button" aria-label={copy.previousShot} disabled={!index} onClick={() => select(index - 1)}>
      <SkipBack size={19} fill="currentColor" />
    </button>
    <button type="button" className={styles.play} aria-label={playing ? copy.pause : copy.play} onClick={toggle}>
      {playing ? <Pause size={17} fill="currentColor" /> : <Play className="ml-0.5" size={17} fill="currentColor" />}
    </button>
    <button type="button" aria-label={copy.nextShot} disabled={index >= count - 1} onClick={() => select(index + 1)}>
      <SkipForward size={19} fill="currentColor" />
    </button>
    <div className={styles.clock} role="timer">{timecode(time)} <span>/ {timecode(end)}</span></div>
    <span className={styles.specs}>{count} {copy.framesLabel} · {format}</span>
    {options.length > 1 && <label className={styles.pace} title={copy.pace}>
      <Gauge size={16}/>
      <select aria-label={copy.pace} disabled={disabled} value={selected ?? ''} onChange={event => {
        const option = options.find(row => row.id === event.target.value);
        if (option) onChange(option.cuts);
      }}>
        {!selected && <option value="" disabled>{copy.customPace}</option>}
        {options.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
      </select>
    </label>}
    <button type="button" className={styles.reset} onClick={() => onChange(original)} disabled={disabled || !changed}
      title={copy.resetCuts} aria-label={copy.resetCuts}><RotateCcw size={15}/><span>{copy.resetCuts}</span></button>
  </div>;
}

export function StoryboardTiming({ copy, player, cuts, disabled, onChange, onDrag }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; index: number; offset: number; start: number[] } | null>(null);
  const [moving, setMoving] = useState<number>();
  const { time, end, index: current } = player;
  const divisions = end <= 6 ? end : end % 5 === 0 ? 5 : end % 4 === 0 ? 4 : 5;
  const division = end / divisions;
  const count = cuts.length - 1;

  function move(i: number, time: number) {
    const next = changeStoryboardCut(cuts, i, time);
    if (next[i] !== cuts[i]) onChange(next);
  }
  function begin(i: number, event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button !== 0 || !event.isPrimary || drag.current || !track.current) return;
    const rect = track.current.getBoundingClientRect();
    drag.current = { id: event.pointerId, index: i, offset: event.clientX - rect.left - cuts[i] * rect.width / end, start: cuts };
    event.currentTarget.setPointerCapture(event.pointerId);
    player.pause();
    setMoving(i);
    onDrag?.(true);
  }
  function resize(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (disabled || !active || active.id !== event.pointerId || !track.current) return;
    const rect = track.current.getBoundingClientRect();
    move(active.index, (event.clientX - active.offset - rect.left) / rect.width * end);
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    if (event.type === 'pointercancel') onChange(drag.current.start);
    drag.current = null;
    setMoving(undefined);
    onDrag?.(false);
  }
  function key(i: number, event: KeyboardEvent<HTMLButtonElement>) {
    const amount = event.shiftKey ? 0.5 : 0.1;
    const delta: Record<string, number> = {
      ArrowLeft: -amount, ArrowDown: -amount, ArrowRight: amount, ArrowUp: amount,
      PageDown: -1, PageUp: 1, Home: -end, End: end,
    };
    if (disabled || !Object.hasOwn(delta, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    player.pause();
    move(i, cuts[i] + delta[event.key]);
  }
  return <div className={styles.timeline} role="group" aria-label={copy.shotTiming} data-cut-editor>
    <p className="sr-only">{copy.dragCuts}</p>
    <div className={styles.ruler} style={{ backgroundSize: hundred(division / 4 / end) + ' 8px' }}>
      {Array.from({ length: divisions + 1 }, (_, i) =>
        <span key={i} style={{ left: hundred(i / divisions) }}>{Math.round(i * division * 10) / 10}s</span>)}
      <input type="range" min={0} step={0.1} max={end} value={time} aria-label={copy.movePlayhead}
        aria-valuetext={timecode(time)} onChange={event => player.seek(event.currentTarget.valueAsNumber)} />
    </div>
    <div className={styles.track} ref={track}>
      {cuts.slice(0, count).map((value, i) => {
        const duration = cuts[i + 1] - value;
        const caption = `${copy.shotLabel} ${i + 1} · ${shotTime(cuts, i)}`;
        return <button key={i} type="button" aria-pressed={i === current} onClick={() => player.select(i)}
          className={styles.segment} title={caption} aria-label={caption} style={{ left: hundred(value / end), width: hundred(duration / end) }}>
          <b>{shotNumber(i + 1)}</b><span>{Math.round(duration * 10) / 10}s</span>
        </button>;
      })}
      {cuts.slice(1, count).map((time, j) => {
        const i = j + 1;
        return <button type="button" key={i} role="slider" aria-orientation="horizontal"
          style={{ left: hundred(time / end) }} className={styles.grip} aria-label={`${copy.cutAt} ${i}`}
          aria-valuemin={(cuts[i - 1] * 10 + MIN_SHOT_TENTHS) / 10} aria-valuemax={(cuts[i + 1] * 10 - MIN_SHOT_TENTHS) / 10}
          aria-valuenow={time} aria-valuetext={time + ' s'} title={copy.dragCuts} disabled={disabled} data-moving={moving === i}
          onPointerDown={event => begin(i, event)} onPointerMove={resize} onPointerUp={finish} onLostPointerCapture={finish}
          onPointerCancel={finish} onKeyDown={event => key(i, event)}>
          <span aria-hidden>{time} s</span>
        </button>;
      })}
      <span className={styles.head} style={{ left: hundred(time / end) }} aria-hidden />
    </div>
  </div>;
}
