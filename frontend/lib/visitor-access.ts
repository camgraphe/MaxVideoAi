const VISITOR_WORKSPACE_RAW = (process.env.NEXT_PUBLIC_VISITOR_WORKSPACE_ACCESS ?? 'true').trim().toLowerCase();

export const VISITOR_WORKSPACE_ENABLED =
  VISITOR_WORKSPACE_RAW !== 'false' &&
  VISITOR_WORKSPACE_RAW !== '0' &&
  VISITOR_WORKSPACE_RAW !== 'off' &&
  VISITOR_WORKSPACE_RAW !== 'disabled';

const creatorPath = /^\/app\/tools\/(?:lip-sync|product-photo-editor|product-video-editor|motion-transfer|subtitles|video-focus-fix)$/;

/** Result links open a private job after signing in, even on a guest-browsable page. */
export function isOwnedWorkspaceResultLink(pathname: string, search: URLSearchParams): boolean {
  const path = pathname.replace(/\/+$/, '');
  if (creatorPath.test(path)) {
    return ['operation', 'document', 'revision', 'project', 'sequence', 'sequenceRevision', 'job', 'asset'].some(key => search.has(key));
  }
  if (!search.get('job')?.trim()) return false;
  return path === '/app' || path === '/app/image' || path === '/app/audio' || path === '/app/tools/storyboard'
    || (path === '/app/library' && search.get('view') === 'review');
}

export function canVisitorBrowseWorkspacePath(pathname: string): boolean {
  if (!VISITOR_WORKSPACE_ENABLED) return false;
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return (
    normalized === '/app' ||
    normalized === '/app/audio' ||
    normalized === '/app/studio' ||
    normalized === '/app/studio/projects' ||
    normalized === '/app/tools' ||
    normalized === '/app/tools/angle' ||
    normalized === '/app/tools/storyboard' ||
    normalized === '/app/tools/character-builder' ||
    normalized === '/app/tools/upscale' ||
    normalized === '/app/tools/background-removal' ||
    normalized === '/app/tools/restore-video' ||
    normalized === '/app/tools/denoise' ||
    normalized === '/app/tools/fix-blur' ||
    creatorPath.test(normalized) ||
    normalized === '/app/tools/smooth-motion' ||
    normalized === '/dashboard' ||
    normalized === '/jobs' ||
    normalized === '/app/image' ||
    normalized === '/app/library' ||
    normalized === '/billing' ||
    normalized === '/settings'
  );
}
