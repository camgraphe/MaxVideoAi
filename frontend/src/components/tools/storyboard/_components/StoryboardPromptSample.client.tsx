'use client';

import React, { useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export type PromptSampleCopy = { copyPrompt: string; copied: string; copyManually: string };

export function StoryboardPromptSample({ text, copy }: { text: string; copy: PromptSampleCopy }) {
  const block = useRef<HTMLPreElement>(null);
  const [last, setLast] = useState<{ text: string; copied: boolean } | null>(null);
  const status = last?.text === text ? last.copied : undefined;
  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(text);
      setLast({ text, copied: true });
    } catch {
      const selection = window.getSelection();
      if (block.current && selection) {
        const range = document.createRange();
        range.selectNodeContents(block.current);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      setLast({ text, copied: false });
    }
  }
  return <div className="min-w-0">
    <pre ref={block} tabIndex={0} data-storyboard-prompt-sample
      className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-bg p-4 font-sans text-sm leading-6 text-text-primary [overflow-wrap:anywhere]">{text}</pre>
    <div className="mt-1 flex flex-wrap items-center justify-end gap-3">
      {status === false && <span role="status" className="text-sm">{copy.copyManually}</span>}
      <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium" onClick={copyPrompt}>
        {status ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        <span aria-live="polite">{status ? copy.copied : copy.copyPrompt}</span>
      </button>
    </div>
  </div>;
}
