import { HAPPYWAN_PROMPT_MAX_CHARS } from './happywan';
import { storyboardFilmSheets, type StoryboardFilm } from './storyboard-film';
import { consistentStoryboardClock, readStoryboardCuts, SHOT_TIMING_KEY, shotTime, storyboardCuts } from './storyboard-timing';
import { isGridCount, isPortraitStoryboardSize, storyboardGrid, VISUAL_BOARD_MARKER, visualBoardOrder, type StoryboardLayout } from './storyboard-grid';
import { getStoryboardVideoTarget, supportsStoryboardDuration, supportsStoryboardResolution, type StoryboardVideoResolution, type StoryboardVideoTarget } from './storyboard-destinations';
import type { ToolAssetRef } from '@/lib/toolbox/contract';
import { storyboardImageRef } from '@/lib/storyboard-reference-identity';

export const STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY = 'maxvideoai.storyboard.generatorHandoff.v1';

export type StoryboardGeneratorTargetModel = StoryboardVideoTarget['id'] | 'seedance' | 'kling';
export type StoryboardGeneratorOrientation = 'landscape' | 'portrait';

export type StoryboardGeneratorHandoff = {
  version: 1 | 2;
  film?: StoryboardFilm;
  engineId: StoryboardVideoTarget['id'];
  mode: StoryboardVideoTarget['mode'];
  referenceFieldId: StoryboardVideoTarget['field'];
  imageUrl: string;
  thumbUrl?: string | null;
  jobId?: string | null;
  imageRef?: ToolAssetRef;
  startFrameFieldId?: 'image_url' | 'start_image_url' | null;
  startFrameImageUrl?: string | null;
  startFrameThumbUrl?: string | null;
  startFrameJobId?: string | null;
  startFrameRef?: ToolAssetRef;
  startFrameWidth?: number | null;
  startFrameHeight?: number | null;
  targetModel: StoryboardGeneratorTargetModel;
  prompt: string;
  audioEnabled: boolean;
  resolution?: StoryboardVideoResolution;
  durationSec: number;
  frameCount: number;
  aspectRatio: '16:9' | '9:16';
  width?: number | null;
  height?: number | null;
  createdAt: number;
};

export type BuildStoryboardGeneratorHandoffOptions = {
  film?: StoryboardFilm;
  targetModel: StoryboardGeneratorTargetModel;
  resolution?: StoryboardVideoResolution;
  videoPrompt?: string;
  exactAudio?: boolean;
  generateAudio?: boolean;
  imageUrl?: string | null;
  thumbUrl?: string | null;
  jobId?: string | null;
  imageRef?: ToolAssetRef;
  startFrameImageUrl?: string | null;
  startFrameThumbUrl?: string | null;
  startFrameJobId?: string | null;
  startFrameRef?: ToolAssetRef;
  startFrameWidth?: number | null;
  startFrameHeight?: number | null;
  subject?: string | null;
  action?: string | null;
  dialogue?: string | null;
  directions?: string[];
  cuts?: number[];
  layout?: StoryboardLayout;
  sheetAspect?: number;
  plannedFraming?: string[];
  soundByShot?: string[];
  revision?: string;
  durationSec: number;
  frameCount: number;
  orientation: StoryboardGeneratorOrientation;
  width?: number | null;
  height?: number | null;
};

export type StoryboardGeneratorHandoffDraft = {
  sequence?: import('./storyboard-sequence').StoryboardSequence;
  script?: import('./storyboard-script').StoryboardScript;
  scriptVersion?: number;
  targetModel?: 'seedance' | 'kling' | null;
  subject?: string | null;
  action?: string | null;
  dialogue?: string | null;
  directions?: string[];
  cuts?: number[];
  layout?: StoryboardLayout;
  sheetAspect?: number;
  plannedFraming?: string[];
  soundByShot?: string[];
  revision?: string;
  durationSec?: number | null;
  frameCount?: number | null;
  orientation?: StoryboardGeneratorOrientation | null;
  audioEnabled?: boolean;
};

export type StoryboardGeneratorDraftContext = {
  durationSec?: number | null;
  aspectRatio?: string | null;
  width?: number | null;
  height?: number | null;
};

export const STORYBOARD_GENERATOR_PROMPT_MAX_CHARS = 2400;
const STORYBOARD_GENERATOR_SUBJECT_MAX_CHARS = 420;
const STORYBOARD_GENERATOR_ACTION_MAX_CHARS = 720;
const STORYBOARD_GENERATOR_DIALOGUE_MAX_CHARS = 520;

function normalizeOptionalText(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePromptLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function stripFinalSentencePunctuation(value: string): string {
  return value.trim().replace(/[.。]+$/u, '').trim();
}

function extractPromptLine(prompt: string, label: string): string | null {
  const prefix = `${label}:`.toLowerCase();
  const line = prompt
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.toLowerCase().startsWith(prefix));
  if (!line) return null;
  return line.slice(label.length + 1).trim() || null;
}

function normalizeDraftField(value: string | null): string | null {
  if (!value) return null;
  const normalized = stripFinalSentencePunctuation(normalizePromptLine(value));
  return normalized || null;
}

function normalizeDraftDialogue(value: string | null): string | null {
  if (!value) return null;
  const withoutPlanningSuffix = value
    .replace(/\.\s+Use this to plan dialogue timing[\s\S]*$/i, '')
    .replace(/\s+Use this to plan dialogue timing[\s\S]*$/i, '');
  return normalizeDraftField(withoutPlanningSuffix);
}

function truncatePromptPart(value: string, maxChars: number): string {
  const normalized = normalizePromptLine(value);
  if (normalized.length <= maxChars) return normalized;
  const slice = normalized.slice(0, Math.max(0, maxChars - 1)).replace(/[\uD800-\uDBFF]$/, '');
  const boundary = slice.lastIndexOf(' ');
  return `${boundary > slice.length / 2 ? slice.slice(0, boundary) : slice.trimEnd()}…`;
}

function resolveStoryboardAspectRatio(orientation: StoryboardGeneratorOrientation): StoryboardGeneratorHandoff['aspectRatio'] {
  return orientation === 'portrait' ? '9:16' : '16:9';
}

function resolveStoryboardOrientationFromContext(
  context: StoryboardGeneratorDraftContext
): StoryboardGeneratorOrientation | null {
  if (context.aspectRatio === '9:16') return 'portrait';
  if (context.aspectRatio === '16:9') return 'landscape';
  if (typeof context.width === 'number' && typeof context.height === 'number' && context.width > 0 && context.height > 0) {
    return isPortraitStoryboardSize(context.width, context.height) ? 'portrait' : 'landscape';
  }
  return null;
}

export function hasExplicitStoryboardDialogue(value: string | null | undefined): boolean {
  return Boolean(normalizeOptionalText(value)) && !hasExplicitStoryboardSilence(value);
}

function hasExplicitStoryboardSilence(value: string | null | undefined): boolean {
  const text = normalizePromptLine(normalizeOptionalText(value)).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (!text) return false;
  if (/\b(silent|silencieux|silencieuse|silencioso|silenciosa|muet|muette|mudo|muda)\b/.test(text)) return true;
  if (/\b(?:no|without|sans|pas de|aucun|sin)\s+(?:son|audio|sonido)\b/.test(text)) return true;
  // Ambience and music can still be requested for a scene with no speech.
  if (/\b(?:ambient|ambience|ambiance|ambiente|bruits?|musique|music|musica|sound effects|sfx|ruidos?)\b/.test(text)) return false;
  if (/\b(?:no|without|sans|pas de|aucun|sin)\s+(?:dialogues?|spoken|speech|paroles?|dialogos?)\b/.test(text)) return true;
  const voiceOverOff = /\b(?:no|without|sans|pas de|sin)\s+(?:voice-?over|voix[ -]off|voz en off)\b/.test(text);
  return voiceOverOff && !/\b(spoken|speaks?|talks?|dialogue|direct-to-camera|line|lines|conversation|parle|dit|replique|habla|dice|dialogo)\b/.test(text);
}

export function resolveStoryboardGeneratorAudioEnabled(
  targetModel: StoryboardGeneratorTargetModel | 'universal',
  dialogueOrPrompt: string | null | undefined
): boolean {
  if (hasExplicitStoryboardSilence(dialogueOrPrompt)) return false;
  if (getStoryboardVideoTarget(targetModel)?.family === 'Kling') return true;
  return hasExplicitStoryboardDialogue(dialogueOrPrompt);
}

export function extractStoryboardGeneratorDraftFromPrompt(
  prompt: string | null | undefined,
  context: StoryboardGeneratorDraftContext = {}
): StoryboardGeneratorHandoffDraft {
  const source = normalizeOptionalText(prompt);
  const targetLine = extractPromptLine(source, 'Target');
  const targetModel = /^kling\b/i.test(targetLine ?? '')
    ? 'kling'
    : /^seedance\b/i.test(targetLine ?? '')
      ? 'seedance'
      : null;
  const promptOrientation =
    /Format:\s*Portrait\s+9:16/i.test(source)
      ? 'portrait'
      : /Format:\s*Landscape\s+16:9/i.test(source)
        ? 'landscape'
        : null;
  const orientation = promptOrientation ?? resolveStoryboardOrientationFromContext(context);
  const durationMatch = source.match(/reference image for a\s+(\d+)s\s+AI video/i);
  const frameCountMatch = source.match(/Use\s+(\d+)\s+clearly separated panels/i);
  const panels = Number(frameCountMatch?.[1]);
  // New image prompts intentionally have no timestamps. Timings are kept in the job's storyboardScript.
  const preset = /^(?:Create one|Edit the attached) storyboard reference image for an AI video\./.test(source)
    && isGridCount(panels) ? { 4: 6, 6: 10, 8: 15 }[panels] : null;
  const directions = Array.from({ length: 8 }, (_, index) =>
    extractPromptLine(source, `Shot ${index + 1} direction`) ?? ''
  );
  const plannedFraming = Array.from({ length: 8 }, (_, index) => {
    const row = extractPromptLine(source, `Panel ${index + 1}`);
    return extractPromptLine(source, `Shot ${index + 1} framing`) ?? row?.match(/Framing: (.+?)\.+ Beat: (.+?)\.+ Visual priority:/i)?.slice(1).join('. ') ?? '';
  });
  const dialogue = normalizeDraftDialogue(extractPromptLine(source, 'Dialogue/audio direction'));
  const soundByShot = Array.from({ length: Math.min(8, Number(frameCountMatch?.[1] ?? 8)) }, (_, index) =>
    extractPromptLine(source, `Shot ${index + 1} sound`) ?? ''
  );
  const latest = normalizeDraftField(extractPromptLine(source, 'Edit request'));
  const earlier = normalizeDraftField(extractPromptLine(source, 'Earlier changes already present'));
  const revision = latest && earlier ? `${latest}. Prior change: ${earlier}` : latest;
  const cuts = readStoryboardCuts(extractPromptLine(source, SHOT_TIMING_KEY),
    Number(frameCountMatch?.[1]), Number(durationMatch?.[1] ?? context.durationSec));

  return {
    targetModel,
    subject: normalizeDraftField(extractPromptLine(source, 'Subject')),
    action: normalizeDraftField(extractPromptLine(source, 'Action')),
    dialogue,
    ...(source.split('\n').includes(VISUAL_BOARD_MARKER) ? { layout: 'visual' as const } : {}),
    ...(orientation === 'portrait' && /^(?:Exactly 6 equal frames in 3|Exactly 8 equal frames in 4) rows of 2\./m.test(source) &&
      { sheetAspect: 5 / 12 }),
    ...(orientation === 'landscape' && /^Exactly (?:6 equal frames in 2 rows of 3|8 equal frames in 2 rows of 4)\./m.test(source) &&
      { sheetAspect: 12 / 5 }),
    ...(revision ? { revision } : {}),
    ...(cuts ? { cuts } : {}),
    ...(plannedFraming.some(Boolean) ? { plannedFraming } : {}),
    ...(soundByShot.some(Boolean) ? { soundByShot } : {}),
    ...(directions.some(Boolean) ? { directions: directions.slice(0, Number(frameCountMatch?.[1] ?? 8)) } : {}),
    durationSec: durationMatch ? Math.max(1, Number(durationMatch[1])) : preset ?? context.durationSec ?? null,
    frameCount: frameCountMatch ? Math.max(1, Number(frameCountMatch[1])) : null,
    orientation,
    audioEnabled: targetModel ? resolveStoryboardGeneratorAudioEnabled(targetModel, dialogue) : hasExplicitStoryboardDialogue(dialogue),
  };
}

export function buildStoryboardGeneratorPrompt(options: Omit<BuildStoryboardGeneratorHandoffOptions, 'targetModel'> & {
  targetModel: StoryboardGeneratorTargetModel | 'universal';
}): string {
  const destination = getStoryboardVideoTarget(options.targetModel);
  const sheetAspect = options.width && options.height ? options.width / options.height : options.sheetAspect;
  const general = options.targetModel === 'universal';
  if (!destination && !general) throw new Error('Unsupported storyboard destination.');
  const subject = truncatePromptPart(stripFinalSentencePunctuation(normalizeOptionalText(options.subject)), STORYBOARD_GENERATOR_SUBJECT_MAX_CHARS);
  const action = truncatePromptPart(stripFinalSentencePunctuation(normalizeOptionalText(options.action)), STORYBOARD_GENERATOR_ACTION_MAX_CHARS);
  const dialogue = truncatePromptPart(normalizeOptionalText(options.dialogue), STORYBOARD_GENERATOR_DIALOGUE_MAX_CHARS);
  const isKling = destination?.family === 'Kling';
  const hasStartFrame = Boolean(normalizeOptionalText(options.startFrameImageUrl));
  const firstOnly = destination?.mode === 'i2v';
  const lines = firstOnly ? [
    `Start from the attached first frame, full screen. Make a ${options.durationSec}s sequence of ${options.frameCount} shots.`,
    'Follow the written cuts in order. Keep the same characters, clothing and setting. Only show one scene at a time.',
  ] : [
    general ? 'Use the attached storyboard as a shot-by-shot visual reference for the video.' : isKling
      ? 'Use @Image1 as the storyboard reference and shot plan only.'
      : `Follow the uploaded storyboard reference image (${destination?.cue}) as the structural guide for the video.`,
    ...(isKling ? ['Use the storyboard shot plan as text direction.'] : []),
    ...(options.layout === 'visual' && isGridCount(options.frameCount) ? [visualBoardOrder(options.frameCount, options.orientation === 'portrait', sheetAspect)] : []),
    `Follow the ${options.frameCount} panels in shot order. Match framing, camera moves, action and dialogue timing. Keep the subject and setting consistent.`,
    hasStartFrame && isKling
      ? 'Start from the attached clean first frame, full screen.'
      : 'Start the video with a clean full-screen shot.',
    'Do not reproduce storyboard labels, numbers, captions, borders or grids. Show one scene at a time.',
  ];
  if (options.orientation === 'portrait') lines.push('Compose for 9:16. Keep the full action and setting in view. Preserve space around faces and hands.');
  const audio = (options.soundByShot ?? []).slice(0, Math.min(8, options.frameCount)).map(normalizePromptLine);
  const audioLength = audio.reduce((total, row) => total + row.length, 0);
  const audioRatio = options.exactAudio ? 1 : Math.min(1, STORYBOARD_GENERATOR_DIALOGUE_MAX_CHARS / Math.max(1, audioLength));
  if (!audioLength && dialogue) lines.push(`Dialogue/audio summary: ${dialogue}`);
  const parts: Array<[string, string, string?]> = [];
  if (subject) parts.push(['Subject summary: ', subject]);
  if (action) parts.push(['Action summary: ', action]);
  const count = options.frameCount;
  const cells = isGridCount(count) ? storyboardGrid(count, options.orientation === 'portrait', sheetAspect).cells : [];
  const cuts = isGridCount(count) ? storyboardCuts(count, options.durationSec, options.cuts) : null;
  for (let index = 0; index < Math.min(8, count); index++) {
    const cell = cells[index];
    const location = firstOnly || !cell ? '' : ` · panel ${index + 1}, row ${cell.y + 1} col ${cell.x + 1}`;
    const time = cuts ? `[${shotTime(cuts, index)}${location}] ` : '';
    const direction = options.directions?.[index]?.trim() || options.plannedFraming?.[index]?.trim() ||
      (firstOnly ? 'Continue the action.' : 'Animate this frame.');
    const cue = audio[index];
    const sound = cue ? ` Audio: ${truncatePromptPart(cue, Math.max(1, Math.floor(cue.length * audioRatio)))}` : '';
    parts.push([`${time}Shot ${index + 1}. `, truncatePromptPart(direction, 150), sound]);
  }
  if (options.revision?.trim()) {
    parts.push([firstOnly ? 'Latest change takes precedence: ' : 'Follow the revised panels where earlier notes conflict. Last board edit: ', truncatePromptPart(options.revision, 360)]);
  }
  // Reserve room for the audio and every shot before abbreviating any visual notes.
  const available = STORYBOARD_GENERATOR_PROMPT_MAX_CHARS - lines.join('\n').length
    - parts.reduce((total, [label, , sound = '']) => total + label.length + sound.length + 1, 0);
  const length = parts.reduce((total, [, value]) => total + value.length, 0);
  const ratio = Math.min(1, available / Math.max(1, length));
  for (const [label, value, sound = ''] of parts) {
    lines.push(label + truncatePromptPart(value, Math.max(1, Math.floor(value.length * ratio))) + sound);
  }
  return lines.join('\n');
}

export function buildStoryboardGeneratorHandoff(
  options: BuildStoryboardGeneratorHandoffOptions
): StoryboardGeneratorHandoff {
  const destination = getStoryboardVideoTarget(options.targetModel);
  if (!destination) throw new Error('Unsupported storyboard destination.');
  if (!supportsStoryboardDuration(destination.id, options.durationSec)) throw new Error('Unsupported storyboard video duration.');
  if (options.resolution !== undefined && !supportsStoryboardResolution(destination.id, options.resolution)) {
    throw new Error('Unsupported storyboard video resolution.');
  }
  const firstOnly = destination.mode === 'i2v';
  const imageUrl = normalizeOptionalText(firstOnly ? options.startFrameImageUrl : options.imageUrl);
  const jobId = normalizeOptionalText(firstOnly ? options.startFrameJobId : options.jobId) || null;
  const imageRef = storyboardImageRef(firstOnly ? options.startFrameRef : options.imageRef, jobId);
  const width = firstOnly ? options.startFrameWidth : options.width;
  const height = firstOnly ? options.startFrameHeight : options.height;
  if (!imageUrl) throw new Error(`A storyboard image URL is required for ${destination.family}.`);
  if (firstOnly) {
    const boardRef = storyboardImageRef(options.imageRef, options.jobId);
    if ((!jobId && !imageRef) || imageUrl === normalizeOptionalText(options.imageUrl)
      || (jobId && jobId === normalizeOptionalText(options.jobId))
      || (options.startFrameRef && !imageRef)
      || (imageRef?.type === 'asset' && boardRef?.type === 'asset' && imageRef.assetId === boardRef.assetId)
      || (imageRef?.type === 'job-output' && imageRef.jobId === (options.jobId || (boardRef?.type === 'job-output' && boardRef.jobId)))) {
      throw new Error('An independent opening image is required.');
    }
  }
  const prompt = options.videoPrompt ?? buildStoryboardGeneratorPrompt(options);
  if (!prompt.trim() || (!options.film && !consistentStoryboardClock(prompt, options.frameCount, options.durationSec)) || prompt.length > (options.film ? HAPPYWAN_PROMPT_MAX_CHARS : STORYBOARD_GENERATOR_PROMPT_MAX_CHARS)) {
    throw new Error('Review the video prompt before sending it.');
  }
  const startFrameImageUrl = destination.opening ? normalizeOptionalText(options.startFrameImageUrl) || null : null;
  const payload: StoryboardGeneratorHandoff = {
    version: firstOnly ? 2 : 1,
    ...(options.film && { film: options.film }),
    engineId: destination.id,
    mode: destination.mode,
    referenceFieldId: destination.field,
    imageUrl,
    thumbUrl: (firstOnly ? options.startFrameThumbUrl : options.thumbUrl) ?? null,
    jobId,
    imageRef,
    startFrameFieldId: startFrameImageUrl ? 'image_url' : null,
    startFrameImageUrl,
    startFrameThumbUrl: startFrameImageUrl ? options.startFrameThumbUrl ?? null : null,
    startFrameJobId: startFrameImageUrl ? options.startFrameJobId ?? null : null,
    startFrameRef: startFrameImageUrl ? storyboardImageRef(options.startFrameRef, options.startFrameJobId) : undefined,
    startFrameWidth:
      startFrameImageUrl && typeof options.startFrameWidth === 'number' && Number.isFinite(options.startFrameWidth)
        ? Math.round(options.startFrameWidth)
        : null,
    startFrameHeight:
      startFrameImageUrl && typeof options.startFrameHeight === 'number' && Number.isFinite(options.startFrameHeight)
        ? Math.round(options.startFrameHeight)
        : null,
    targetModel: options.targetModel,
    prompt,
    ...(options.resolution && { resolution: options.resolution }),
    audioEnabled: options.generateAudio ?? resolveStoryboardGeneratorAudioEnabled(options.targetModel, options.dialogue),
    durationSec: Math.max(1, Math.round(options.durationSec)),
    frameCount: Math.max(1, Math.round(options.frameCount)),
    aspectRatio: resolveStoryboardAspectRatio(options.orientation),
    width: typeof width === 'number' && Number.isFinite(width) ? Math.round(width) : null,
    height: typeof height === 'number' && Number.isFinite(height) ? Math.round(height) : null,
    createdAt: Date.now(),
  };
  if (options.film && (!options.videoPrompt || (options.imageRef && !imageRef) || !storyboardFilmSheets(payload))) {
    throw new Error('Review the storyboard sequence before sending it.');
  }
  return payload;
}

export function buildStoryboardGeneratorHandoffUrl(handoff: StoryboardGeneratorHandoff): string {
  const params = new URLSearchParams({
    engine: handoff.engineId,
    mode: handoff.mode,
    storyboard: '1',
  });
  return `/app?${params.toString()}`;
}

export function parseStoryboardGeneratorHandoff(value: string | null | undefined): StoryboardGeneratorHandoff | null {
  if (!value) return null;
  try {
    const raw = JSON.parse(value) as Partial<StoryboardGeneratorHandoff> | null;
    if (!raw?.targetModel) return null;
    const destination = getStoryboardVideoTarget(raw.targetModel);
    if (!destination || destination.id !== raw.engineId || raw.referenceFieldId !== destination.field) return null;
    if (raw.resolution !== undefined && !supportsStoryboardResolution(destination.id, raw.resolution)) return null;
    if (!destination.opening && (raw.startFrameImageUrl || raw.startFrameFieldId || raw.startFrameRef)) return null;
    if (raw.mode !== destination.mode || raw.version !== (destination.mode === 'i2v' ? 2 : 1)) return null;
    const jobId = normalizeOptionalText(raw.jobId) || null;
    const imageRef = storyboardImageRef(raw.imageRef, jobId);
    if (destination.mode === 'i2v' && ((!jobId && !imageRef) || (raw.imageRef && !imageRef)
      || raw.startFrameJobId || raw.startFrameThumbUrl || raw.startFrameWidth || raw.startFrameHeight)) return null;
    if (raw.startFrameFieldId != null && raw.startFrameFieldId !== 'image_url' && raw.startFrameFieldId !== 'start_image_url') {
      return null;
    }
    if (typeof raw.imageUrl !== 'string' || !raw.imageUrl.trim()) return null;
    if (raw.startFrameImageUrl != null && (typeof raw.startFrameImageUrl !== 'string' || !raw.startFrameImageUrl.trim())) {
      return null;
    }
    if (typeof raw.prompt !== 'string' || !raw.prompt.trim()) return null;
    const audioEnabled =
      typeof raw.audioEnabled === 'boolean'
        ? raw.audioEnabled
        : resolveStoryboardGeneratorAudioEnabled(raw.targetModel, raw.prompt);
    if (typeof raw.durationSec !== 'number' || !supportsStoryboardDuration(destination.id, raw.durationSec)) return null;
    if (typeof raw.frameCount !== 'number' || !Number.isFinite(raw.frameCount)) return null;
    if (raw.aspectRatio !== '16:9' && raw.aspectRatio !== '9:16') return null;
    if (!raw.film && !consistentStoryboardClock(raw.prompt, raw.frameCount, raw.durationSec)) return null;
    if (raw.prompt.length > (raw.film ? HAPPYWAN_PROMPT_MAX_CHARS : STORYBOARD_GENERATOR_PROMPT_MAX_CHARS)) return null;
    const payload: StoryboardGeneratorHandoff = {
      version: raw.version,
      ...(raw.film && { film: raw.film }),
      engineId: raw.engineId,
      mode: raw.mode,
      referenceFieldId: destination.field,
      imageUrl: raw.imageUrl.trim(),
      thumbUrl: typeof raw.thumbUrl === 'string' ? raw.thumbUrl : null,
      jobId,
      imageRef,
      startFrameFieldId:
        typeof raw.startFrameImageUrl === 'string' && raw.startFrameImageUrl.trim() ? 'image_url' : null,
      startFrameImageUrl:
        typeof raw.startFrameImageUrl === 'string' && raw.startFrameImageUrl.trim()
          ? raw.startFrameImageUrl.trim()
          : null,
      startFrameThumbUrl: typeof raw.startFrameThumbUrl === 'string' ? raw.startFrameThumbUrl : null,
      startFrameJobId: typeof raw.startFrameJobId === 'string' ? raw.startFrameJobId : null,
      startFrameRef: storyboardImageRef(raw.startFrameRef, raw.startFrameJobId),
      startFrameWidth:
        typeof raw.startFrameWidth === 'number' && Number.isFinite(raw.startFrameWidth)
          ? Math.round(raw.startFrameWidth)
          : null,
      startFrameHeight:
        typeof raw.startFrameHeight === 'number' && Number.isFinite(raw.startFrameHeight)
          ? Math.round(raw.startFrameHeight)
          : null,
      targetModel: raw.targetModel,
      prompt: raw.prompt,
      audioEnabled,
      ...(raw.resolution && { resolution: raw.resolution }),
      durationSec: Math.max(1, Math.round(raw.durationSec)),
      frameCount: Math.max(1, Math.round(raw.frameCount)),
      aspectRatio: raw.aspectRatio,
      width: typeof raw.width === 'number' && Number.isFinite(raw.width) ? Math.round(raw.width) : null,
      height: typeof raw.height === 'number' && Number.isFinite(raw.height) ? Math.round(raw.height) : null,
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    };
    if (raw.film !== undefined && ((raw.imageRef && !imageRef) || !storyboardFilmSheets(payload))) return null;
    return payload;
  } catch {
    return null;
  }
}
