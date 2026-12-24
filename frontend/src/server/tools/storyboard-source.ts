import { query } from '@/lib/db';
import { extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import { findCommittedStoryboardOriginals } from '../images/openai-image-references';

/** Resolve a saved, visible board from its owner and job. The output table
 * (including tombstones) takes precedence over an old job's render list. */
export async function readStoryboardSource(userId: string, jobId: string, execute = query) {
  const originals = await findCommittedStoryboardOriginals(userId, null, execute, jobId);
  if (originals.length !== 1) return;
  const [board] = await execute<{ prompt: string }>(
    `SELECT prompt FROM app_jobs
      WHERE job_id = $1 AND user_id = $2 AND surface = 'storyboard' AND status = 'completed' AND hidden IS NOT TRUE
        AND settings_snapshot->'storyboard'->>'role' IS DISTINCT FROM 'kling_first_frame'`, [jobId, userId]);
  if (!board?.prompt) return;
  return { url: originals[0].url, prompt: board.prompt, draft: extractStoryboardGeneratorDraftFromPrompt(board.prompt) };
}
