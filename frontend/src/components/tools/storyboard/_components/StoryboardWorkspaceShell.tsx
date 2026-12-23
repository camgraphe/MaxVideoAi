import Link from 'next/link';
import type { ReactNode } from 'react';
import { FEATURES } from '@/content/feature-flags';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

export function StoryboardLoadingShell() {
  return <main className="flex min-h-dvh flex-col bg-[#101113]" aria-busy>
    <div className="h-14 border-b border-white/10" />
    <div className="grid flex-1 items-center gap-8 p-6 lg:grid-cols-[1fr_26%]">
      <div className="grid grid-cols-2 gap-4 motion-safe:animate-pulse sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-video rounded-md bg-white/5"/>)}
      </div>
      <div className="h-full bg-white/5"/>
    </div>
  </main>;
}

export function StoryboardWorkspaceShell({ copy, locale, children, modals }: {
  copy: StoryboardCopy; locale: string; children: ReactNode; modals: ReactNode;
}) {
  if (!FEATURES.workflows.toolsSection) return <main className="min-h-screen bg-bg p-6 text-text-primary">
    <Link href={'/app/tools?lang=' + locale}>{copy.backToTools}</Link>
    <h1 className="mt-4 text-2xl font-semibold">{copy.disabledTitle}</h1>
    <p>{copy.disabledBody}</p>
  </main>;

  return <>{children}{modals}</>;
}
