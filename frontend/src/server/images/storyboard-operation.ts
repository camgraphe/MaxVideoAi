import { z } from 'zod';
import { query } from '@/lib/db';
import type { ImageGenerationRequest } from '@/types/image-generation';
import { isStoryboardDuration } from '@/lib/storyboard-timing';
import { readStoryboardScript, type StoryboardScript } from '@/lib/storyboard-script';
import { extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import { storyboardRetouchLayout, type StoryboardRetouchLayout } from '@/lib/storyboard-retouch';
import { isGridCount, isPortraitStoryboardSize, type GridCount } from '@/lib/storyboard-grid';
import { STORYBOARD_SOURCE, STORYBOARD_EDIT_SOURCE, STORYBOARD_IMAGE_ENGINE_ID } from '@/lib/storyboard-pricing';
import { linkedStoryboardSequence, readStoryboardSequence, validBoardJobId, validStoryboardPanels, type StoryboardSequence } from '@/lib/storyboard-sequence';
import type { StoredAssetInfo } from './image-reference-normalization';
import { ImageGenerationExecutionError } from './image-generation-error';
import { findCommittedStoryboardOriginals } from './openai-image-references';

const parentJobId = z.string().refine(validBoardJobId);
const operationSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('continue'), parentJobId }).strict(),
  z.object({ kind: z.literal('edit'), parentJobId, panels: z.array(z.number().int()).min(1).max(8).optional(),
    render: z.literal('selection').optional() }).strict(),
]);

/** This is the entire recovery instruction. No client URLs, keys, masks, prompts or original bytes. */
export type StoryboardPanelPatch = {
  parentJobId: string;
  digest: string;
  count: GridCount;
  panels: number[];
  width: number;
  height: number;
  render?: StoryboardRetouchLayout;
};

function reject(): never {
  throw new ImageGenerationExecutionError('Select a complete storyboard from this account and review the chosen shots.', {
    mode: 'i2i', status: 400, code: 'storyboard_operation_invalid',
  });
}

/** Resolve the parent from committed jobs only. Runs before pricing, reservation and provider dispatch. */
export async function prepareStoryboardOperation({
  userId, body, urls, facts, jobSurface, outputSize, outputFormat, prompt, engineId,
}: {
  userId: string;
  body: Partial<ImageGenerationRequest>;
  urls: string[];
  facts: Map<string, StoredAssetInfo>;
  jobSurface: string;
  outputSize: { width: number; height: number } | null;
  outputFormat: string | null;
  prompt: string;
  engineId: string;
}, execute: typeof query = query): Promise<{ sequence?: StoryboardSequence; patch?: StoryboardPanelPatch; script?: StoryboardScript }> {
  let script: StoryboardScript | undefined;
  if (body.storyboardScript !== undefined) {
    const draft = extractStoryboardGeneratorDraftFromPrompt(prompt);
    script = readStoryboardScript(body.storyboardScript, draft.frameCount);
    if (!script || jobSurface !== 'storyboard' || engineId !== STORYBOARD_IMAGE_ENGINE_ID ||
      !(body.source === STORYBOARD_EDIT_SOURCE || (body.source === STORYBOARD_SOURCE && body.metadata?.storyboard?.role === 'board'))) reject();
  }
  if (body.storyboardOperation === undefined) return script ? { script } : {};
  const request = operationSchema.safeParse(body.storyboardOperation);
  if (!request.success || jobSurface !== 'storyboard' || engineId !== STORYBOARD_IMAGE_ENGINE_ID || body.maskUrl) reject();
  const operation = request.data;
  const edit = operation.kind === 'edit';
  if (edit ? body.source !== STORYBOARD_EDIT_SOURCE || urls.length !== 1
    : body.source !== STORYBOARD_SOURCE || body.metadata?.storyboard?.role !== 'board' || urls.length < 2) reject();
  const url = urls[edit ? 0 : 1];
  const info = facts.get(url);
  if (!info?.width || !info.height || body.jobId === operation.parentJobId) reject();
  const matches = await findCommittedStoryboardOriginals(userId, [url], execute, operation.parentJobId);
  if (matches.length !== 1 || matches[0].url !== url) reject();
  const [parent] = await execute<{ prompt: string; sequence: unknown; script?: unknown }>(
    `SELECT prompt, settings_snapshot->'storyboardSequence' AS sequence,
            COALESCE(settings_snapshot->'storyboardReview'->'script', settings_snapshot->'storyboardScript') AS script
       FROM app_jobs
      WHERE job_id = $1 AND user_id = $2 AND surface = 'storyboard'
        AND status = 'completed' AND hidden IS NOT TRUE
        AND settings_snapshot->'storyboard'->>'role' IS DISTINCT FROM 'kling_first_frame'
      LIMIT 1`, [operation.parentJobId, userId]);
  if (!parent?.prompt) reject();
  const prior = extractStoryboardGeneratorDraftFromPrompt(parent.prompt);
  const next = extractStoryboardGeneratorDraftFromPrompt(prompt);
  const count = prior.frameCount;
  if (!count || !isGridCount(count) || !isStoryboardDuration(prior.durationSec)) reject();
  if (edit && (next.frameCount !== count || (!script && next.durationSec !== prior.durationSec) || next.layout !== prior.layout ||
    (prior.orientation && next.orientation !== prior.orientation))) reject();
  const reviewedDuration = readStoryboardScript(parent.script, count)?.cuts[count];
  const sequence = linkedStoryboardSequence(operation, reviewedDuration ?? prior.durationSec, readStoryboardSequence(parent.sequence));
  if (edit && operation.render && !operation.panels) reject();
  if (!edit || !operation.panels) return { sequence, script };
  if (!validStoryboardPanels(operation.panels, count) || outputFormat !== 'png' || !info.storyboardDigest ||
    !outputSize || outputSize.width < info.width || outputSize.height < info.height ||
    outputSize.width * info.height !== outputSize.height * info.width ||
    (prior.orientation && (prior.orientation === 'portrait') !== isPortraitStoryboardSize(info.width, info.height)) ||
    info.width * info.height > 8_294_400) reject();
  const render = operation.render && prior.layout === 'visual'
    ? storyboardRetouchLayout(info, { frameCount: count, quantity: operation.panels.length }) : undefined;
  if (operation.render && (!render || outputSize.width !== info.width || outputSize.height !== info.height)) reject();
  return {
    sequence, script, patch: { parentJobId: operation.parentJobId, count, panels: operation.panels, digest: info.storyboardDigest,
      width: info.width, height: info.height, ...(render ? { render } : {}) },
  };
}
