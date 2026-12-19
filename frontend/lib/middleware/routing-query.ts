import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { chapterTime } from '../academy/time-link';
import { splitLocaleFromPath } from './routing-locale';

const QUERY_PARAM_STRIP_PREFIXES = [
  '/models',
  '/modeles',
  '/modelos',
  '/pay-as-you-go-ai-video-generator',
  '/pricing',
  '/tarifs',
  '/precios',
  '/examples',
  '/blog',
  '/legal',
  '/docs',
  '/academy',
  '/workflows',
  '/studio',
  '/status',
  '/tools',
  '/ai-video-engines',
  '/changelog',
  '/contact',
  '/about',
  '/company',
  '/video',
  '/login',
];
const QUERY_PARAM_ALLOWLISTS = {
  examples: new Set(['sort', 'engine', 'page']),
  contact: new Set(['submitted', 'error', 'error_code']),
  login: new Set(['next', 'mode', 'authError', 'code', 'state', 'flow']),
  video: new Set(['from']),
  compare: new Set(['order']),
};
const APP_NOINDEX_PREFIXES = ['/app', '/generate', '/dashboard', '/jobs', '/billing', '/settings', '/account', '/connect'];

function shouldStripQueryParams(pathWithoutLocale: string): boolean {
  if (['/', '/higgsfield-alternative', '/openart-alternative'].includes(pathWithoutLocale)) {
    return true;
  }
  return QUERY_PARAM_STRIP_PREFIXES.some((prefix) => pathWithoutLocale.startsWith(prefix));
}

function isTrackingParam(key: string): boolean {
  const normalized = key.toLowerCase();
  return (
    normalized.startsWith('utm_') ||
    normalized === 'gclid' ||
    normalized === 'fbclid' ||
    normalized === 'nolocale' ||
    normalized === 'nxtplocale'
  );
}

function hasTrackingParams(params: URLSearchParams): boolean {
  for (const key of params.keys()) {
    if (isTrackingParam(key)) {
      return true;
    }
  }
  return false;
}

export function shouldMarkTrackingNoindex(req: NextRequest, pathname: string, isAdminRoute: boolean): boolean {
  if (isAdminRoute) {
    return false;
  }
  const { pathWithoutLocale } = splitLocaleFromPath(pathname);
  const hasContactResult = pathWithoutLocale === '/contact' &&
    (req.nextUrl.searchParams.has('submitted') || req.nextUrl.searchParams.has('error'));
  if (!hasTrackingParams(req.nextUrl.searchParams) && !hasContactResult) {
    return false;
  }
  return shouldStripQueryParams(pathWithoutLocale);
}

export function shouldMarkAppNoindex(pathname: string): boolean {
  const normalized = pathname.toLowerCase();
  return APP_NOINDEX_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`));
}

function resolveQueryAllowlist(pathWithoutLocale: string): Set<string> | null {
  if (
    pathWithoutLocale === '/examples' ||
    pathWithoutLocale.startsWith('/examples/') ||
    pathWithoutLocale === '/galerie' ||
    pathWithoutLocale.startsWith('/galerie/') ||
    pathWithoutLocale === '/galeria' ||
    pathWithoutLocale.startsWith('/galeria/')
  ) {
    return QUERY_PARAM_ALLOWLISTS.examples;
  }
  if (
    pathWithoutLocale.startsWith('/ai-video-engines') ||
    pathWithoutLocale.startsWith('/comparatif') ||
    pathWithoutLocale.startsWith('/comparativa')
  ) {
    return QUERY_PARAM_ALLOWLISTS.compare;
  }
  if (pathWithoutLocale === '/contact') {
    return QUERY_PARAM_ALLOWLISTS.contact;
  }
  if (pathWithoutLocale === '/login') {
    return QUERY_PARAM_ALLOWLISTS.login;
  }
  if (pathWithoutLocale.startsWith('/video')) {
    return QUERY_PARAM_ALLOWLISTS.video;
  }
  return null;
}

function isExamplesGalleryPath(pathWithoutLocale: string): boolean {
  return (
    pathWithoutLocale === '/examples' ||
    pathWithoutLocale.startsWith('/examples/') ||
    pathWithoutLocale === '/galerie' ||
    pathWithoutLocale.startsWith('/galerie/') ||
    pathWithoutLocale === '/galeria' ||
    pathWithoutLocale.startsWith('/galeria/')
  );
}

export function normalizePublicQueryParams(req: NextRequest, pathname: string): NextResponse | null {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return null;
  }
  const { pathWithoutLocale } = splitLocaleFromPath(pathname);
  if (!shouldStripQueryParams(pathWithoutLocale)) {
    return null;
  }
  const params = req.nextUrl.searchParams;
  if (!params.size) {
    return null;
  }
  if (isExamplesGalleryPath(pathWithoutLocale)) {
    // Examples pages implement route-aware canonicalization in app code.
    // Skip middleware-level cleanup to avoid multi-hop redirects.
    return null;
  }
  const allowlist = resolveQueryAllowlist(pathWithoutLocale);
  // The reader checks the actual duration. Never keep a timestamp on the index.
  const lessonTime = /^\/academy\/[^/]+\/?$/.test(pathWithoutLocale) && chapterTime(params) !== null;
  let changed = false;
  const cleanedParams = new URLSearchParams();
  params.forEach((value, key) => {
    if ((lessonTime && key === 't') || (allowlist && allowlist.has(key)) || isTrackingParam(key)) {
      cleanedParams.append(key, value);
    } else {
      changed = true;
    }
  });
  if (!changed) {
    return null;
  }
  const cleaned = req.nextUrl.clone();
  const nextQuery = cleanedParams.toString();
  cleaned.search = nextQuery ? `?${nextQuery}` : '';
  return NextResponse.redirect(cleaned, 301);
}
