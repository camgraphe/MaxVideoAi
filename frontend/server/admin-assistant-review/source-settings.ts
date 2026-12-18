import {z} from 'zod';
import {query, type QueryExecutor} from '@/lib/db';
import {sourceKinds} from '@/server/studio/public-sources/types';
import {sourcesEnabled} from '@/server/studio/public-sources/policy';
import type {SourceSetting} from './milo-sources';

export const settingSchema=z.object({
  kind:z.enum(sourceKinds),enabled:z.boolean(),revision:z.number().int().min(0).max(2147483646),
}).strict();

// Only the authenticated, same-origin admin action calls this mutation.
// Compare-and-set prevents a stale tab from re-enabling a costly source.
export async function saveSourceSetting(actor:string,input:SourceSetting,db:QueryExecutor={query}):Promise<SourceSetting|null> {
  const [saved]=await db.query<SourceSetting>(`UPDATE studio_source_settings SET enabled=$2, revision=revision+1,
    changed_by=$4, changed_at=clock_timestamp() WHERE kind=$1 AND revision=$3 AND enabled<>$2
    RETURNING kind,enabled,revision`,[input.kind,input.enabled,input.revision,actor]);
  return saved??null;
}
export async function changeSourceSetting(actor:string,input:SourceSetting) {
  if (!sourcesEnabled()) throw new Error('Public sources are not enabled in this deployment');
  return saveSourceSetting(actor,input);
}
