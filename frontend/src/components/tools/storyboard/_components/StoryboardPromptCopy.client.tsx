'use client';

import { Check, Copy } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import s from './storyboard-desk.module.css';

export type PromptCopyResult = { prompt: string; success: boolean };

/** The visible duration and accessible name identify which text will leave Milo.
 * Keep the scope stable even after copying it or when a board is retimed. */
export function StoryboardPromptCopy({ copy, prompt, scope, seconds, copied, onResult }: {
  copy: StoryboardCopy;
  prompt: string;
  scope?: string;
  seconds?: number;
  copied: boolean;
  onResult: (result: PromptCopyResult) => void;
}) {
  const timed = seconds != null && Boolean(scope);
  const label = timed ? copy.copySeconds.replace('{seconds}', String(seconds)) : copy.copyPrompt;
  const name = timed ? `${label} · ${scope}` : label;
  async function write() {
    try {
      await navigator.clipboard.writeText(prompt);
      onResult({ prompt, success: true });
    } catch {
      onResult({ prompt, success: false });
    }
  }
  return <button type="button" className={s.inline} disabled={!prompt.trim()} onClick={write}
    title={name} aria-label={name}>
    {copied ? <Check size={15}/> : <Copy size={15}/>}
    <span aria-live="polite">{copied ? (timed ? `${copy.copied} · ${seconds} s` : copy.copied) : label}</span>
  </button>;
}
