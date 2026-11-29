import { query } from '@/lib/db';
import { createSignedDownloadUrl } from '@/server/storage-read';
import { readWanReferenceGrant, type WanReferenceGrant } from './wan-reference-link';

type Observation = { reference: number; method: 'HEAD' | 'GET'; range: boolean; status: number; observedAt: string };
type Query = (sql: string, params: unknown[]) => Promise<unknown[]>;
type Observer = (attemptId: number, observation: Observation) => Promise<void>;

export async function noteWanReferenceDelivery(attemptId: number, count: number, execute: Query = query) {
  await execute(`UPDATE provider_attempts SET request_snapshot = COALESCE(request_snapshot, '{}'::jsonb)
    || jsonb_build_object('wanMediaDelivery', 'signed_redirect', 'wanMediaLinkCount', $2::int)
    WHERE id = $1`, [attemptId, count]);
}

export async function recordWanReferenceAccess(attemptId: number, observation: Observation, execute: Query = query) {
  // A row-relative atomic append preserves simultaneous probes. Keep only the latest 32 responses.
  await execute(`UPDATE provider_attempts SET request_snapshot = jsonb_set(COALESCE(request_snapshot, '{}'::jsonb),
    '{wanMediaAccess}', ((COALESCE(request_snapshot->'wanMediaAccess', '[]'::jsonb) || $2::jsonb) - (-33)))
    WHERE id = $1`, [attemptId, JSON.stringify([observation])]);
}

const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
const denied = () => new Response(null, { status: 404, headers });

export async function deliverWanReference(request: Request, dependencies: {
  now?: () => number; sign?: typeof createSignedDownloadUrl; observe?: Observer;
  afterResponse?: (callback: () => Promise<void>) => void;
} = {}): Promise<Response> {
  const method = request.method;
  if ((method !== 'HEAD' && method !== 'GET') || request.url.length > 8192) return denied();
  const now = dependencies.now ?? Date.now;
  const grant = readWanReferenceGrant(new URL(request.url), now());
  if (!grant) return denied();

  const response = await redirectToStorage(grant, method, now, dependencies.sign ?? createSignedDownloadUrl);
  const observation = {
    reference: grant.reference, method, range: request.headers.has('range'),
    status: response.status, observedAt: new Date(now()).toISOString(),
  } satisfies Observation;
  const record = async () => {
    try { await (dependencies.observe ?? recordWanReferenceAccess)(grant.attemptId, observation); }
    catch { console.warn('[wan-reference] access observation unavailable', { attemptId: grant.attemptId }); }
  };
  if (dependencies.afterResponse) dependencies.afterResponse(record);
  else await record();
  return response;
}

async function redirectToStorage(grant: WanReferenceGrant, method: 'GET' | 'HEAD', now: () => number, sign: typeof createSignedDownloadUrl) {
  const signingTime = now();
  const expiresInSeconds = grant.expires - Math.ceil(signingTime / 1000);
  if (expiresInSeconds < 1) return denied();
  try {
    const location = await sign(grant.key, { method, expiresInSeconds, signingDate: new Date(signingTime) });
    if (now() >= grant.expires * 1000) return denied();
    // 307 preserves HEAD/GET and Range. The response records the handoff, not final storage delivery.
    return new Response(null, { status: 307, headers: { ...headers, Location: location } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
