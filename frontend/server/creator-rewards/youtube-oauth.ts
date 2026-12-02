import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { query, withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import { purgeCreatorYouTubeEvidence } from './youtube-purge';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';

const scopes = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];
const tokenEndpoint = 'https://oauth2.googleapis.com/token';
export const youtubeCallbackPath = '/api/creator-rewards/youtube/callback';

function tokenKey() {
  const value = process.env.CREATOR_YOUTUBE_TOKEN_KEY ?? '';
  if (!/^[\da-f]{64}$/i.test(value)) throw new Error('YouTube encryption key unavailable');
  return Buffer.from(value, 'hex');
}
function config() {
  if (!isCreatorRewardsEnabled() || process.env.CREATOR_YOUTUBE_OAUTH_ENABLED !== '1') return null;
  try {
    tokenKey();
    const id = process.env.CREATOR_YOUTUBE_OAUTH_CLIENT_ID;
    const secret = process.env.CREATOR_YOUTUBE_OAUTH_CLIENT_SECRET;
    const callback = new URL(process.env.CREATOR_YOUTUBE_OAUTH_REDIRECT_URI ?? '');
    const development =
      process.env.NODE_ENV !== 'production' && ['127.0.0.1', 'localhost'].includes(callback.hostname);
    if (
      !id ||
      !secret ||
      callback.pathname !== youtubeCallbackPath ||
      callback.username ||
      callback.password ||
      callback.search ||
      callback.hash ||
      (callback.protocol !== 'https:' && !(development && callback.protocol === 'http:'))
    )
      return null;
    return { id, secret, callback };
  } catch {
    return null;
  }
}
const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
function seal(token: string, userId: string, channelId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  cipher.setAAD(Buffer.from(JSON.stringify([userId, channelId])));
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join('.');
}
type Connection = {
  user_id: string;
  channel_id: string;
  connection_id: string;
  encrypted_token: string;
  revoking_at: Date | null;
};
function unseal(row: Connection) {
  const [version, iv, tag, data] = row.encrypted_token.split('.');
  if (version !== 'v1') throw new Error('Unrecognized credential');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(JSON.stringify([row.user_id, row.channel_id])));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}
async function connection(userId: string) {
  return (await query<Connection>('SELECT * FROM creator_youtube_connections WHERE user_id=$1', [userId]))[0];
}
function googleFetch(url: URL | string, init: RequestInit = {}) {
  return fetch(url, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000) });
}
export async function youtubeData<T>(
  path: 'videos' | 'channels',
  parameters: Record<string, string>,
  accessToken: string,
): Promise<T> {
  const url = new URL('https://www.googleapis.com/youtube/v3/' + path);
  url.search = new URLSearchParams(parameters).toString();
  const response = await googleFetch(url, { headers: { Authorization: 'Bearer ' + accessToken } });
  if (!response.ok) throw new Error('YouTube data unavailable');
  return (await response.json()) as T;
}
async function ownedChannel(accessToken: string) {
  const data = await youtubeData<{
    items?: { id?: string; snippet?: { title?: string } }[];
    nextPageToken?: string;
  }>(
    'channels',
    {
      mine: 'true',
      part: 'snippet',
      fields: 'nextPageToken,items(id,snippet/title)',
      maxResults: '2',
    },
    accessToken,
  );
  const item = data.items?.[0];
  if (data.items?.length !== 1 || data.nextPageToken || !item?.id || !/^UC[\w-]{22}$/.test(item.id))
    return null;
  return { id: item.id, title: item.snippet?.title?.slice(0, 200) || item.id };
}
export function youtubeOAuthAvailable() {
  return Boolean(config());
}
export async function beginYouTubeConnection(userId: string) {
  const oauth = config();
  if (!oauth) return null;
  const state = randomBytes(32).toString('base64url'),
    verifier = randomBytes(48).toString('base64url');
  await withDbTransaction(async (tx) => {
    await tx.query('DELETE FROM creator_youtube_oauth_states WHERE expires_at<=now()');
    await tx.query(
      `INSERT INTO creator_youtube_oauth_states(user_id,state_hash,verifier,expires_at)
      VALUES($1,$2,$3,now()+interval '10 minutes') ON CONFLICT(user_id) DO UPDATE SET
      state_hash=excluded.state_hash, verifier=excluded.verifier, expires_at=excluded.expires_at, consumed=false`,
      [userId, hash(state), verifier],
    );
  });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: oauth.id,
    redirect_uri: oauth.callback.href,
    response_type: 'code',
    scope: scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
    code_challenge: hash(verifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}
async function tokenRequest(params: Record<string, string>) {
  const response = await googleFetch(tokenEndpoint, { method: 'POST', body: new URLSearchParams(params) });
  const body: {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    error?: string;
    token_type?: string;
  } = await response.json();
  return { ok: response.ok, body };
}
export async function finishYouTubeConnection(
  userId: string,
  state: string,
  code: string | null,
): Promise<'connected' | 'denied' | 'error' | 'conflict'> {
  const oauth = config();
  if (!oauth || !/^[\w-]{43}$/.test(state)) return 'error';
  const stateHash = hash(state);
  const [row] = await query<{ verifier: string }>(
    `UPDATE creator_youtube_oauth_states SET consumed=true
    WHERE user_id=$1 AND state_hash=$2 AND expires_at>now() AND NOT consumed RETURNING verifier`,
    [userId, stateHash],
  );
  if (!row) return 'error';
  if (!code) return 'denied';
  const { ok, body } = await tokenRequest({
    client_id: oauth.id,
    client_secret: oauth.secret,
    code,
    code_verifier: row.verifier,
    redirect_uri: oauth.callback.href,
    grant_type: 'authorization_code',
  });
  if (
    !ok ||
    body.token_type?.toLowerCase() !== 'bearer' ||
    !body.access_token ||
    !body.refresh_token ||
    !scopes.every((scope) => body.scope?.split(' ').includes(scope))
  )
    return 'error';
  const channel = await ownedChannel(body.access_token);
  if (!channel) return 'error';
  try {
    return await withDbTransaction(async (tx) => {
      const valid = await tx.query(
        'DELETE FROM creator_youtube_oauth_states WHERE user_id=$1 AND state_hash=$2 AND expires_at>now() AND consumed RETURNING user_id',
        [userId, stateHash],
      );
      if (!valid.length) return 'error';
      const stored = await tx.query(
        `INSERT INTO creator_youtube_connections(user_id,channel_id,connection_id,encrypted_token)
        VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET connection_id=excluded.connection_id,
        connected_at=now(), next_consent_check_at=excluded.next_consent_check_at, encrypted_token=excluded.encrypted_token
        WHERE creator_youtube_connections.channel_id=excluded.channel_id AND creator_youtube_connections.revoking_at IS NULL
        RETURNING connection_id`,
        [userId, channel.id, randomUUID(), seal(body.refresh_token!, userId, channel.id)],
      );
      return stored.length ? 'connected' : 'conflict';
    });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return 'conflict';
    throw error;
  }
}
async function lockMember(tx: TransactionQueryExecutor, userId: string) {
  // The verifier takes these locks in the same order before recording evidence or issuing credits.
  await tx.query('SELECT user_id FROM creator_reward_members WHERE user_id=$1 FOR UPDATE', [userId]);
}

async function access(row: Connection) {
  const oauth = config();
  if (!oauth || row.revoking_at) return null;
  const { ok, body } = await tokenRequest({
    client_id: oauth.id,
    client_secret: oauth.secret,
    grant_type: 'refresh_token',
    refresh_token: unseal(row),
  });
  if (!ok && body.error === 'invalid_grant') {
    await withDbTransaction(async (tx) => {
      await lockMember(tx, row.user_id);
      const deleted = await tx.query(
        'DELETE FROM creator_youtube_connections WHERE connection_id=$1 AND encrypted_token=$2 RETURNING user_id',
        [row.connection_id, row.encrypted_token],
      );
      if (deleted.length) await purgeCreatorYouTubeEvidence(tx, row.user_id);
    });
    return null;
  }
  if (!ok || !body.access_token || body.token_type?.toLowerCase() !== 'bearer') return null;
  const saved = await query(
    `UPDATE creator_youtube_connections SET encrypted_token=$3, next_consent_check_at=now()+interval '25 days'
     WHERE connection_id=$1 AND encrypted_token=$2 AND revoking_at IS NULL RETURNING user_id`,
    [
      row.connection_id,
      row.encrypted_token,
      body.refresh_token ? seal(body.refresh_token, row.user_id, row.channel_id) : row.encrypted_token,
    ],
  );
  return saved.length ? body.access_token : null;
}
export async function youtubeAccess(userId: string) {
  if (!config()) return null;
  const row = await connection(userId);
  if (!row) return null;
  const token = await access(row);
  // Public video metadata remains readable after a Brand Account transfer. Reconfirm current ownership.
  if (!token || (await ownedChannel(token))?.id !== row.channel_id) return null;
  return { token, channelId: row.channel_id, connectionId: row.connection_id };
}
export async function youtubeConnectionStatus(userId: string) {
  const available = youtubeOAuthAvailable();
  const row = await connection(userId);
  if (!row) return { available, channel: null };
  let title = row.channel_id;
  if (available && !row.revoking_at) {
    try {
      const token = await access(row);
      if (token) {
        const channel = await ownedChannel(token);
        if (channel?.id === row.channel_id) title = channel.title;
      } else if (!(await connection(userId))) return { available, channel: null };
    } catch {
      /* The immutable identifier still identifies the saved connection. */
    }
  }
  return { available, channel: { id: row.channel_id, title, disconnectPending: Boolean(row.revoking_at) } };
}
export async function disconnectYouTube(userId: string) {
  const row = await withDbTransaction(async (tx) => {
    await lockMember(tx, userId);
    await tx.query('DELETE FROM creator_youtube_oauth_states WHERE user_id=$1', [userId]);
    const [saved] = await tx.query<Connection>(
      `UPDATE creator_youtube_connections SET revoking_at=COALESCE(revoking_at,now()),
      next_consent_check_at=now()+interval '1 hour' WHERE user_id=$1 RETURNING *`,
      [userId],
    );
    if (saved) await purgeCreatorYouTubeEvidence(tx, userId);
    return saved;
  });
  return row ? revokeAtGoogle(row) : true;
}

async function revokeAtGoogle(row: Connection) {
  const response = await googleFetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    body: new URLSearchParams({ token: unseal(row) }),
  });
  if (!response.ok && !(response.status === 400 && (await response.json()).error === 'invalid_token'))
    return false;
  await query('DELETE FROM creator_youtube_connections WHERE connection_id=$1 AND revoking_at IS NOT NULL', [
    row.connection_id,
  ]);
  return true;
}

export async function maintainCreatorYouTubeConsents(limit = 2) {
  if (!config() || !Number.isInteger(limit) || limit < 1 || limit > 5) return 0;
  // Advance the deadline before contacting Google. Concurrent invocations claim different rows.
  const due = await query<Connection>(
    `WITH due AS (SELECT connection_id FROM creator_youtube_connections
    WHERE next_consent_check_at<=now() ORDER BY next_consent_check_at LIMIT $1 FOR UPDATE SKIP LOCKED)
    UPDATE creator_youtube_connections c SET next_consent_check_at=now()+interval '1 hour'
    FROM due WHERE c.connection_id=due.connection_id RETURNING c.*`,
    [limit],
  );
  await Promise.allSettled(due.map((row) => (row.revoking_at ? revokeAtGoogle(row) : access(row))));
  return due.length;
}
