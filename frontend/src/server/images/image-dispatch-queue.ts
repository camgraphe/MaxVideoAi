import { imageQueueCopy } from '@/lib/image-queue-messages';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { query, type TransactionQueryExecutor } from '@/lib/db';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';

const MAX_WAIT_MS = 90_000;
const MAX_TICKETS = 64;
const PRESSURE_MS = 120_000;

type Waiter = { id: string; owner: string; until: number };
type Grant = { owner: string; at: number };
type Window = { waiting?: Waiter[]; recent?: Grant[] };
export type ImageTicket = { id: string; deadline: number; signal?: AbortSignal; queuedEngine?: string };
export type ImageWait = { kind: 'image_wait'; delayMs: number };
export class ImageQueueFull extends Error {
  constructor() { super(imageQueueCopy().full); }
}

// FIFO within each account. A burst by one user cannot consume another user's
// normal allowance. A provider refusal temporarily slows the entire model.
export function planImageDispatch(input: {
  state: Window; now: number; limitedAt: number | null; nano3: boolean; ticket: Waiter;
}) {
  const { state, now, limitedAt, nano3, ticket } = input;
  const limited = limitedAt !== null && limitedAt + PRESSURE_MS > now;
  const recent = (state.recent ?? []).filter(grant => grant.at > now - 31_000);
  const waiting = (state.waiting ?? []).filter(other => other.until > now);
  const mine = recent.filter(grant => grant.owner === ticket.owner);
  const spacing = nano3 ? (limited ? 31_000 : 21_000) : 5_000;
  const allowance = nano3 ? 1 : 4;
  const last = recent.at(-1);
  const next = Math.max(
    now,
    (mine.at(-allowance)?.at ?? -Infinity) + spacing,
    limited ? Math.max(limitedAt, last?.at ?? -Infinity) + (nano3 ? 31_000 : 10_000) : -Infinity,
  );
  const index = waiting.findIndex(other => other.id === ticket.id);
  const ahead = waiting.slice(0, index === -1 ? waiting.length : index)
    .filter(other => limited || other.owner === ticket.owner);
  if (ticket.until <= now) throw new ImageQueueFull();
  if (next === now && !ahead.length) {
    return {
      state: { recent: [...recent, { owner: ticket.owner, at: now }], waiting: waiting.filter(other => other.id !== ticket.id) },
      delayMs: 0,
    };
  }
  // Reject excess work early. No stored ticket can submit a generation by itself.
  const earliest = next + (limited ? ahead.length * (nano3 ? 31_000 : 10_000)
    : Math.floor(ahead.length / allowance) * spacing);
  if (earliest >= ticket.until || (index === -1 && waiting.length >= MAX_TICKETS)) throw new ImageQueueFull();
  if (index === -1) waiting.push(ticket);
  return { state: { recent, waiting }, delayMs: Math.max(500, earliest - now) };
}

function checkDeadline(ticket: ImageTicket) {
  const remaining = ticket.deadline - Date.now();
  if (remaining <= 0 || ticket.signal?.aborted) throw new ImageQueueFull();
  return remaining;
}

// Called inside the same short transaction as the initial debit. A wait result
// commits only the ticket. Always release the transaction before sleeping.
export async function requestImageSlot(
  tx: TransactionQueryExecutor, engineId: string, userId: string, ticket: ImageTicket,
): Promise<ImageWait | null> {
  checkDeadline(ticket);
  const [row] = await tx.query<{ state: Window; now_ms: string; limited_ms: string | null }>(
    `INSERT INTO image_dispatch_windows (engine_id) VALUES ($1)
     ON CONFLICT (engine_id) DO UPDATE SET engine_id = excluded.engine_id
     RETURNING state, floor(extract(epoch from clock_timestamp()) * 1000) AS now_ms,
       floor(extract(epoch from limited_at) * 1000) AS limited_ms`, [engineId],
  );
  const now = Number(row.now_ms);
  const owner = createHash('sha256').update(engineId).update('\0').update(userId).digest('hex').slice(0, 32);
  const result = planImageDispatch({
    state: row.state, now, limitedAt: row.limited_ms === null ? null : Number(row.limited_ms),
    nano3: engineId === NANO_BANANA_3_ENGINE_ID,
    ticket: { id: ticket.id, owner, until: now + checkDeadline(ticket) },
  });
  await tx.query('UPDATE image_dispatch_windows SET state = $2::jsonb WHERE engine_id = $1',
    [engineId, JSON.stringify(result.state)]);
  if (result.delayMs) ticket.queuedEngine = engineId;
  checkDeadline(ticket);
  return result.delayMs ? { kind: 'image_wait', delayMs: result.delayMs } : null;
}

export async function runWithImageQueue<T extends { kind: string }>(
  attempt: (ticket: ImageTicket) => Promise<T | ImageWait>, signal?: AbortSignal,
): Promise<T> {
  const ticket: ImageTicket = { id: randomUUID(), deadline: Date.now() + MAX_WAIT_MS, signal };
  try {
    for (;;) {
      const result = await attempt(ticket);
      if (result.kind !== 'image_wait') return result as T;
      const wait = result as ImageWait;
      if (wait.delayMs >= checkDeadline(ticket)) throw new ImageQueueFull();
      try { await sleep(wait.delayMs, undefined, { signal }); }
      catch (error) {
        if (signal?.aborted) throw new ImageQueueFull();
        throw error;
      }
      checkDeadline(ticket);
    }
  } finally {
    // Drop a ticket on disconnect, quote expiry, replay or reservation failure.
    // A worker killed before this point leaves only a self-expiring ticket.
    if (ticket.queuedEngine) {
      await query(
        `UPDATE image_dispatch_windows SET state = jsonb_set(state, '{waiting}',
           COALESCE((SELECT jsonb_agg(item ORDER BY ord) FROM jsonb_array_elements(state->'waiting')
             WITH ORDINALITY AS rows(item, ord) WHERE item->>'id' <> $2), '[]'::jsonb))
         WHERE engine_id = $1 AND state->'waiting' @> jsonb_build_array(jsonb_build_object('id', $2::text))`,
        [ticket.queuedEngine, ticket.id],
      ).catch(() => console.warn('[images] queue cleanup deferred'));
    }
  }
}
