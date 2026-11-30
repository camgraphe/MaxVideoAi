import { NextResponse } from 'next/server';
import { query, type QueryExecutor } from '@/lib/db';
import { REFERENCE_RIGHTS_PATH, REFERENCE_RIGHTS_REQUIRED, REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';

// Only include published Terms revisions containing this exact commitment.
const equivalentTerms = ['2026-11-30'];

export async function hasReferenceRights(userId: string, executor: QueryExecutor = { query }) {
  const [row] = await executor.query<{ accepted: boolean }>(
    `select exists (select 1 from user_consents where user_id = $1 and accepted and
       ((doc_key = 'reference_rights' and doc_version = $2) or (doc_key = 'terms' and doc_version = any($3::text[])))
     ) as accepted`, [userId, REFERENCE_RIGHTS_VERSION, equivalentTerms]);
  return row?.accepted === true;
}

export async function acceptReferenceRights(userId: string, locale: string, executor: QueryExecutor = { query },
  source: 'reference_confirmation' | 'chatgpt_reference_confirmation' = 'reference_confirmation') {
  await executor.query(
    `insert into user_consents (user_id, doc_key, doc_version, accepted, accepted_at, locale, source)
     values ($1, 'reference_rights', $2, true, now(), $3, $4)
     on conflict (user_id, doc_key, doc_version) do update set accepted = true, accepted_at = now(),
       locale = excluded.locale, source = excluded.source where not user_consents.accepted`,
    [userId, REFERENCE_RIGHTS_VERSION, locale, source]);
}

export async function referenceRightsResponse(request: Request, userId: string) {
  const owner = request.headers.get('x-reference-rights-owner');
  if (owner && owner !== userId) return NextResponse.json({ ok: false, error: 'ACCOUNT_CHANGED' }, { status: 409 });
  if (await hasReferenceRights(userId)) return null;
  return NextResponse.json({ ok: false, error: REFERENCE_RIGHTS_REQUIRED, message: 'Accept the reference rules before using media.', url: REFERENCE_RIGHTS_PATH }, { status: 428 });
}
