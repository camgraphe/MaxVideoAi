import { storyboardFilmSheets } from '@/lib/storyboard-film';
import { sampleFromHandoff } from '@/lib/storyboard-sample-sheet';
import type { StoryboardGeneratorHandoff } from '@/lib/storyboard-generator-handoff';
import type { EngineCaps } from '@/types/engines';
import { coerceFormState } from './workspace-engine-helpers';
import type { ReferenceAsset } from './workspace-assets';
import type { FormState } from './workspace-form-state';

export type WorkspaceStoryboardHandoffState = {
  form: FormState;
  prompt: string;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
};

function buildStoryboardReferenceAsset(handoff: StoryboardGeneratorHandoff): ReferenceAsset {
  if (!handoff.imageUrl || !handoff.referenceFieldId) {
    throw new Error('Storyboard reference image is unavailable.');
  }

  const sample = typeof window !== 'undefined' && sampleFromHandoff(handoff, window.location.origin);
  const sourceId = handoff.jobId ?? (handoff.imageRef?.type === 'asset' ? handoff.imageRef.assetId : undefined);
  return {
    id: sample ? sample.id : sourceId ?? `storyboard_${handoff.createdAt}`,
    fieldId: handoff.referenceFieldId,
    previewUrl: handoff.thumbUrl ?? handoff.imageUrl,
    kind: 'image',
    name: sample ? 'High Tide · Storyboard' : handoff.mode === 'i2v' ? 'Storyboard first frame' : 'Storyboard reference',
    size: 0,
    type: sample ? 'image/webp' : 'image/png',
    url: handoff.imageUrl,
    width: handoff.width ?? null,
    height: handoff.height ?? null,
    assetId: sourceId,
    storyboardJobId: handoff.jobId ?? undefined,
    ref: handoff.imageRef,
    status: 'ready',
  };
}

function buildStoryboardStartFrameAsset(handoff: StoryboardGeneratorHandoff): ReferenceAsset {
  if (!handoff.startFrameImageUrl || !handoff.startFrameFieldId) {
    throw new Error('Storyboard first frame is unavailable.');
  }

  return {
    id: handoff.startFrameJobId ?? `storyboard_start_${handoff.createdAt}`,
    fieldId: handoff.startFrameFieldId,
    previewUrl: handoff.startFrameThumbUrl ?? handoff.startFrameImageUrl,
    kind: 'image',
    name: 'Storyboard first frame',
    size: 0,
    type: 'image/png',
    url: handoff.startFrameImageUrl,
    width: handoff.startFrameWidth ?? null,
    height: handoff.startFrameHeight ?? null,
    assetId: handoff.startFrameJobId ?? undefined,
    storyboardJobId: handoff.startFrameJobId ?? undefined,
    ref: handoff.startFrameRef,
    status: 'ready',
  };
}

export function buildWorkspaceStoryboardHandoffState(
  handoff: StoryboardGeneratorHandoff,
  engines: EngineCaps[],
  currentForm: FormState | null
): WorkspaceStoryboardHandoffState {
  const engine = engines.find((entry) => entry.id === handoff.engineId);
  if (!engine) {
    throw new Error('Storyboard target model is unavailable.');
  }

  const mode = handoff.mode;
  const fields = [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])];
  if (!engine.modes.includes(mode) || (fields.length && !fields.some((field) =>
    field.type === 'image' && field.id === handoff.referenceFieldId && (!field.modes || field.modes.includes(mode))
  ))) {
    throw new Error('This video model cannot take a storyboard reference.');
  }
  const previousForm: FormState = {
    ...(currentForm ?? {
      engineId: engine.id,
      mode,
      durationSec: handoff.durationSec,
      durationOption: handoff.durationSec,
      resolution: engine.resolutions[0] ?? '720p',
      aspectRatio: handoff.aspectRatio,
      fps: engine.fps[0] ?? 24,
      iterations: 1,
      seedLocked: false,
      audio: true,
      seed: null,
      cameraFixed: false,
      safetyChecker: true,
      extraInputValues: {},
    }),
    engineId: engine.id,
    mode,
    durationSec: handoff.durationSec,
    durationOption: handoff.durationSec,
    numFrames: null,
    aspectRatio: handoff.aspectRatio,
    audio: handoff.audioEnabled,
    ...(handoff.resolution && { resolution: handoff.resolution }),
  };
  const form = coerceFormState(engine, mode, previousForm);
  if (form.durationSec !== handoff.durationSec) {
    throw new Error('This duration is unavailable. Reopen the storyboard and choose another preset.');
  }
  if (handoff.resolution && form.resolution !== handoff.resolution) {
    throw new Error('This video resolution is unavailable. Reopen the storyboard and choose another preset.');
  }

  const inputAssets: Record<string, (ReferenceAsset | null)[]> = {};
  if (handoff.film) {
    const sheets = storyboardFilmSheets(handoff);
    if (!sheets || (typeof window !== 'undefined' && !handoff.jobId && !sampleFromHandoff(handoff, window.location.origin))) {
      throw new Error('Reopen the storyboard and check each reference.');
    }
    const field = fields.find(entry => entry.id === handoff.referenceFieldId);
    if (!field || field.type !== 'image' || (field.maxCount != null && sheets.length > field.maxCount)) {
      throw new Error('This preset cannot accept all boards together.');
    }
    inputAssets[handoff.referenceFieldId] = sheets.map((sheet, i) => {
      const asset = buildStoryboardReferenceAsset({ ...handoff, ...sheet, film: undefined });
      return { ...asset, name: 'Image ' + (i + 1) + ' · ' + asset.name };
    });
  } else if (handoff.imageUrl && handoff.referenceFieldId) {
    inputAssets[handoff.referenceFieldId] = [buildStoryboardReferenceAsset(handoff)];
  }
  if (handoff.startFrameImageUrl && handoff.startFrameFieldId) {
    inputAssets[handoff.startFrameFieldId] = [buildStoryboardStartFrameAsset(handoff)];
  }

  return {
    form,
    prompt: handoff.prompt,
    inputAssets,
  };
}
