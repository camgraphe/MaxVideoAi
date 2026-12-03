import { NextResponse, type NextRequest } from 'next/server';
import { wakeCreatorYouTubeChecks } from './verification';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { readBoundedJsonBody } from '@/server/read-bounded-json-body';
import {
  beginYouTubeConnection,
  disconnectYouTube,
  finishYouTubeConnection,
  youtubeConnectionStatus,
} from './youtube-oauth';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
const closed = () => json({ error: 'Programme fermé.' }, 404);

export async function creatorYouTubeRequest(req: NextRequest) {
  if (!isCreatorRewardsEnabled()) return closed();
  try {
    const { userId } = await getRouteAuthContext(req);
    if (!userId) return json({ error: 'Connectez-vous pour gérer votre chaîne.' }, 401);
    if (req.method === 'GET') return json(await youtubeConnectionStatus(userId));
    const origin = req.headers.get('origin');
    const local =
      process.env.NODE_ENV === 'development' &&
      ['localhost', '127.0.0.1'].includes(req.nextUrl.hostname) &&
      ['localhost', '127.0.0.1'].some(
        (host) =>
          origin === req.nextUrl.protocol + '//' + host + ':' + req.nextUrl.port &&
          req.headers.get('host') === host + ':' + req.nextUrl.port,
      );
    if ((origin !== req.nextUrl.origin && !local) || req.headers.get('sec-fetch-site') === 'cross-site')
      return json({ error: 'Origine non autorisée.' }, 403);
    if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
      return json({ error: 'Utilisez le format JSON.' }, 415);
    const body = (await readBoundedJsonBody(req, 1000).catch(() => null)) as { action?: string } | null;
    if (body?.action === 'connect') {
      const authorizationUrl = await beginYouTubeConnection(userId);
      return authorizationUrl
        ? json({ authorizationUrl })
        : json({ error: 'Connexion YouTube indisponible.' }, 503);
    }
    if (body?.action === 'disconnect') {
      if (!(await disconnectYouTube(userId)))
        return json(
          { error: 'Accès bloqué. Réessayez la déconnexion pour confirmer la révocation auprès de Google.' },
          503,
        );
      return json(await youtubeConnectionStatus(userId));
    }
    return json({ error: 'Demande inconnue.' }, 400);
  } catch {
    return json({ error: 'La connexion YouTube est momentanément indisponible.' }, 503);
  }
}
export async function creatorYouTubeCallback(req: NextRequest) {
  if (!isCreatorRewardsEnabled()) return closed();
  let result = 'error';
  try {
    const { userId } = await getRouteAuthContext(req);
    const params = req.nextUrl.searchParams;
    if (userId)
      result = await finishYouTubeConnection(
        userId,
        params.get('state') ?? '',
        params.has('error') ? null : params.get('code'),
      );
    if (userId && result === 'connected') {
      // The OAuth grant is already committed. A scheduled verification also picks up new connections.
      await wakeCreatorYouTubeChecks(userId).catch(() => undefined);
    }
  } catch {
    /* Do not return or log provider credentials. */
  }
  return new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: '/fr/createurs?vue=credits&youtube=' + result },
  });
}
