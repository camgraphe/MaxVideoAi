'use client';

import { useState } from 'react';
import { ChevronDown, FileText } from 'lucide-react';
import type { StoryboardLayout } from '@/lib/storyboard-grid';
import type { StoryboardDestinationId } from '@/lib/storyboard-destinations';
import type { StoryboardExample } from '@/lib/storyboard-example';
import type { StoryboardOrientation } from '../_lib/storyboard-templates';
import type { StoryboardMiloOptions } from '../_lib/storyboard-milo';
import type { StoryboardShotPlan } from '../_lib/storyboard-shot-plan';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { previewStoryboardVideoPrompt } from '../_lib/storyboard-prompt-preview';
import { StoryboardPromptSample } from './StoryboardPromptSample.client';

type Props = {
  copy: StoryboardCopy;
  scene: StoryboardMiloOptions['scene'];
  destination: StoryboardDestinationId;
  layout: StoryboardLayout;
  example: StoryboardExample;
  orientation: StoryboardOrientation;
  durationSec: number;
  cuts: number[];
  plan: StoryboardShotPlan;
};

export function StoryboardDraftPreview({ copy, scene, destination, layout, example, orientation, durationSec, cuts, plan }: Props) {
  const [open, setOpen] = useState(false);
  const empty = ![scene.scene, scene.action, scene.dialogue, ...plan.shots.map(shot => shot.direction)].some(value => value?.trim());
  const text = open ? previewStoryboardVideoPrompt({
    subject: empty ? example.subject : scene.scene, action: scene.action, dialogue: scene.dialogue, style: scene.style ?? 'cinema',
    frameCount: plan.shots.length, durationSec, orientation, layout, cuts, destination,
    ...(empty ? { directions: example.directions } : { shotPlan: plan }),
  }) : '';
  return <details onToggle={event => setOpen(event.currentTarget.open)} className="group min-w-0 rounded-xl border border-border bg-surface dark:bg-white/[0.03]">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
      <ChevronDown className="size-4 shrink-0 transition group-open:rotate-180" />
      {copy.previewPrompt}
      <FileText className="ml-auto size-4 shrink-0 text-text-secondary" />
    </summary>
    {open && <div className="min-w-0 px-4 pb-2">
      <p className="mb-3 text-sm leading-5 text-text-secondary">{empty && <b>{example.title} · </b>}{copy.previewPromptHelp}</p>
      <StoryboardPromptSample text={text} copy={copy} />
    </div>}
  </details>;
}
