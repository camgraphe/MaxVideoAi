import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createIsbotFromList, list as botPatterns } from 'isbot';
import { defaultLocale, localePathnames } from '@/i18n/locales';
import { isEnglishOnlyMarketingPath } from '@/lib/i18n/marketing-page-fallback';
import mcpPublication from '@/config/mcp-publication.json';
import { FEATURES } from '@/content/feature-flags';
import { LOGOUT_INTENT_COOKIE } from '@/lib/logout-intent-cookie';
import { getMcpApiRewritePath } from '@/lib/mcp-host-routing';
import { isMcpPublicSourcePath } from '@/lib/mcp-publication';
import { canVisitorBrowseWorkspacePath, isOwnedWorkspaceResultLink } from '@/lib/visitor-access';
import { editorialSignInRedirect } from '@/lib/editorial/login';
import { MiddlewareAuthTimeoutError } from '@/lib/middleware/auth-deadline';
import {
  LOGIN_PATH,
  LOCALE_STRIPPABLE_PREFIXES,
  PROTECTED_PREFIXES,
  applyMarketingEdgeCacheHeaders,
  containsLocalePlaceholder,
  canUseLocalAdminBypassForProtectedPath,
  finalizeResponse,
  handleI18nRouting,
  handleMarketingSlug,
  hasLocalePrefix,
  isDottedLocalizedEnglishModelCompatibilityPath,
  isLoopbackHost,
  mergeResponseCookies,
  middlewareAuthUnavailableResponse,
  normalizeLeadingLocaleSegments,
  normalizePublicQueryParams,
  resolveAcademyLessonRedirect,
  resolveLangParamRedirect,
  createCoreLocaleResponse,
  resolveSharedLocaleCookieDomain,
  setLocaleCookies,
  resolveNonPrefixedLocalizedMarketingRedirect,
  rewriteToNotFound,
  shouldHandleLocale,
  shouldMarkAppNoindex,
  shouldMarkTrackingNoindex,
  splitLocaleFromPath,
} from '@/lib/middleware/routing-helpers';

const DOTTED_LOCALIZED_ENGLISH_MODEL_CANDIDATE = /^\/(?:fr|es)\/models\/[^/]*\.[^/]*$/;
const MCP_GATED_NOT_FOUND_SEGMENT = '__mcp-publication-gated__';
// Browser performance tools must take the visitor routing path. The upstream
// bot list also classifies these browsers as bots, independently of our code.
const detectBot = createIsbotFromList(
  botPatterns.filter((pattern) => !['chrome-lighthouse', 'headless', 'pagespeed'].includes(pattern))
);

function rewriteGatedMcpRouteToNotFound(req: NextRequest, localePrefix: string) {
  const notFoundUrl = req.nextUrl.clone();
  const localePath = localePrefix || `/${defaultLocale}`;
  notFoundUrl.pathname = `${localePath}/${MCP_GATED_NOT_FOUND_SEGMENT}`.replace(/\/{2,}/g, '/');
  notFoundUrl.search = '';
  const response = NextResponse.rewrite(notFoundUrl, { status: 404 });
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export async function middleware(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  const userAgent = req.headers.get('user-agent') ?? '';
  const isLoopbackRequest = isLoopbackHost(req.headers.get('x-forwarded-host') ?? host);
  const bypassLocaleRedirect =
    isLoopbackRequest ||
    req.nextUrl.pathname === '/' ||
    req.nextUrl.searchParams.get('nolocale') === '1';
  const logoutIntentCookieValue = req.cookies.get(LOGOUT_INTENT_COOKIE)?.value;
  const hasLogoutIntentCookie = logoutIntentCookieValue === '1';
  const mcpRewritePath = getMcpApiRewritePath(
    host,
    req.nextUrl.pathname,
    process.env.MCP_API_HOST ?? 'api.maxvideoai.com',
    {
      allowHtmlMarketing: isLoopbackRequest || process.env.MCP_STAGING_ENABLED === 'true',
      method: req.method,
      accept: req.headers.get('accept'),
    },
  );
  if (mcpRewritePath) {
    const target = req.nextUrl.clone();
    target.pathname = mcpRewritePath;
    return NextResponse.rewrite(target);
  }
  if (host.startsWith('www.')) {
    const url = new URL(req.url);
    url.host = host.replace(/^www\./, '');
    return finalizeResponse(NextResponse.redirect(url, 308), hasLogoutIntentCookie);
  }
  const authCode = req.nextUrl.searchParams.get('code');
  if (authCode && req.nextUrl.pathname !== '/auth/callback' && req.nextUrl.pathname !== LOGIN_PATH && req.nextUrl.pathname !== '/auth/reset-password') {
    const callbackUrl = req.nextUrl.clone();
    callbackUrl.pathname = '/auth/callback';
    callbackUrl.search = '';
    callbackUrl.searchParams.set('code', authCode);

    const nextUrl = req.nextUrl.clone();
    nextUrl.searchParams.delete('code');
    nextUrl.searchParams.delete('state');
    nextUrl.searchParams.delete('error');
    nextUrl.searchParams.delete('error_description');
    nextUrl.searchParams.delete('redirect_to');
    nextUrl.searchParams.delete('next');
    const nextPath =
      nextUrl.pathname + (nextUrl.search && nextUrl.search !== '?' ? nextUrl.search : '');
    if (nextPath && nextPath !== '/' && nextPath !== '/auth/callback') {
      callbackUrl.searchParams.set('next', nextPath);
    }

    return finalizeResponse(NextResponse.redirect(callbackUrl), hasLogoutIntentCookie);
  }

  const originalPathname = req.nextUrl.pathname;
  const isDottedModelMatcherCandidate = DOTTED_LOCALIZED_ENGLISH_MODEL_CANDIDATE.test(originalPathname);
  const isDottedModelCompatibilityPath =
    isDottedModelMatcherCandidate && isDottedLocalizedEnglishModelCompatibilityPath(originalPathname);
  if (isDottedModelMatcherCandidate && !isDottedModelCompatibilityPath) {
    return finalizeResponse(NextResponse.next(), hasLogoutIntentCookie);
  }
  let pathname = originalPathname;

  if (containsLocalePlaceholder(pathname)) {
    const { localePrefix } = splitLocaleFromPath(pathname);
    return finalizeResponse(rewriteToNotFound(req, localePrefix), hasLogoutIntentCookie);
  }

  const sanitizedLocalePath = normalizeLeadingLocaleSegments(pathname);
  if (sanitizedLocalePath) {
    pathname = sanitizedLocalePath;
  }

  const langRedirect = resolveLangParamRedirect(req, pathname);
  if (langRedirect) {
    return finalizeResponse(langRedirect, hasLogoutIntentCookie);
  }

  const { localePrefix, pathWithoutLocale } = splitLocaleFromPath(pathname);
  const hasNonLocalizedPrefix =
    Boolean(localePrefix) &&
    Boolean(pathWithoutLocale) &&
    LOCALE_STRIPPABLE_PREFIXES.some((prefix) => pathWithoutLocale.startsWith(prefix));

  const canonicalPathname = hasNonLocalizedPrefix ? pathWithoutLocale || '/' : pathname;
  const normalizedPathname = (canonicalPathname || '/').replace(/\/{2,}/g, '/') || '/';

  if (normalizedPathname !== originalPathname) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = normalizedPathname;
    redirectUrl.search = req.nextUrl.search;
    const redirectResponse = NextResponse.redirect(redirectUrl, hasNonLocalizedPrefix ? 307 : 301);
    if (hasNonLocalizedPrefix) {
      setLocaleCookies(redirectResponse, localePrefix.slice(1), resolveSharedLocaleCookieDomain(req.nextUrl.hostname));
      redirectResponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
      redirectResponse.headers.set('Referrer-Policy', 'no-referrer');
    }
    return finalizeResponse(redirectResponse, hasLogoutIntentCookie);
  }

  pathname = normalizedPathname;
  if (!mcpPublication.publicMarketing && isMcpPublicSourcePath(pathname)) {
    return finalizeResponse(rewriteGatedMcpRouteToNotFound(req, localePrefix), hasLogoutIntentCookie);
  }
  const nonPrefixedLocalizedRedirect = resolveNonPrefixedLocalizedMarketingRedirect(req, pathname);
  if (nonPrefixedLocalizedRedirect) {
    return finalizeResponse(nonPrefixedLocalizedRedirect, hasLogoutIntentCookie);
  }
  const isAdminRoute = pathname.toLowerCase() === '/admin' || pathname.toLowerCase().startsWith('/admin/');
  const isOAuthConsentRoute = pathname.toLowerCase() === '/oauth/consent';
  const appNoindex = shouldMarkAppNoindex(pathname);
  const trackingNoindex = shouldMarkTrackingNoindex(req, pathname, isAdminRoute);
  const publicRedirect = resolveAcademyLessonRedirect(req, pathWithoutLocale, localePrefix)
    ?? normalizePublicQueryParams(req, pathname);
  if (publicRedirect) {
    return finalizeResponse(publicRedirect, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  const isMarketingPath = shouldHandleLocale(pathname);
  const isBotRequest = detectBot(userAgent);

  const marketingResponse =
    isMarketingPath || isDottedModelCompatibilityPath ? handleMarketingSlug(req, pathname) : null;
  if (marketingResponse) {
    return finalizeResponse(marketingResponse, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  let response: NextResponse;

  if (isMarketingPath) {
    const defaultPrefix = localePathnames[defaultLocale];
    if (isEnglishOnlyMarketingPath(pathname)) {
      response = NextResponse.next();
    } else if ((isBotRequest || bypassLocaleRedirect) && !hasLocalePrefix(pathname)) {
      if (defaultPrefix) {
        const rewriteUrl = req.nextUrl.clone();
        const suffix = pathname === '/' ? '' : pathname;
        rewriteUrl.pathname = `/${defaultPrefix}${suffix}`;
        if (bypassLocaleRedirect) {
          rewriteUrl.searchParams.delete('nolocale');
        }
        response = NextResponse.rewrite(rewriteUrl);
      } else {
        response = NextResponse.next();
      }
    } else {
      response = handleI18nRouting(req);
    }
  } else {
    response = createCoreLocaleResponse(req, pathname) ?? NextResponse.next();
  }

  if (isOAuthConsentRoute) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }

  const isProtectedRoute = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!isProtectedRoute) {
    if (
      isMarketingPath &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      !hasLogoutIntentCookie &&
      !req.headers.has('authorization') &&
      !appNoindex
    ) {
      applyMarketingEdgeCacheHeaders(response, pathname);
    }
    return finalizeResponse(response, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  const { updateSession } = await import('@/lib/supabase-ssr');
  let userId: string | null;
  try {
    ({ userId } = await updateSession(req, response));
  } catch (error) {
    if (!(error instanceof MiddlewareAuthTimeoutError)) throw error;
    console.warn('[middleware] auth deadline exceeded');
    return finalizeResponse(middlewareAuthUnavailableResponse(req, response), false, trackingNoindex, appNoindex);
  }

  if (isAdminRoute) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.append('Vary', 'Cookie');
  }

  if (userId) {
    return finalizeResponse(response, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  if (canUseLocalAdminBypassForProtectedPath(req, pathname, FEATURES.studio.adminOnly)) {
    return finalizeResponse(response, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  if (isAdminRoute) {
    const unauthorized = new NextResponse(null, { status: 401 });
    const signIn = editorialSignInRedirect(req);
    if (signIn) {
      mergeResponseCookies(signIn, response);
      return finalizeResponse(signIn, hasLogoutIntentCookie, trackingNoindex, appNoindex);
    }
    unauthorized.headers.set('X-Robots-Tag', 'noindex, nofollow');
    unauthorized.headers.set('Cache-Control', 'private, no-store, max-age=0');
    unauthorized.headers.set('Pragma', 'no-cache');
    unauthorized.headers.append('Vary', 'Cookie');
    mergeResponseCookies(unauthorized, response);
    return finalizeResponse(unauthorized, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  const opensOwnedResult = isOwnedWorkspaceResultLink(pathname, req.nextUrl.searchParams);
  if (hasLogoutIntentCookie && !opensOwnedResult) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = '/';
    redirectUrl.search = '';
    const logoutResponse = NextResponse.redirect(redirectUrl);
    mergeResponseCookies(logoutResponse, response);
    return finalizeResponse(logoutResponse, true, trackingNoindex, appNoindex);
  }

  if (!opensOwnedResult && canVisitorBrowseWorkspacePath(pathname)) {
    return finalizeResponse(response, hasLogoutIntentCookie, trackingNoindex, appNoindex);
  }

  const redirectUrl = req.nextUrl.clone();
  redirectUrl.pathname = LOGIN_PATH;
  redirectUrl.search = '';

  const target =
    req.nextUrl.pathname + (req.nextUrl.search && req.nextUrl.search !== '?' ? req.nextUrl.search : '');
  if (target && target !== LOGIN_PATH) {
    redirectUrl.searchParams.set('next', target);
  }

  const loginResponse = NextResponse.redirect(redirectUrl);
  mergeResponseCookies(loginResponse, response);
  return finalizeResponse(loginResponse, hasLogoutIntentCookie, trackingNoindex, appNoindex);
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/:locale(fr|es)/models/:slug([^/]*\\.[^/]*)',
    '/((?!_next|.*\\..*|api).*)',
  ],
};
