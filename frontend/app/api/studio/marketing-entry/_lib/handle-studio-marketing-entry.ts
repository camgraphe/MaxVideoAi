import { NextRequest, NextResponse } from 'next/server';
import { isStudioCreditEntry, resolveStudioMarketingStarter } from '@/app/(core)/(workspace)/app/studio/_lib/studio-project-marketing-entry';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { locales } from '@/i18n/locales';
import {canVisitorBrowseWorkspacePath} from '@/lib/visitor-access';
import {
  resolveStudioApiAccess,
  type StudioAccessDecision,
} from '@/server/studio/access';

const STUDIO_PROJECTS_PATH = '/app/studio';

function resolveProjectsPath(starter: string | null): string {
  if (!starter || !resolveStudioMarketingStarter(starter)) return '/app/studio';
  return `${STUDIO_PROJECTS_PATH}?starter=${encodeURIComponent(starter)}`;
}

export async function handleStudioMarketingEntry(
  request: NextRequest,
  resolveAccess: (request: NextRequest) => Promise<StudioAccessDecision> = resolveStudioApiAccess,
) {
  const params = request.nextUrl.searchParams;
  const starters = params.getAll('starter');
  const topUp = isStudioCreditEntry({
    panel: params.getAll('panel').length === 1 ? params.get('panel') : undefined,
    starter: starters[0], example: params.getAll('example')[0], continueDraft: params.getAll('continueDraft')[0],
  });
  const projectsPath = topUp ? STUDIO_PROJECTS_PATH+'?panel=credits'
    : resolveProjectsPath(starters.length === 1 ? starters[0] : null);
  const language = request.nextUrl.searchParams.get('lang');
  const locale = locales.find(candidate => candidate === language);
  const access = await resolveAccess(request);
  const guestPath=projectsPath+(locale?(projectsPath.includes('?')?'&':'?')+'lang='+locale:'');
  const destination = access.ok
    ? projectsPath
    : access.status === 401
      ? !topUp && canVisitorBrowseWorkspacePath(STUDIO_PROJECTS_PATH)
        ? guestPath
        : buildLoginHref({ mode: topUp ? 'signin' : 'signup', nextPath: projectsPath, locale })
      : '/app';
  const response = new NextResponse(null, {
    status: 307,
    headers: { Location: destination },
  });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
