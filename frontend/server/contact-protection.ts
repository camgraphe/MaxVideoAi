import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { query } from '@/lib/db';
import { getTurnstileConfiguration, selectTurnstileWidget } from '@/server/turnstile-widgets';

const WINDOW_MS = 300_000;
const LIMIT = 5;
const local = new Map<string, number>();
let currentWindow = 0;

// Vercel terminates the connection. Ignore user-provided proxy and Cloudflare hints.
function contactIp(headers: Headers): string | null {
  const ip = (headers.get('x-vercel-forwarded-for') || headers.get('x-real-ip'))?.trim();
  return ip && isIP(ip) ? ip : null;
}

export async function takeContactAttempt(key: string, expiresAt: number) {
  const [result] = await query<{ allowed: boolean }>(
    `WITH expired AS (
       DELETE FROM public.contact_rate_limits WHERE bucket_key IN (
         SELECT bucket_key FROM public.contact_rate_limits WHERE expires_at < now() - interval '5 minutes'
         ORDER BY expires_at LIMIT 32 FOR UPDATE SKIP LOCKED
       )
     ), accepted AS (
       INSERT INTO public.contact_rate_limits AS counts (bucket_key, expires_at, attempts)
       VALUES ($1, to_timestamp($2), 1)
       ON CONFLICT (bucket_key) DO UPDATE SET attempts = counts.attempts + 1
       WHERE counts.attempts < $3
       RETURNING 1
     ) SELECT EXISTS (SELECT FROM accepted) AS allowed`,
    [key, expiresAt / 1000, LIMIT]
  );
  return result.allowed;
}

type Failure = { error: 'verification_unavailable' | 'verification_required' | 'rate_limited'; status: 403 | 429 | 503; retryAfter?: number };
const unavailable = { error: 'verification_unavailable', status: 503 } as const;
const rejected = { error: 'verification_required', status: 403 } as const;

export async function beginContactAttempt(headers: Headers): Promise<Failure | { secret: string; ip: string | null }> {
  const config = getTurnstileConfiguration();
  const widget = config.kind === 'ready' && selectTurnstileWidget(config, config.activeSiteKey);
  if (!widget) return unavailable;
  const ip = contactIp(headers);
  if (!ip && process.env.VERCEL === '1') return unavailable;
  if (ip) {
    const now = Date.now();
    const window = Math.floor(now / WINDOW_MS);
    const expires = (window + 1) * WINDOW_MS;
    const key = createHmac('sha256', widget.secret).update('contact:' + window + ':' + ip).digest('hex');
    const limited = { error: 'rate_limited', status: 429, retryAfter: Math.ceil((expires - now) / 1000) } as const;
    // Keep repeated over-limit requests away from the pool. Cap memory for rotating IPs.
    if (window !== currentWindow) {
      local.clear();
      currentWindow = window;
    }
    const count = local.get(key) ?? 0;
    if (count >= LIMIT) return limited;
    if (local.size >= 4096 && !count) local.delete(local.keys().next().value!);
    local.set(key, count + 1);
    try {
      if (!await takeContactAttempt(key, expires)) {
        if (currentWindow === window) local.set(key, LIMIT);
        return limited;
      }
    } catch {
      // A storage outage must not disable verification or take down support.
      console.warn('[contact] using instance rate limit');
    }
  }
  return { ip, secret: widget.secret };
}

export async function verifyContactToken(
  token: unknown, hostname: string, attempt: { secret: string; ip: string | null }
): Promise<Failure | null> {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return rejected;
  const body = new URLSearchParams({ secret: attempt.secret, response: token });
  if (attempt.ip) body.set('remoteip', attempt.ip);
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return unavailable;
    const result = await response.json();
    if (result?.success !== true || result.action !== 'contact' || result.hostname !== hostname) return rejected;
    return null;
  } catch {
    return unavailable;
  }
}
