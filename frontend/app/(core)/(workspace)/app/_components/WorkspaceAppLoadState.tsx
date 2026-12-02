'use client';

import Link from 'next/link';
import type { VideoGroup } from '@/types/video-groups';
import { creatorWorkspaceCopy } from '../_lib/workspace-creator-mode';
import type { useWorkspaceAppBootstrap } from '../_hooks/useWorkspaceAppBootstrap';
import { WorkspaceBootSurface } from './WorkspaceBootSurface';

type WorkspaceAppLoadStateOptions = {
  app: Pick<ReturnType<typeof useWorkspaceAppBootstrap>,
    'authLoading' | 'creatorMode' | 'engines' | 'enginesError' | 'isLoading' | 'uiLocale' | 'workspaceCopy'>;
  hasForm: boolean;
  hasSelectedEngine: boolean;
  initialPreviewFallbackGroup: VideoGroup | null;
  initialPreviewPosterSrc: string | null;
};

export function shouldShowWorkspaceBootSurface({
  authLoading,
  engineCount,
  isLoading,
}: { authLoading: boolean; engineCount: number; isLoading: boolean }): boolean {
  return engineCount === 0 && (authLoading || isLoading);
}

export function getWorkspaceAppLoadState({
  app,
  hasForm,
  hasSelectedEngine,
  initialPreviewFallbackGroup,
  initialPreviewPosterSrc,
}: WorkspaceAppLoadStateOptions) {
  const { authLoading, enginesError, isLoading } = app;
  const engineCount = app.engines.length;
  const creatorCopy = app.creatorMode ? creatorWorkspaceCopy[app.uiLocale] : null;
  const { loadEngines: loadEnginesError, noEngines } = app.workspaceCopy.errors;
  const noEnginesError = creatorCopy?.empty ?? noEngines;
  if (shouldShowWorkspaceBootSurface({ authLoading, engineCount, isLoading })) {
    return (
      <WorkspaceBootSurface
        initialPreviewGroup={initialPreviewFallbackGroup}
        initialPreviewPosterSrc={initialPreviewPosterSrc}
      />
    );
  }

  const exitLink = creatorCopy && (
    <Link href="/app" prefetch={false} className="underline">{creatorCopy.exit}</Link>
  );

  if (enginesError && engineCount === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-bg text-state-warning">
        <span>{loadEnginesError}: {enginesError.message}</span>
        {exitLink}
      </main>
    );
  }

  if (!hasSelectedEngine || !hasForm) {
    if (engineCount > 0) {
      return (
        <WorkspaceBootSurface
          initialPreviewGroup={initialPreviewFallbackGroup}
          initialPreviewPosterSrc={initialPreviewPosterSrc}
        />
      );
    }

    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-bg text-text-secondary">
        {noEnginesError}
        {exitLink}
      </main>
    );
  }

  return null;
}
