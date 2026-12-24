'use client';
import { useEffect, useRef } from 'react';
import { consumeGuestCreationFromLocation, listenForGuestCreationLogin, type CreationSurface } from '@/lib/guest-creation-continuation';

type ToolSurface = Extract<CreationSurface, `/app/tools/${string}`>;
type Continuation<T> = {
  surface: ToolSurface;
  owner?: string;
  skip?: boolean;
  build(): unknown;
  parse(input: unknown): T | null;
  restore(value: T): void;
};

/** One login, one tab, one tool. Accept settings only. Never carry media, operation IDs, quotes or purchase intent. */
export function useToolGuestSettings<T>(options: Continuation<T>) {
  const { surface, owner, skip } = options;
  const latest = useRef(options);
  useEffect(() => { latest.current = options; });
  useEffect(() => {
    if (skip) return;
    if (!owner) {
      return listenForGuestCreationLogin(surface, () => {
        const value = latest.current.build();
        const draft = value && latest.current.parse(value);
        return draft ? JSON.stringify(draft) : null;
      });
    }
    const raw = consumeGuestCreationFromLocation(surface);
    if (!raw) return;
    try {
      const draft = latest.current.parse(JSON.parse(raw));
      if (draft) latest.current.restore(draft);
    } catch { /* Leave the form untouched if the draft is damaged or no longer supported. */ }
  }, [surface, owner, skip]);
}
