'use client';

import { useRef, useState } from 'react';
import { ArrowRight, Check, Copy, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { STORYBOARD_GENERATOR_PROMPT_MAX_CHARS } from '@/lib/storyboard-generator-handoff';
import type { PromptAssistanceContext } from '@/components/composer/usePromptAssistancePreview';
import { StoryboardMiloWriter, MiloButton, useVideoMilo } from './StoryboardMiloWriter.client';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

type Props = {
  copy: StoryboardCopy;
  context?: PromptAssistanceContext;
  expectedImages: number;
  locale: string;
  prompt: string;
  onChange: (value: string) => void;
  onReset: () => void;
  changed: boolean;
  timingLinked: boolean;
  onSend?: (text: string) => void;
};

export function StoryboardVideoPrompt({ copy, context, expectedImages, locale, prompt, changed, timingLinked, onChange, onReset, onSend }: Props) {
  const milo = useVideoMilo();
  const input = useRef<HTMLTextAreaElement>(null);
  const [last, setLast] = useState<{ prompt: string; success: boolean } | null>(null);
  const status = last?.prompt === prompt ? last.success : undefined;
  const blocked = (milo.open && milo.blocked) || !prompt.trim() || prompt.length > STORYBOARD_GENERATOR_PROMPT_MAX_CHARS;
  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setLast({ prompt, success: true });
    } catch {
      input.current?.select();
      setLast({ prompt, success: false });
    }
  }
  const editor = <textarea data-assistance-draft ref={input} aria-label={copy.videoPrompt} rows={10} value={prompt} maxLength={STORYBOARD_GENERATOR_PROMPT_MAX_CHARS}
      onChange={event => onChange(event.currentTarget.value)} spellCheck={false}
      className="block w-full resize-y rounded-xl border border-border bg-bg p-3 text-sm leading-6 text-text-primary focus:border-brand" />;
  return <div className="space-y-2 border-t border-border pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">{copy.videoPrompt}</h3>
      {context && !milo.open && <MiloButton label={copy.askMilo} onClick={() => milo.setOpen(true)} />}
      <button type="button" className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium" disabled={blocked} onClick={copyPrompt}>
        {status ? <Check size={15} /> : <Copy size={15} />}
        <span aria-live="polite">{status ? copy.copied : copy.copyPrompt}</span>
      </button>
    </div>
    <p className="text-xs leading-5 text-text-secondary">{!timingLinked ? copy.timingWarning : changed ? copy.timingLinked : copy.promptHelp}</p>
    {!changed && prompt.includes('…') && <p className="text-xs font-medium text-text-primary">{copy.shortenedPrompt}</p>}
    {context && milo.open
      ? <StoryboardMiloWriter copy={copy} context={context} expectedImages={expectedImages} disabled={false}
          locale={locale} draft={prompt} onBlock={milo.setBlocked} onChange={onChange}>{editor}</StoryboardMiloWriter>
      : editor}
    {prompt.length > STORYBOARD_GENERATOR_PROMPT_MAX_CHARS && <p role="alert" className="text-sm">{copy.promptTooLong}</p>}
    {status === false && <p role="status" className="text-xs text-text-secondary">{copy.copyManually}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-xs tabular-nums text-text-secondary">{prompt.length} / {STORYBOARD_GENERATOR_PROMPT_MAX_CHARS}</span>
      {changed && <button type="button" className="inline-flex min-h-10 items-center gap-1 text-xs font-medium" onClick={onReset}>
        <RotateCcw size={14} />{copy.resetVideoPrompt}
      </button>}
      {onSend && <Button type="button" variant="primary" className="min-h-11" disabled={blocked} onClick={() => onSend(prompt)}>
        {copy.applyToGenerator}<ArrowRight className="size-4" />
      </Button>}
    </div>
  </div>;
}
