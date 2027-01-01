import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';
import { mobileSignupConfirmation } from './mobile-signup';
import { isMcpConsentTarget } from '@/lib/mcp-oauth-continuation';
import { safeInternalReturnTarget } from '@/lib/auth-return-target';
import { getAuthRequestUrl } from '@/lib/auth-request-url';
import { createSupabaseMiddlewareClient } from '@/lib/supabase-ssr';
import { PASSWORD_RECOVERY_PATH, safeRecoveryNext } from '@/lib/password-recovery';

export const dynamic = 'force-dynamic';

const DEFAULT_NEXT_PATH = '/generate';

function sanitizeNextPath(value: string | null): string {
  if (!value) return DEFAULT_NEXT_PATH;
  const trimmed = safeInternalReturnTarget(value, DEFAULT_NEXT_PATH);
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return DEFAULT_NEXT_PATH;
  if (trimmed.startsWith('/login') || trimmed.startsWith('/api') || trimmed.startsWith('/_next')) {
    return DEFAULT_NEXT_PATH;
  }
  return trimmed;
}

function markAuthRedirectResponse(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.append('Vary', 'Cookie');
  return response;
}

function buildLoginRedirect(origin: string, nextPath: string): URL {
  const loginUrl = new URL('/login', origin);
  loginUrl.searchParams.set('mode', 'signin');
  if (nextPath && nextPath !== DEFAULT_NEXT_PATH) {
    loginUrl.searchParams.set('next', nextPath);
  }
  return loginUrl;
}

async function exchangeCodeOnServer(req: NextRequest, code: string, nextPath: string): Promise<NextResponse | null> {
  const redirectUrl = new URL(nextPath, getAuthRequestUrl(req));
  const response = markAuthRedirectResponse(NextResponse.redirect(redirectUrl));
  const supabase = createSupabaseMiddlewareClient(req, response);

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.session) {
      return null;
    }
    return response;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const requestUrl = getAuthRequestUrl(req);
  // A native email verifier stays on the device. Middleware can move lang to its cookie.
  if (requestUrl.searchParams.get('flow') === 'mobile-signup') {
    return mobileSignupConfirmation(requestUrl.searchParams, req.cookies.get(LOCALE_COOKIE)?.value);
  }
  const code = requestUrl.searchParams.get('code');
  const state = requestUrl.searchParams.get('state');
  const providerError = requestUrl.searchParams.get('error');
  const signupFlow = requestUrl.searchParams.get('flow') === 'signup';
  const nextParam = requestUrl.searchParams.get('next');
  const nextPath = sanitizeNextPath(nextParam);

  // Recovery must not use OAuth's existing-session fallback or leave for the app.
  // The dedicated form verifies the proof after an explicit user action.
  if (requestUrl.searchParams.get('flow') === 'recovery') {
    const recoveryUrl = new URL(PASSWORD_RECOVERY_PATH, requestUrl.origin);
    recoveryUrl.searchParams.set('next', safeRecoveryNext(nextParam));
    for (const name of ['code', 'token_hash', 'error', 'lang']) {
      const value = requestUrl.searchParams.get(name);
      if (value) recoveryUrl.searchParams.set(name, value);
    }
    return markAuthRedirectResponse(NextResponse.redirect(recoveryUrl));
  }

  // An expired signup link may carry its error only in the browser fragment.
  const missingSignupCode = signupFlow && !code && isMcpConsentTarget(nextPath);
  if (providerError || code || missingSignupCode) {
    const loginUrl = buildLoginRedirect(requestUrl.origin, nextPath);
    if (providerError || missingSignupCode) {
      loginUrl.searchParams.set('authError', signupFlow ? 'signup_link_failed' : 'oauth_callback_failed');
      return markAuthRedirectResponse(NextResponse.redirect(loginUrl));
    }
    if (!code) {
      return markAuthRedirectResponse(NextResponse.redirect(loginUrl));
    }

    const serverExchangeResponse = await exchangeCodeOnServer(req, code, nextPath);
    if (serverExchangeResponse) {
      return serverExchangeResponse;
    }

    loginUrl.searchParams.set('code', code);
    if (signupFlow) loginUrl.searchParams.set('flow', 'signup');
    if (state) {
      loginUrl.searchParams.set('state', state);
    }
    return markAuthRedirectResponse(NextResponse.redirect(loginUrl));
  }

  return markAuthRedirectResponse(NextResponse.redirect(new URL(nextPath, requestUrl.origin)));
}
