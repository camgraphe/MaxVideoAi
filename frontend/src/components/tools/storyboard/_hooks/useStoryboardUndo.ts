'use client';
import { useLayoutEffect, useRef, useState } from 'react';

type History<T> = {
  key: string;
  present: T;
  serialized: string;
  past: T[];
  future: T[];
  group?: { source: object; stamp: number };
};

/** No files, quotes, authorizations or server operations. A drag is a single edit. */
export function useStoryboardUndo<T>(key: string, value: T, restore: (state: T) => void, blocked: boolean) {
  const serialized = JSON.stringify(value);
  const stack = useRef<History<T>>({ key, present: value, serialized, past: [], future: [] });
  const drag = useRef<object>();
  const [, publish] = useState(0);
  const history = stack.current;

  useLayoutEffect(() => {
    if (history.key !== key) {
      stack.current = { key, present: value, serialized, past: [], future: [] };
      publish(n => n + 1);
      return;
    }
    if (serialized === history.serialized) return;
    const field = document.activeElement;
    const source = drag.current ?? (field?.matches('textarea, input:not([type]), input[type="text"]') ? field : undefined);
    const stamp = performance.now();
    const grouped = source && history.group?.source === source && (drag.current || stamp - history.group.stamp < 600);
    if (!grouped) history.past = [...history.past.slice(-49), history.present];
    history.group = source ? { source, stamp } : undefined;
    history.future = [];
    history.present = value;
    history.serialized = serialized;
    publish(n => n + 1);
  }, [history, key, serialized, value]);

  function move(direction: 'past' | 'future') {
    if (blocked || stack.current.key !== key) return;
    const current = stack.current;
    const next = current[direction].pop();
    if (next === undefined) return;
    current[direction === 'past' ? 'future' : 'past'].push(current.present);
    current.group = undefined;
    current.present = next;
    current.serialized = JSON.stringify(next);
    restore(next);
    publish(n => n + 1);
  }

  return {
    undo: () => move('past'), redo: () => move('future'),
    canUndo: !blocked && history.key === key && history.past.length > 0,
    canRedo: !blocked && history.key === key && history.future.length > 0,
    onDrag: (active: boolean) => { drag.current = active ? {} : undefined; },
  };
}

export type StoryboardHistory = ReturnType<typeof useStoryboardUndo>;
