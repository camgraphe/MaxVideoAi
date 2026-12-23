'use client';
import { useId, useRef, type CSSProperties, type PointerEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import styles from './audio-dial.module.css';

type Props = {
  compact?: boolean;
  label: string;
  hint: string;
  value: number;
  values?: readonly number[];
  min?: number;
  max?: number;
  step?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
};

/** A single slider for keyboard, finger and mouse. The two buttons offer precise, one-step changes. */
export function AudioDial({ compact, label, hint, value, values, min = 0, max = 1, step = .01, format, onChange }: Props) {
  const hintId = useId();
  const drag = useRef<{ id: number; x: number; y: number; from: number; moved: boolean } | null>(null);
  const last = values ? values.length - 1 : Math.round((max - min) / step);
  const index = values ? Math.max(0, values.indexOf(value)) : Math.round((value - min) / step);
  const position = index / last;
  const change = (raw: number) => {
    const next = Math.max(0, Math.min(last, Math.round(raw)));
    if (next !== index) onChange(values ? values[next] : Number((min + step * next).toFixed(4)));
  };
  const start = (event: PointerEvent<HTMLInputElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: index, moved: false };
  };
  const move = (event: PointerEvent<HTMLInputElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = d.y - event.clientY;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    const travel = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    change(d.from + (travel / (event.shiftKey ? 480 : 110)) * last);
  };
  const end = (event: PointerEvent<HTMLInputElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (d.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.x - rect.width / 2;
    const y = event.clientY - rect.y - rect.height / 2;
    if (Math.hypot(x, y) < rect.width * .15) return;
    const degrees = Math.atan2(x, -y) * 180 / Math.PI;
    change((degrees + 135) / 270 * last);
  };
  return <div className={styles.dial} data-single={compact || undefined} title={hint}>
    <span className={styles.label}>{label}</span>
    <div className={styles.rim} style={{ '--dial-turn': `${position * 270}deg` } as CSSProperties}>
      <div className={styles.cap} aria-hidden />
      <input type="range" min={0} max={last} step="1" value={index} aria-label={label} aria-valuetext={format(value)}
        aria-describedby={hintId} onChange={event => change(event.currentTarget.valueAsNumber)}
        onPointerDown={start} onPointerMove={move} onPointerUp={end}
        onLostPointerCapture={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
    </div>
    <div className={styles.readout}>
      <button type="button" aria-label={`− ${label}`} disabled={index === 0} onClick={() => change(index - 1)}><Minus size={13} aria-hidden /></button>
      <span>{format(value)}</span>
      <button type="button" aria-label={`+ ${label}`} disabled={index === last} onClick={() => change(index + 1)}><Plus size={13} aria-hidden /></button>
    </div>
    <span id={hintId} className="sr-only">{hint}</span>
  </div>;
}
