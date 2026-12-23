'use client';

import { useMemo, useState } from 'react';
import type { StoryboardLayout } from '@/lib/storyboard-grid';
import { storyboardCuts } from '@/lib/storyboard-timing';
import { storyboardExample } from '@/lib/storyboard-example';
import type { StoryboardStyle } from '../_lib/storyboard-prompt';
import type { StoryboardFrameCount } from '../_lib/storyboard-templates';
import type { StoryboardOptionalField } from '../_components/StoryboardBuilderPanel';

import type { StoryboardBrief as Brief } from './useStoryboardGuestDraft';

const blank: Brief = { subject: '', action: '', dialogue: '', visualNotes: '', style: 'cinema', byLength: {} };

function exampleBrief(locale: string): Brief {
  const example = storyboardExample(locale);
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

export function useStoryboardBrief(locale: string, count: StoryboardFrameCount, startWithExample: boolean) {
  const example = useMemo(() => storyboardExample(locale, count), [locale, count]);
  const [layout, setLayout] = useState<StoryboardLayout>('visual');
  const [brief, setBrief] = useState<Brief>(() => startWithExample ? exampleBrief(locale) : blank);
  const [previous, setPrevious] = useState<Brief | null>(startWithExample ? blank : null);
  const [activeOptionalField, setField] = useState<StoryboardOptionalField | null>(null);
  const directions = brief.byLength[count] ?? [];
  const cuts = storyboardCuts(count, undefined, brief.timing?.[count]);

  function update(fields: Partial<Brief>) {
    setBrief((current) => ({ ...current, ...fields }));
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
    setBrief(previous ?? exampleBrief(locale));
    setField(null);
    const input = document.getElementById('storyboard-scene');
    input?.focus({ preventScroll: true });
    input?.scrollIntoView?.({ block: 'nearest' });
  }

  return {
    cuts, setCuts: (value: number[]) => update({ timing: { ...brief.timing, [count]: value } }),
    setDirections: (value: string[]) => update({ byLength: { ...brief.byLength, [count]: value } }),
    example, directions, setDirection, toggleExample, usingExample: Boolean(previous),
    layout, setLayout,
    startNext: (nextLayout: StoryboardLayout) => {
      setPrevious(null);
      setBrief({ ...blank, style: brief.style });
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
      onSubjectChange: (subject: string) => update({ subject }),
      onActionChange: (action: string) => update({ action }),
      onDialogueChange: (dialogue: string) => update({ dialogue }),
      onVisualNotesChange: (visualNotes: string) => update({ visualNotes }),
      onOptionalFieldToggle: (field: StoryboardOptionalField) => setField((current) => current === field ? null : field),
    },
  };
}
