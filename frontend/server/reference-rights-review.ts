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

export async function listReferenceReviews(userId: string) {
  return query<{ event_id: string; kind: string; case_ref: string; recorded_at: Date; job_id: string | null; asset_id: string | null }>(
    'select event_id, kind, case_ref, recorded_at, job_id, asset_id from reference_rights_reviews where user_id=$1 order by recorded_at desc limit 100', [userId]);
}

export async function listOpenReferenceReviews() {
  return query<{ event_id: string; user_id: string; case_ref: string; kind: string; recorded_at: Date }>(
    `select event_id, user_id, case_ref, kind, recorded_at from (
       select distinct on (user_id, case_ref, split_part(kind,'_',1), coalesce(job_id,''), coalesce(asset_id,'')) *
       from reference_rights_reviews
       order by user_id, case_ref, split_part(kind,'_',1), coalesce(job_id,''), coalesce(asset_id,''), recorded_at desc, event_id desc
     ) latest where kind in ('identity_requested','rights_requested','rights_disputed')
     order by recorded_at limit 100`);
}
