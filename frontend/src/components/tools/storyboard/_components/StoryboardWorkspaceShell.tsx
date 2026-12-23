import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AppSidebar } from '@/components/AppSidebar';
import { HeaderBar } from '@/components/HeaderBar';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { ReactNode } from 'react';
import { FEATURES } from '@/content/feature-flags';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

export function StoryboardLoadingShell() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <HeaderBar />
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <AppSidebar />
        <main className="flex-1 p-5 lg:p-7">
          <div className="h-96 animate-pulse rounded-card border border-border bg-surface" />
        </main>
      </div>
    </div>
  );
}

export function StoryboardWorkspaceShell({ copy, locale, children, modals }: {
  copy: StoryboardCopy;
  locale: string;
  children: ReactNode;
  modals: ReactNode;
}) {
  if (!FEATURES.workflows.toolsSection) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <HeaderBar />
        <div className="flex flex-1 min-w-0 flex-col md:flex-row">
          <AppSidebar />
          <main className="flex-1 p-5 lg:p-7">
            <Card className="border border-border bg-surface p-6">
              <h1 className="text-2xl font-semibold text-text-primary">{copy.disabledTitle}</h1>
              <p className="mt-2 text-sm text-text-secondary">{copy.disabledBody}</p>
            </Card>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg dark:bg-transparent">
      <HeaderBar />
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <AppSidebar />
        <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-7">
          <div className="mx-auto w-full max-w-[1540px]">
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <ButtonLink href={`/app/tools?lang=${locale}`} variant="ghost" size="sm" linkComponent={Link} className="px-0">
                <ArrowLeft className="h-4 w-4" />
                {copy.backToTools}
              </ButtonLink>
              <h1 className="border-l border-border pl-4 text-xl font-bold tracking-tight text-text-primary sm:text-2xl">{copy.title}</h1>
              <p className="sr-only">{copy.subtitle}</p>
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(322px,33%)_minmax(0,1fr)] xl:gap-7">
              {children}
            </div>
          </div>
        </main>
      </div>
      {modals}
    </div>
  );
}
