'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import type { BoardPlayer } from './useStoryboardPlayback';
import type { useStoryboardGuestDraft } from './useStoryboardGuestDraft';
import type { ShotEdits } from '../_lib/storyboard-revision';

export type ShotSelection = { panels: number[]; whole: boolean; edits: ShotEdits; completing?: boolean };
type Options = {
  player: BoardPlayer;
  count: number;
  saved: boolean;
  allowMultiple: boolean;
  running: boolean;
  guestTarget: ReturnType<typeof useStoryboardGuestDraft>;
};

/** The playhead previews time. Only an explicit selection targets Milo.
 * The pencil opens manual corrections and the plus changes the quoted group. */
export function useStoryboardSelection({ player, count, saved, allowMultiple, running, guestTarget }: Options) {
  const panels = useRef<HTMLElement>(null);
  const [detail, show] = useState<'manual' | 'dialogue'>();
  const [selection, select] = useState<ShotSelection>({ panels: [], whole: false, edits: {} });
  const chosen = selection.panels.filter(n => n <= count);

  // The one-use guest continuation contains text and shot numbers only.
  // It can never reopen an image retouch or send the restored message.
  useLayoutEffect(() => {
    if (!guestTarget) return;
    const { shots, consume } = guestTarget;
    consume();
    if (saved || shots.some(n => n > count)) return;
    select({ panels: shots, completing: shots.length > 1, whole: false, edits: {} });
    player.select(shots[0] - 1);
  }, [guestTarget, saved, count, player]);

  function scrollToChat() {
    if (window.matchMedia('(max-width: 880px)').matches) {
      requestAnimationFrame(() => panels.current?.scrollIntoView?.({ block: 'start' }));
    }
  }
  function focusMilo() {
    panels.current?.querySelector<HTMLTextAreaElement>('[data-assistance-message]')?.focus({ preventScroll: true });
  }
  function askMilo() {
    scrollToChat();
    focusMilo();
  }
  function closeSelection() {
    show(undefined);
    select(prior => ({ edits: prior.edits, panels: [], whole: false }));
  }
  function inspect(i: number, add = false) {
    if (running) return;
    const n = i + 1;
    const extend = add && allowMultiple && !selection.whole;
    const remove = chosen.includes(n) && (extend || (chosen.length === 1 && !selection.whole));
    let next = remove ? [] : [n];
    if (extend) next = remove ? chosen.filter(item => item !== n) : [...chosen, n].sort((a, b) => a - b);
    player.select(remove && next.length ? next[0] - 1 : i);
    if (!extend || !next.length || detail === 'dialogue') show(undefined);
    select(prior => ({ edits: prior.edits, whole: false, panels: next }));
    if (!extend && window.matchMedia('(min-width: 881px) and (pointer: fine)').matches) focusMilo();
  }
  function edit(i: number, withSound: boolean) {
    if (running) return;
    player.select(i);
    select(prior => ({ edits: prior.edits, whole: false, panels: [i + 1] }));
    show(withSound ? 'dialogue' : 'manual');
    scrollToChat();
  }
  function complete(shots: number[]) {
    show(undefined);
    select({ panels: shots, completing: true, whole: false, edits: {} });
  }
  function reviewChanges(shots: number[], directions: string[]) {
    player.select(shots[0] - 1);
    show('manual');
    select(prior => {
      const edits = { ...prior.edits };
      shots.forEach(n => { edits[n] = directions[n - 1]; });
      return { whole: false, panels: shots, edits };
    });
  }
  return { panels, detail, show, selection, select, chosen, closeSelection, inspect, edit,
    complete, reviewChanges, scrollToChat, askMilo };
}
