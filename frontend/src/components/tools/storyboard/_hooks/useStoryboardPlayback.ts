'use client';
import { useEffect, useRef, useState } from 'react';

function activeShot(cuts: readonly number[], time: number) {
  return Math.max(0, Math.min(cuts.length - 2, cuts.findLastIndex(cut => cut <= time)));
}

type Cursor = { cuts: readonly number[]; time: number };

/** A paused cursor belongs to the shot being edited. Moving an adjacent cut
 * should never move an open dialogue editor to a different character. */
function positionInShot(cursor: Cursor, cuts: readonly number[]) {
  if (cursor.cuts.length !== cuts.length) return 0;
  if (cursor.time === cursor.cuts.at(-1)) return cuts[cuts.length - 1];
  const i = activeShot(cursor.cuts, cursor.time);
  const local = Math.round(cursor.time * 10) - cursor.cuts[i] * 10;
  return Math.min(cuts[i] * 10 + local, cuts[i + 1] * 10 - 1) / 10;
}

/** Absolute elapsed time avoids accumulated rounding errors when playing a sequence of stills. */
export function useStoryboardPlayback(cuts: readonly number[]) {
  const end = cuts[cuts.length - 1];
  const [cursor, setCursor] = useState<Cursor>({ cuts, time: 0 });
  const start = useRef(0);
  const [playing, setPlaying] = useState(false);
  const current = positionInShot(cursor, cuts);
  const index = activeShot(cuts, current);
  // Parents may rebuild an equivalent array while the player is running.
  const signature = cuts.join(',');

  function seek(t: number) {
    setPlaying(false);
    setCursor({ cuts, time: Math.max(0, Math.min(end, t)) });
  }
  function select(i: number) { seek(cuts[Math.min(cuts.length - 2, Math.max(i, 0))]); }
  function toggle() {
    if (playing) { setPlaying(false); return; }
    start.current = current >= end ? 0 : current;
    if (current >= end) seek(0);
    setPlaying(true);
  }
  useEffect(() => {
    if (!playing) return;
    const intervals = signature.split(',').map(Number);
    const began = performance.now() - start.current * 1000;
    let animation = 0;
    let last = -1;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - began);
      const next = Math.min(end, Math.floor(elapsed / 100) / 10);
      if (next !== last) {
        setCursor({ cuts: intervals, time: next });
        last = next;
      }
      if (next < end) animation = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    const pause = () => { if (document.hidden) setPlaying(false); };
    animation = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', pause);
    return () => { cancelAnimationFrame(animation); document.removeEventListener('visibilitychange', pause); };
  }, [playing, end, signature]);
  return { index, playing, time: current, end, select, seek, toggle, pause: () => setPlaying(false) };
}

export type BoardPlayer = ReturnType<typeof useStoryboardPlayback>;
