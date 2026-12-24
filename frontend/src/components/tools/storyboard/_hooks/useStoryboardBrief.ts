'use client';

import { useMemo, useState } from 'react';
import type { PlannedBoards, StoryboardCues } from '@/lib/storyboard-script';
import type { StoryboardLayout } from '@/lib/storyboard-grid';
import { retimeStoryboardCuts, storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardExample } from '@/lib/storyboard-example';
import type { StoryboardStyle } from '../_lib/storyboard-prompt';
import type { storyboardLaunchOptions } from '../_lib/storyboard-target';
import type { StoryboardFrameCount } from '../_lib/storyboard-templates';
import type { StoryboardOptionalField } from '../_components/StoryboardBuilderPanel';

import type { StoryboardBrief as Brief } from './useStoryboardGuestDraft';

const blank: Brief = { subject: '', action: '', dialogue: '', visualNotes: '', style: 'cinema', byLength: {} };

// Keep a single list of authored shot data across grid sizes. A 6 → 4
// detour must not throw away the latest two lines, even on a later jump
// directly to 8. Null cues deliberately clear old sound rather than inherit it.
function resizeShots<T>(values: Partial<Record<StoryboardFrameCount, T[] | undefined>>,
  count: StoryboardFrameCount, next: StoryboardFrameCount, empty: T) {
  const existing = values[count];
  const longest = values[8] ?? values[6] ?? values[4];
  if (!longest) return values;
  const merged = { ...values };
  for (const n of [4,6,8] as const) {
    if (n !== next && !values[n]) continue;
    const fallback = values[n] ?? longest;
    merged[n] = Array.from({ length:n }, (_, i) =>
      existing && i < existing.length ? existing[i] : i < fallback.length ? fallback[i] : empty);
  }
  return merged;
}

function exampleBrief(locale: string, rescue = false, number = 1): Brief {
  const example = storyboardExample(locale, 6, rescue, number);
  return {
    ...blank,
    subject: example.subject,
    visualNotes: example.notes,
    byLength: {
      4: storyboardExample(locale, 4).directions,
      6: example.directions,
      8: storyboardExample(locale, 8).directions,
    },
  };
}

export function useStoryboardBrief(locale: string, count: StoryboardFrameCount, launch: ReturnType<typeof storyboardLaunchOptions>) {
  const { example: startWithExample, feature, cuts: initialCuts, rescue, sampleNumber: initialBoard = 1 } = launch;
  const alternate = useMemo(() => storyboardExample(locale, 6, true), [locale]);
  const layout: StoryboardLayout = 'visual';
  const [sampleNumber, setSampleNumber] = useState<PlannedBoards>(initialBoard);
  const [pages, setPages] = useState<Brief[]>(() => feature
    ? [1, 2, 3].map(n => ({ ...exampleBrief(locale, n === 1 && rescue, n), duration: 15, plannedBoards: 3,
      ...(n === 1 && initialCuts && { timing: { 6: initialCuts } }) })) : []);
  const [brief, setBrief] = useState<Brief>(() => pages[initialBoard - 1] ?? (startWithExample
    ? { ...exampleBrief(locale, rescue), ...(initialCuts && { timing: { 6: initialCuts } }) } : blank));
  const [previous, setPrevious] = useState<Brief | null>(startWithExample ? blank : null);
  const [activeOptionalField, setField] = useState<StoryboardOptionalField | null>(null);
  const directions = brief.byLength[count] ?? [];
  const previewRescue = count === 6 && directions.length === 6 &&
    directions.every((text, i) => text.trim() === alternate.directions[i]);
  const example = useMemo(() => previewRescue ? alternate : storyboardExample(locale, count, false, sampleNumber),
    [locale, count, previewRescue, alternate, sampleNumber]);
  // Store the last manually positioned cuts per grid. Scaling from that map
  // avoids cumulative drift when stepping the total up and back down.
  const basis = brief.timing?.[count] ?? storyboardCuts(count);
  const duration = brief.duration ?? brief.timing?.[count]?.at(-1) ?? 10;
  const cuts = retimeStoryboardCuts(basis, duration);

  function update(fields: Partial<Brief>) {
    setBrief((current) => ({ ...current, ...fields }));
  }

  // A sample stays exportable after retiming and voice edits, while changing
  // any visual direction, reference or layout requires the author's own board.
  const canPreview = brief.style === 'cinema' && !brief.action.trim() && (previous
    ? brief.subject.trim() === example.subject && brief.visualNotes.trim() === example.notes &&
      directions.length === count && directions.every((text, i) => text.trim() === example.directions[i])
    : !brief.subject.trim() && !brief.visualNotes.trim() && !directions.some(text => text.trim()));

  function changeSubject(subject: string) {
    setBrief(current => {
      if (!previous || current.subject.trim() !== example.subject || subject.trim() === example.subject) {
        return { ...current, subject };
      }
      // Drop inherited example art direction, including inactive shot counts.
      // Keep every authored line and the previous draft for Restore.
      const inherited = exampleBrief(locale, false, sampleNumber);
      const byLength = { ...current.byLength };
      for (const n of [4, 6, 8] as const) {
        if (byLength[n]) byLength[n] = byLength[n]?.map((text, i) =>
          text === inherited.byLength[n]?.[i] || (n === 6 && text === alternate.directions[i]) ? '' : text);
      }
      return { ...current, subject, byLength, visualNotes: current.visualNotes === example.notes ? '' : current.visualNotes };
    });
  }

  function setDirection(index: number, value: string) {
    setBrief((current) => {
      const next = [...(current.byLength[count] ?? Array<string>(count).fill(''))];
      next[index] = value;
      return { ...current, byLength: { ...current.byLength, [count]: next } };
    });
  }

  // The range of an existing cut belongs to its sheet. Browsing the
  // public example never creates history entries in the owner's library.
  const samplePages = pages.map((page, i) => i + 1 === sampleNumber ? brief : page);
  function openSample(number: PlannedBoards) {
    const next = samplePages[number - 1];
    if (!previous || !next || !canPreview) return;
    setPages(samplePages);
    setSampleNumber(number);
    setBrief(next);
  }
  function setPlan(total: PlannedBoards, seconds?: number) {
    const updatePlan = (item: Brief): Brief => ({ ...item, plannedBoards: total, ...(seconds && { duration: seconds }) });
    if (previous && canPreview && count === 6) {
      const current = Math.min(total, sampleNumber) as PlannedBoards;
      const next = Array.from({ length: Math.max(total, pages.length) }, (_, i) =>
        updatePlan(i + 1 === sampleNumber ? brief : samplePages[i] ??
          { ...exampleBrief(locale, false, i + 1), duration }));
      setPages(next);
      setBrief(next[current - 1]);
      setSampleNumber(current);
    } else setBrief(updatePlan);
  }
  function changeCount(next: StoryboardFrameCount) {
    if (next === count || previous) return;
    setBrief(current => ({
      ...current, duration,
      byLength: resizeShots(current.byLength, count, next, ''),
      ...(current.cues && { cues: resizeShots(current.cues, count, next, null) }),
    }));
  }
  function clearPages() { setPages([]); setSampleNumber(1); }
  function toggleExample() {
    clearPages();
    setPrevious(previous ? null : brief);
    const empty = !brief.subject && !brief.action && !directions.some(Boolean);
    setBrief(previous ?? { ...exampleBrief(locale), ...(empty && {
      name: brief.name, duration: brief.duration, timing: brief.timing, cues: brief.cues, audio: brief.audio, dialogue: brief.dialogue,
    }) });
    setField(null);
    const input = document.getElementById('storyboard-scene');
    input?.focus({ preventScroll: true });
    input?.scrollIntoView?.({ block: 'nearest' });
  }

  return {
    sampleRescueLabel: alternate.shots[2].label, plannedBoards: brief.plannedBoards, setPlan, openSample, sampleNumber, samplePages, changeCount,
    miloMessage: brief.miloMessage ?? '', setMiloMessage: (miloMessage: string) => update({ miloMessage }),
    name: brief.name, setName: (name: string) => update({ name }),
    cues: brief.cues?.[count],
    onCues: (value: StoryboardCues) => update({ cues: { ...brief.cues, [count]: value } }),
    generateAudio: brief.audio, setGenerateAudio: (audio: boolean) => update({ audio }),
    duration, setDuration: (duration: number) => update({ duration }),
    cuts, setCuts: (value: number[]) => update({ duration, timing: { ...brief.timing, [count]: value } }),
    setDirections: (value: string[]) => update({ byLength: { ...brief.byLength, [count]: value } }),
    toggleRescue: () => {
      if (!previous || !canPreview || count !== 6 || sampleNumber !== 1) return;
      update({ byLength: { ...brief.byLength, 6: storyboardExample(locale, 6, !example.rescue).directions } });
    },
    example, canPreview, directions, setDirection, toggleExample, usingExample: Boolean(previous),
    layout,
    clear: () => { clearPages(); setBrief(blank); setPrevious(null); setField(null); },
    startNext: (name?: string, seconds?: number, plannedBoards?: PlannedBoards) => {
      clearPages();
      setPrevious(null);
      setBrief({ ...blank, style: brief.style, name, duration: seconds, plannedBoards });
      setField(null);
    },
    draft: { brief, previous, layout, ...(pages.length && { sampleNumber, samplePages }) },
    restore: (value: { brief: Brief; previous: Brief | null; layout?: StoryboardLayout;
      sampleNumber?: PlannedBoards; samplePages?: Brief[] }) => {
      setSampleNumber(value.previous ? value.sampleNumber ?? 1 : 1);
      setPages(value.previous ? value.samplePages ?? [] : []);
      setBrief(value.brief);
      setPrevious(value.previous);
      setField(null);
    },
    style: brief.style,
    setStyle: (style: StoryboardStyle) => update({ style }),
    prompt: {
      subject: brief.subject, action: brief.action, dialogue: brief.dialogue, visualNotes: brief.visualNotes,
      activeOptionalField,
      onSubjectChange: changeSubject,
      onActionChange: (action: string) => update({ action }),
      onDialogueChange: (dialogue: string) => update({ dialogue }),
      onVisualNotesChange: (visualNotes: string) => update({ visualNotes }),
      onOptionalFieldToggle: (field: StoryboardOptionalField) => setField((current) => current === field ? null : field),
    },
  };
}
