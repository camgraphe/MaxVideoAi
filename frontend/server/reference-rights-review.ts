import { z } from 'zod';
import { query, type QueryExecutor } from '@/lib/db';

export const reviewKinds = ['identity_requested', 'identity_verified', 'identity_rejected', 'rights_requested', 'rights_verified', 'rights_disputed'] as const;
const eventInput = z.object({
  eventId: z.string().uuid(), userId: z.string().uuid(), kind: z.enum(reviewKinds),
  caseRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/),
  assetId: z.string().regex(/^ma_[a-f0-9]{32}$/).nullable(),
  jobId: z.string().trim().min(1).max(200).nullable(),
}).refine(value => value.kind.startsWith('identity_') || value.assetId || value.jobId);

export async function recordReferenceReview(actorId: string, value: unknown, db: QueryExecutor = { query }) {
  const { eventId, userId, kind, caseRef, assetId, jobId } = eventInput.parse(value);
  // Ownership and insertion share a statement. A retry preserves the original review.
  const rows = await db.query<{ event_id: string }>(
    `insert into reference_rights_reviews (event_id,user_id,recorded_by,kind,case_ref,asset_id,job_id)
     select $1,$2,$3,$4,$5,$6,$7 where exists(select 1 from profiles where id=$2)
       and ($6::text is null or exists(select 1 from media_assets where public_id=$6 and user_id::text=$2::text))
       and ($7::text is null or exists(select 1 from app_jobs where job_id=$7 and user_id::text=$2::text))
     on conflict (event_id) do nothing returning event_id`, [eventId,userId,actorId,kind,caseRef,assetId,jobId]);
  if (rows.length) return true;
  const [existing] = await db.query(
    `select 1 from reference_rights_reviews where event_id=$1 and user_id=$2 and recorded_by=$3 and kind=$4 and case_ref=$5
       and asset_id is not distinct from $6 and job_id is not distinct from $7`, [eventId,userId,actorId,kind,caseRef,assetId,jobId]);
  return Boolean(existing);
}

export type ReviewRow = {
  event_id: string; user_id: string; kind: typeof reviewKinds[number]; case_ref: string;
  recorded_at: Date; job_id: string | null; asset_id: string | null;
};

const columns = 'event_id, user_id, case_ref, kind, recorded_at, job_id, asset_id';
const pending = `SELECT ${columns} FROM (
    SELECT DISTINCT ON (user_id, case_ref, split_part(kind,'_',1), coalesce(job_id,''), coalesce(asset_id,'')) ${columns}
    FROM reference_rights_reviews
    ORDER BY user_id, case_ref, split_part(kind,'_',1), coalesce(job_id,''), coalesce(asset_id,''), recorded_at DESC, event_id DESC
  ) latest WHERE kind IN ('identity_requested','rights_requested','rights_disputed')`;

export async function reviewPage(userId: string | null, search: string, page: number) {
  const values = [search];
  const base = userId
    ? `SELECT ${columns} FROM reference_rights_reviews WHERE user_id = $${values.push(userId)}::uuid`
    : pending;
  // Search after finding the latest event. A closed request must not reappear in a filtered queue.
  const scope = `FROM (${base}) events WHERE $1::text = '' OR
    strpos(lower(concat_ws(' ', case_ref, user_id::text, job_id, asset_id)), lower($1)) > 0`;
  const [total] = await query<{ count:number }>(`SELECT count(*)::int AS count ${scope}`,values);
  const pages = Math.ceil(total.count / 100);
  const current = Number.isSafeInteger(page) ? Math.max(1,Math.min(pages,page)) : 1;
  const start = (current-1)*100;
  const order = userId ? 'DESC' : 'ASC';
  const rows = await query<ReviewRow>(`SELECT ${columns} ${scope}
    ORDER BY recorded_at ${order}, event_id ${order} LIMIT 100 OFFSET $${values.push(String(start))}::int`,values);
  return { rows, count:total.count, page:current, pages, start };
}

export async function selectedReferenceReview(userId: string, eventId: string) {
  const [row] = await query<ReviewRow>(`SELECT ${columns} FROM reference_rights_reviews
    WHERE user_id = $1::uuid AND event_id = $2::uuid LIMIT 1`,[userId,eventId]);
  return row ?? null;
}

export async function referenceJobPreview(userId: string, jobId: string) {
  const [row] = await query<{surface:string|null}>(`SELECT surface FROM app_jobs
    WHERE user_id::text=$1 AND job_id=$2 AND lower(status) = 'completed' AND NOT COALESCE(hidden,false) LIMIT 1`, [userId,jobId]);
  return row ? { jobId, surface:row.surface, outcome:'completed' as const, hiddenByUser:false } : null;
}
