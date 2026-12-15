import type { AdminJobAuditRecord } from './types';

/** The list and the operational drawer only need output presence.
 * The player requests authorised media separately, after an explicit click. */
export function jobAuditListRecord(job:AdminJobAuditRecord):AdminJobAuditRecord {
  return {...job,outputUrl:null,thumbUrl:null,videoUrl:null,heroRenderId:null};
}
