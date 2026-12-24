import Link from 'next/link';
import { HeaderBar } from '@/components/HeaderBar';
import { AppSidebar } from '@/components/AppSidebar';
import type { ReactNode } from 'react';
import { FEATURES } from '@/content/feature-flags';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

function ToolsWorkspace({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-bg">
    <HeaderBar />
    <div className="flex min-w-0 flex-1 flex-col md:flex-row">
      <AppSidebar />
      {children}
    </div>
  </div>;
}

export function StoryboardLoadingShell() {
  return <ToolsWorkspace><main className="flex min-w-0 flex-1 flex-col bg-bg" aria-busy>
    <div className="h-14 border-b border-border" />
    <div className="grid flex-1 items-center gap-8 p-6 lg:grid-cols-[1fr_26%]">
      <div className="grid grid-cols-2 gap-4 motion-safe:animate-pulse sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-video rounded-md bg-surface-2"/>)}
      </div>
      <div className="h-full bg-surface-2"/>
    </div>
  </main></ToolsWorkspace>;
}

export function StoryboardWorkspaceShell({ copy, locale, children, modals }: {
  copy: StoryboardCopy; locale: string; children: ReactNode; modals: ReactNode;
}) {
  if (!FEATURES.workflows.toolsSection) return <main className="min-h-screen bg-bg p-6 text-text-primary">
    <Link href={'/app/tools?lang=' + locale}>{copy.backToTools}</Link>
    <h1 className="mt-4 text-2xl font-semibold">{copy.disabledTitle}</h1>
    <p>{copy.disabledBody}</p>
  </main>;

  return <ToolsWorkspace>{children}{modals}</ToolsWorkspace>;
}
