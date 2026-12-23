'use client';

import clsx from 'clsx';
import type { ReactNode } from 'react';
import { ComposerPromptClear } from './ComposerPromptClear.client';

export function ComposerPromptHeader({ promptId, promptLabel, prompt, onPromptChange, promptMaxChars, promptCharCount, promptTooLong, multiPromptEnabled, multiPromptAction, dictation, locale, hideLabel = false }: {
  promptId: string;
  promptLabel: string;
  hideLabel?: boolean;
  prompt: string;
  onPromptChange: (value: string) => void;
  promptMaxChars?: number;
  promptCharCount?: number;
  promptTooLong: boolean;
  multiPromptEnabled: boolean;
  multiPromptAction?: ReactNode;
  dictation?: ReactNode;
  locale: string;
}) {
  return <div className="flex w-full items-center justify-between gap-2">
    <div className="flex min-w-0 flex-wrap items-center gap-x-2">
      {multiPromptEnabled
        ? <h2 id={`${promptId}-heading`} className={hideLabel ? 'sr-only' : 'text-[11px] font-semibold uppercase tracking-micro text-text-muted'}>{promptLabel}</h2>
        : <label htmlFor={promptId} className={hideLabel ? 'sr-only' : 'text-[11px] font-semibold uppercase tracking-micro text-text-muted'}>{promptLabel}</label>}
      {typeof promptMaxChars === 'number' ? (
        <div data-composer-prompt-count className={clsx('text-[12px]', promptTooLong ? 'text-error' : 'text-text-muted')}>
          {promptCharCount ?? prompt.length}/{promptMaxChars}
        </div>
      ) : null}
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {dictation}
      {multiPromptAction}
      {!multiPromptEnabled ? <ComposerPromptClear prompt={prompt} onPromptChange={onPromptChange} inputId={promptId} locale={locale} /> : null}
    </div>
  </div>;
}
