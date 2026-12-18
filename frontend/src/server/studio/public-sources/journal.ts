import {createHash} from 'node:crypto';
import {query, type QueryExecutor} from '@/lib/db';
import type {StudioGenerationActor} from '@/server/agent-api/generation-actor';
import type {StoredImageTurn} from '../image-conversation-repository';
import type {StudioTaskExecution} from '../tasks/execution';
import {notesSchema, providers, type PublicSource, type Reading, type SourceResult} from './types';
import {safePublicURL} from './intent';

export type SourceScope = {
  actor: Pick<StudioGenerationActor,'userId'|'projectId'>;
  turn: Pick<StoredImageTurn,'request_id'|'lease_id'>;
  execution?: Pick<StudioTaskExecution,'taskRequestId'|'workerId'>;
};
const unavailable = {issue:'unavailable'} as const;

// Work is scoped to the original customer message across retries, continuation
// segments and worker takeovers. The lease controls dispatch only. A late
// receipt must still be recorded even if its worker has been superseded.
export function sourceJournal(scope: SourceScope, source: PublicSource, db: QueryExecutor = {query}) {
  const {actor, turn, execution} = scope;
  const fingerprint = createHash('sha256').update(JSON.stringify(source)).digest('hex');
  const key = [actor.userId, actor.projectId, execution?.taskRequestId ?? turn.request_id];
  const provider = providers[source.kind];
  return {
    async claim() {
      const row = await db.query(`INSERT INTO studio_source_reads
        (user_id,project_id,request_id,kind,fingerprint,segment_id,provider,requested_model)
        SELECT t.user_id,t.project_id,$3,s.kind,$5,t.request_id,$6,$7
        FROM studio_image_turns t
        JOIN studio_projects p ON p.user_id=t.user_id AND p.id=t.project_id
        JOIN studio_source_settings s ON s.kind=$4 AND s.enabled
        JOIN studio_assistance_turns a ON a.user_id=t.user_id AND a.project_id=t.project_id AND a.request_id=t.request_id
        WHERE t.user_id=$1 AND t.project_id=$2 AND t.request_id=$8 AND t.lease_id=$9
          AND t.state='thinking' AND t.lease_expires_at>clock_timestamp() AND p.deleted_at IS NULL
          AND (s.kind='page' OR a.model IN ('gpt-6.1-terra','gpt-6.1-sol'))
          AND NOT EXISTS (SELECT 1 FROM studio_conversation_responses r WHERE r.user_id=t.user_id
            AND r.project_id=t.project_id AND r.request_id=t.request_id)
          AND ($10::uuid IS NULL OR EXISTS (SELECT 1 FROM studio_tasks w WHERE w.user_id=t.user_id
            AND w.project_id=t.project_id AND w.request_id=$3 AND w.segment_request_id=t.request_id
            AND w.worker_id=$10 AND w.state='running' AND w.lease_expires_at>clock_timestamp()
            AND w.deadline_at>clock_timestamp() AND NOT w.replay_only))
        FOR SHARE OF s ON CONFLICT DO NOTHING RETURNING request_id`,
      [...key,source.kind,fingerprint,provider.name,provider.model,turn.request_id,turn.lease_id,execution?.workerId ?? null]);
      return row.length===1;
    },
    async replay(): Promise<SourceResult> {
      const [row] = await db.query<{notes:unknown}>(`SELECT r.notes FROM studio_source_reads r
        JOIN studio_projects p ON p.id=r.project_id AND p.user_id=r.user_id AND p.deleted_at IS NULL
        WHERE r.user_id=$1 AND r.project_id=$2 AND r.request_id=$3 AND r.kind=$4
          AND r.fingerprint=$5 AND r.state='ok' AND r.created_at>clock_timestamp()-interval '2160 hours'`,[...key,source.kind,fingerprint]);
      const notes = notesSchema.safeParse(row?.notes);
      return notes.success && notes.data.links.every(link => safePublicURL(link.url))
        ? {kind:source.kind,notes:notes.data} : unavailable;
    },
    async finish(result: Reading): Promise<SourceResult> {
      const r = result.receipt;
      const parsed = 'notes' in result ? notesSchema.safeParse(result.notes) : null;
      const notes = parsed?.success && parsed.data.links.every(link => safePublicURL(link.url)) ? parsed.data : null;
      const state = notes ? 'ok' : ('unknown' in result && result.unknown ? 'unknown' : 'failed');
      const issue = 'issue' in result ? result.issue : 'no_evidence';
      const row = await db.query(`UPDATE studio_source_reads SET
        state=$6,finished_at=clock_timestamp(),outcome_code=$7,provider_request_id=$8,
        returned_model=$9,tariff=$10,input_tokens=$11,output_tokens=$12,video_tokens=$13,
        audio_tokens=$14,search_calls=$15,min_nano_usd=$16,max_nano_usd=$17,notes=$18::jsonb,
        cached_tokens=$19,cache_write_tokens=$20,cached_audio_tokens=$21
        WHERE user_id=$1 AND project_id=$2 AND request_id=$3 AND kind=$4 AND fingerprint=$5 AND state='reading'
        RETURNING request_id`,[...key,source.kind,fingerprint,state,notes?null:issue,r.requestId ?? null,
        r.model ?? null,r.tariff ?? null,r.input ?? null,r.output ?? null,r.video ?? null,r.audio ?? null,
        r.searches ?? null,r.min ?? null,r.max ?? null,notes?JSON.stringify(notes):null,
        r.cached ?? null,r.cacheWrites ?? null,r.cachedAudio ?? null]);
      if (row.length!==1) return unavailable;
      return notes ? {kind:source.kind,notes} : {issue};
    },
  };
}
