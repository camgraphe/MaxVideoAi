import { readStoryboardScript, scriptFields } from '@/lib/storyboard-script';
import { readStoryboardSequence } from '@/lib/storyboard-sequence';
import { imageDisplayFields } from '@/lib/image-display';
import { extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import type { JobOutputRecord } from '../media-library-records';
export function buildRecentOutputStoryboardHandoff(output: JobOutputRecord) {
    if (!output.jobPrompt)
        return null;
    const draft = extractStoryboardGeneratorDraftFromPrompt(output.jobPrompt, {
        durationSec: output.jobDurationSec ?? output.durationSec,
        aspectRatio: output.jobAspectRatio,
        width: output.width,
        height: output.height,
    });
    const sequence = readStoryboardSequence(output.storyboardSequence);
    const stored = output.storyboardScript as { script?: unknown; version?: number } | null;
    const script = readStoryboardScript(stored?.script, draft.frameCount, draft.durationSec);
    const scriptVersion = Number.isSafeInteger(stored?.version) ? stored?.version : 0;
    return { ...draft, ...(sequence && { sequence }), ...(script && { ...scriptFields(script), scriptVersion }) };
}
export function buildRecentOutputImage(output: JobOutputRecord | null | undefined) {
    if (!output?.url)
        return null;
    return {
        id: output.id,
        jobId: output.jobId,
        url: output.url,
        thumbUrl: output.thumbUrl,
        previewUrl: output.previewUrl,
      ...(output.kind === 'image' ? imageDisplayFields(output.metadata.imageDisplay, output.url, output.previewUrl) : {}),
        mime: output.mimeType,
        width: output.width,
        height: output.height,
        createdAt: output.createdAt,
    };
}
