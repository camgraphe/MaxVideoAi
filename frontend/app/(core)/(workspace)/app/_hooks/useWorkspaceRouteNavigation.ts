import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

import { creatorWorkspaceHref } from '../_lib/workspace-creator-mode';

export function useWorkspaceRouteNavigation(creatorMode = false) {
  const router = useRouter();

  // First-use onboarding stays in the workspace's existing starter feed.
  // Never replace an explicit creation/auth continuation with a gallery redirect.
  const replaceWorkspaceRoute = useCallback(
    (href: string) => {
      router.replace(creatorWorkspaceHref(href, creatorMode));
    },
    [creatorMode, router]
  );

  return {
    replaceWorkspaceRoute,
  };
}
