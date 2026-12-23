'use client';

import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { PromptAssistanceContext } from '@/components/composer/usePromptAssistancePreview';
import { PROMPT_ASSISTANCE_LIVE } from '@/lib/prompt-assistance/contract';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

const Composer = lazy(() => import('@/components/composer/PromptAssistanceComposer.client')
  .then(module => ({ default: module.PromptAssistanceComposer })));

type Props = {
  copy: StoryboardCopy;
  locale: string;
  context: PromptAssistanceContext;
  expectedImages: number;
  disabled: boolean;
  onBlock: (value: boolean) => void;
  draft: string;
  onChange: (text: string) => void;
  children: ReactNode;
};

/** The same account, levels, review steps, reference checks and ledger as Create. */
export function StoryboardMiloWriter({ copy, locale, context, expectedImages, disabled, onBlock, draft, onChange, children }: Props) {
  const video = context.live?.surface === 'video';
  const editing = context.live?.storyboard?.editShots;
  const voice = context.live?.storyboard?.voice;
  const actions = voice ? [
    { label: copy.miloLine, message: copy.miloLineMessage },
    { label: copy.miloShorten, message: copy.miloShortenMessage },
  ] : [
    video ? { label: copy.miloVideo, message: copy.miloVideoMessage }
      : editing ? { label: copy.miloSelectedAction, message: copy.miloSelectedMessage }
      : { label: copy.miloPlan, message: copy.miloPlanMessage },
    { label: copy.miloPolish, message: copy.miloPolishMessage },
  ];
  return <div className="min-w-0 space-y-2" data-storyboard-milo={context.live?.surface}>
    {expectedImages > (context.live?.references.length ?? 0) && <p className="text-xs text-text-secondary" role="status">{copy.miloTextOnly}</p>}
    <Suspense fallback={<div className="flex items-center gap-2 p-4 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Milo</div>}>
      <Composer locale={locale} modelLabel={voice ? copy.dialogueLabel : video ? copy.videoPrompt : copy.miloPlanSource} context={context}
        writingActions={actions} draftText={draft} maxLength={voice ? 240 : video ? 2400 : 1600} onApplyText={onChange}
        blocked={disabled} onGenerationStateChange={state => onBlock(state.blocked)}>
        {children}
      </Composer>
    </Suspense>
  </div>;
}

export function MiloButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  if (!PROMPT_ASSISTANCE_LIVE) return null;
  return <button type="button" onClick={onClick} disabled={disabled}
    data-milo-trigger className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-text-primary hover:bg-surface-2 disabled:opacity-50">
    <Sparkles size={16} aria-hidden />{label}
  </button>;
}

export function useVideoMilo() {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  return { open, setOpen, blocked, setBlocked };
}
