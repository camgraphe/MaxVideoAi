'use client';

import { useMemo, useState } from 'react';
import type { StoryboardCues } from '@/lib/storyboard-script';
import type { StoryboardLayout } from '@/lib/storyboard-grid';
import { storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardExample } from '@/lib/storyboard-example';
import type { StoryboardStyle } from '../_lib/storyboard-prompt';
import type { StoryboardFrameCount } from '../_lib/storyboard-templates';
import type { StoryboardOptionalField } from '../_components/StoryboardBuilderPanel';

import type { StoryboardBrief as Brief } from './useStoryboardGuestDraft';

const blank: Brief = { subject: '', action: '', dialogue: '', visualNotes: '', style: 'cinema', byLength: {} };

function exampleBrief(locale: string, rescue = false): Brief {
  const example = storyboardExample(locale, 6, rescue);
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

export function useStoryboardBrief(locale: string, count: StoryboardFrameCount, startWithExample: boolean, initialCuts?: number[], rescue = false) {
  const alternate = useMemo(() => storyboardExample(locale, 6, true), [locale]);
  const [layout, setLayout] = useState<StoryboardLayout>('visual');
  const [brief, setBrief] = useState<Brief>(() => startWithExample
    ? { ...exampleBrief(locale, rescue), ...(initialCuts && { timing: { 6: initialCuts } }) } : blank);
  const [previous, setPrevious] = useState<Brief | null>(startWithExample ? blank : null);
  const [activeOptionalField, setField] = useState<StoryboardOptionalField | null>(null);
  const directions = brief.byLength[count] ?? [];
  const previewRescue = count === 6 && directions.length === 6 &&
    directions.every((text, i) => text.trim() === alternate.directions[i]);
  const example = useMemo(() => previewRescue ? alternate : storyboardExample(locale, count),
    [locale, count, previewRescue, alternate]);
  const cuts = storyboardCuts(count, undefined, brief.timing?.[count]);

  function update(fields: Partial<Brief>) {
    setBrief((current) => ({ ...current, ...fields }));
  }

  // A sample stays exportable after retiming and voice edits, while changing
  // any visual direction, reference or layout requires the author's own board.
  const canPreview = layout === 'visual' && brief.style === 'cinema' && !brief.action.trim() && (previous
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
      const inherited = exampleBrief(locale);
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

  function toggleExample() {
    setPrevious(previous ? null : brief);
    const empty = !brief.subject && !brief.action && !directions.some(Boolean);
    setBrief(previous ?? { ...exampleBrief(locale), ...(empty && {
      name: brief.name, timing: brief.timing, cues: brief.cues, audio: brief.audio, dialogue: brief.dialogue,
    }) });
    setField(null);
    const input = document.getElementById('storyboard-scene');
    input?.focus({ preventScroll: true });
    input?.scrollIntoView?.({ block: 'nearest' });
  }

  return {
    name: brief.name, setName: (name: string) => update({ name }),
    cues: brief.cues?.[count],
    onCues: (value: StoryboardCues) => update({ cues: { ...brief.cues, [count]: value } }),
    generateAudio: brief.audio, setGenerateAudio: (audio: boolean) => update({ audio }),
    cuts, setCuts: (value: number[]) => update({ timing: { ...brief.timing, [count]: value } }),
    setDirections: (value: string[]) => update({ byLength: { ...brief.byLength, [count]: value } }),
    toggleRescue: () => {
      if (!previous || !canPreview || count !== 6) return;
      update({ byLength: { ...brief.byLength, 6: storyboardExample(locale, 6, !example.rescue).directions } });
    },
    example, canPreview, directions, setDirection, toggleExample, usingExample: Boolean(previous),
    layout, setLayout,
    clear: () => { setBrief(blank); setPrevious(null); setField(null); setLayout('visual'); },
    startNext: (nextLayout: StoryboardLayout, name?: string) => {
      setPrevious(null);
      setBrief({ ...blank, style: brief.style, name });
      setField(null);
      setLayout(nextLayout);
    },
    draft: { brief, previous, layout },
    restore: (value: { brief: Brief; previous: Brief | null; layout?: StoryboardLayout }) => {
      setLayout(value.layout ?? 'annotated');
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
