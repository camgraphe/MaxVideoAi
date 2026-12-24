'use client';

import { lazy, Suspense, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { InlineMiloConversation } from '@/components/composer/PromptAssistanceComposer.client';
import type { PromptAssistanceContext } from '@/components/composer/usePromptAssistancePreview';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

const Composer = lazy(() => import('@/components/composer/PromptAssistanceComposer.client')
  .then(module => ({ default: module.PromptAssistanceComposer })));

type Props = {
  copy: StoryboardCopy;
  locale: string;
  context: PromptAssistanceContext;
  expectedImages: number;
  loadingBoards: boolean;
  disabled: boolean;
  onBlock: (value: boolean) => void;
  draft: string;
  onChange: (text: string) => void;
  children: ReactNode;
  conversation?: InlineMiloConversation;
  references?: ReactNode;
};

/** The same account, levels, review steps, reference checks and ledger as Create. */
export function StoryboardMiloWriter({ copy, locale, conversation, references, context, expectedImages, loadingBoards, disabled, onBlock, draft, onChange, children }: Props) {
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-storyboard-milo={context.live?.surface}>
    {expectedImages > (context.live?.references.length ?? 0) &&
      <p className="text-xs text-text-secondary" role="status">{loadingBoards ? copy.miloLoadingBoards : copy.miloTextOnly}</p>}
    <Suspense fallback={<div className="flex items-center gap-2 p-4 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Milo</div>}>
      <Composer locale={locale} conversation={conversation} renderReferences={references ? () => references : undefined}
        modelLabel={copy.title} context={context}
        draftText={draft} maxLength={2400} onApplyText={onChange}
        blocked={disabled || loadingBoards} onGenerationStateChange={state => onBlock(state.blocked)}>
        {children}
      </Composer>
    </Suspense>
  </div>;
}
