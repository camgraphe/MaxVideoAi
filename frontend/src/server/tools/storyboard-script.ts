import { z } from 'zod';
import { query } from '@/lib/db';
import { storyboardScriptSchema } from '@/lib/storyboard-script';
import { validBoardJobId } from '@/lib/storyboard-sequence';
import { validStoryboardCuts } from '@/lib/storyboard-timing';
import { readStoryboardSource } from './storyboard-source';

const updateSchema = z.object({
  jobId: z.string().refine(validBoardJobId),
  version: z.number().int().min(0).max(2147483646),
  script: storyboardScriptSchema,
}).strict();

/** A private review is independent of the image, the original script and the receipt.
 * Compare versions so another tab can never overwrite a later save. */
export async function saveStoryboardScript(userId: string, value: unknown, execute = query) {
  const { jobId, version, script } = updateSchema.parse(value);
  const board = await readStoryboardSource(userId, jobId, execute);
  if (!board) return { status: 404 };
  const { durationSec, frameCount } = board.draft;
  if (!durationSec || !frameCount || !validStoryboardCuts(frameCount, durationSec, script.cuts)) return { status: 422 };
  const rows = await execute(
    `UPDATE app_jobs j
        SET settings_snapshot = jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{storyboardReview}', $4::jsonb)
      WHERE j.job_id = $1 AND j.user_id = $2 AND j.surface = 'storyboard' AND j.status = 'completed'
        AND j.hidden IS NOT TRUE AND j.prompt = $5
        AND COALESCE(j.settings_snapshot->'storyboardReview'->>'version', '0') = $3
        AND NOT EXISTS (SELECT 1 FROM job_outputs o WHERE o.job_id = j.job_id AND o.kind = 'image'
          AND o.position = 0 AND (o.status IS DISTINCT FROM 'ready' OR o.user_id IS DISTINCT FROM j.user_id))
      RETURNING j.job_id`, [jobId, userId, String(version), JSON.stringify({ script, version: version + 1 }), board.prompt]);
  return rows.length === 1 ? { status: 200, version: version + 1 } : { status: 409 };
}
