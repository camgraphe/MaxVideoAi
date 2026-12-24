import { shotTimingLine } from '@/lib/storyboard-timing';
import { isGridCount, VISUAL_BOARD_MARKER, visualBoardOrder, type StoryboardLayout } from '@/lib/storyboard-grid';
import type { StoryboardShotPlan } from './storyboard-shot-plan';
import {
  STORYBOARD_PANEL_METADATA_FIELDS,
  STORYBOARD_THUMBNAIL_ASPECT_LABELS,
  type StoryboardOrientation,
} from './storyboard-templates';

export type StoryboardStyle = 'realistic' | 'anime' | 'ugc' | 'cinema';
export type StoryboardTargetModel = 'seedance' | 'kling';

export type StoryboardPromptInput = {
  subject: string;
  action: string;
  dialogue?: string;
  visualNotes?: string;
  style: StoryboardStyle;
  targetModel: StoryboardTargetModel;
  orientation: StoryboardOrientation;
  durationSec: number;
  frameCount: number;
  layout?: StoryboardLayout;
  cuts?: number[];
  templateReference?: boolean;
  continuation?: { frameCount: number; subject: string; lastDirection?: string };
  referenceImageCount?: number;
  shotPlan?: StoryboardShotPlan;
  editInstruction?: string | null;
};

const STYLE_PROMPTS: Record<StoryboardStyle, string> = {
  realistic: 'realistic product-film lighting, clean physical detail, production-ready reference frames',
  anime: 'anime production board, expressive composition, clean linework, color-script clarity',
  ugc: 'UGC ad storyboard, handheld social-video energy, natural framing, practical lighting',
  cinema: 'cinematic storyboard, film lighting, controlled lens language, strong shot progression',
};

const MAX_SUBJECT_CHARS = 2200;
const MAX_ACTION_CHARS = 2600;
const MAX_DIALOGUE_CHARS = 3000;
const MAX_VISUAL_NOTES_CHARS = 2000;
const MAX_EDIT_INSTRUCTION_CHARS = 1200;
const MAX_SHOT_DIALOGUE_CHARS = 520;

function neutralizeProviderSensitiveTerms(value: string): string {
  return value
    .replace(/\bbody language\b/gi, 'gesture language')
    .replace(/\bcelebrity likeness(?:es)?\b/gi, 'famous-person resemblance')
    .replace(/\bcelebrity\b/gi, 'famous person')
    .replace(/\blikeness(?:es)?\b/gi, 'resemblance')
    .replace(/\bvulgarity\b/gi, 'clean humor')
    .replace(/\bvulgar\b/gi, 'crude')
    .replace(/\bdrunk behavior\b/gi, 'messy behavior')
    .replace(/\bdrunk\b/gi, 'messy')
    .replace(/\binappropriate\b/gi, 'off-brand');
}

function truncatePromptField(value: string, maxChars: number, verbatim = false): string {
  const trimmed = (verbatim ? value : neutralizeProviderSensitiveTerms(value)).replace(/\s+/g, ' ').trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars).replace(/\s+\S*$/, '').trim();
  return `${slice} [trimmed for provider limit]`;
}

function punctuate(text: string) {
  return /[.?!…。]$/u.test(text) ? text : text + '.';
}

export function buildStoryboardPrompt(input: StoryboardPromptInput): string {
  const subject = truncatePromptField(input.subject, MAX_SUBJECT_CHARS);
  const action = truncatePromptField(input.action, MAX_ACTION_CHARS);
  const dialogue = input.dialogue?.trim() ? truncatePromptField(input.dialogue, MAX_DIALOGUE_CHARS, true) : undefined;
  const visualNotes = input.visualNotes?.trim()
    ? truncatePromptField(input.visualNotes, MAX_VISUAL_NOTES_CHARS)
    : undefined;
  const editInstruction = input.editInstruction?.trim()
    ? truncatePromptField(input.editInstruction, MAX_EDIT_INSTRUCTION_CHARS)
    : undefined;
  const orientation = input.orientation ?? 'landscape';
  const visual = input.layout === 'visual';
  const orientationGuidance =
    orientation === 'portrait'
      ? 'Format: Portrait 9:16 video storyboard. Compose each panel thumbnail as a vertical 9:16 frame for mobile/social video, with continuity readable from top to bottom and row by row.'
      : 'Format: Landscape 16:9 video storyboard. Compose each panel thumbnail as a horizontal 16:9 video frame, with continuity readable from left to right.';
  const targetGuidance = input.targetModel === 'kling'
    ? 'Target: Kling. Keep the first shot readable as a standalone opening frame and preserve continuity through the entire board.'
    : 'Target: Video reference. Use the same cast, faces, wardrobe, props and screen direction across shots.';

  return [
    `Create one storyboard reference image for a ${input.durationSec}s AI video.`,
    visual ? `Format: ${orientation === 'portrait' ? 'Portrait 9:16' : 'Landscape 16:9'} video storyboard. Compose the full scene within each cell. Leave space around the action and room in the direction of movement.` : orientationGuidance,
    `Use ${input.frameCount} clearly separated panels with consistent continuity across the board.`,
    isGridCount(input.frameCount) ? shotTimingLine(input.frameCount, input.durationSec, input.cuts) : null,
    visual ? VISUAL_BOARD_MARKER : null,
    visual && isGridCount(input.frameCount) ? visualBoardOrder(input.frameCount, orientation === 'portrait') : null,
    visual && orientation === 'portrait'
      ? 'Each picture is 9:16. Use the two-row template for the sheet. Recompose for the tall frame. Step back to include the setting, all participants and their actions. Stage movement in depth. Keep heads, hands and key objects clear of edges. Preserve a wide view of the location. Use a closer view only for a motivated detail or reaction. Never center-crop a wide reference.'
      : visual
        ? 'Each picture is 16:9, even on a tall sheet. Stage people across the width of the frame. Include the setting in wide shots, leave space ahead of movement and keep both sides of any exchange visible. Move closer only for a specific detail or a reaction.'
        : null,
    input.templateReference && visual
      ? 'The first reference is an exact layout mask. Replace each grey rectangle with one edge-to-edge film still. Keep every divider in its original position, including the thin dark gutters. Use all the frames exactly once.'
      : input.templateReference
        ? `Use the first reference image as a blank ${orientation} storyboard structure template. Fill the ${STORYBOARD_THUMBNAIL_ASPECT_LABELS[orientation]} thumbnail area in every panel with artwork, preserve the panel count, grid, gutters, orientation, aspect ratio, board boundaries, and the metadata rows below each thumbnail.`
        : null,
    visual
      ? 'Each frame captures the next decisive action. Advance the story, changing staging, scale or viewpoint between shots. Keep direction of travel consistent. No text, numbers, times, logos, captions, speech bubbles or blank panels.'
      : `Under every thumbnail, fill exactly these metadata rows: ${STORYBOARD_PANEL_METADATA_FIELDS.join(', ')}. Keep each row short, practical, and readable.`,
    `Subject: ${punctuate(subject)}`,
    action ? `Action: ${punctuate(action)}` : null,
    visualNotes ? `Scene notes and constraints: ${punctuate(visualNotes)}` : null,
    dialogue
      ? `Dialogue/audio direction: ${punctuate(dialogue)} Use this to plan dialogue timing, emotion, expression, gesture performance, reaction beats, and audio pacing. ${visual
        ? 'Show the performance through poses and expressions. Never print the words.'
        : 'Put dialogue text only in the Dialogue metadata row under the relevant thumbnail. Do not draw captions, subtitles, or speech bubbles inside the thumbnail artwork.'}`
      : null,
    input.continuation
      ? `Reference 2 is the PREVIOUS storyboard. Begin immediately AFTER its last shot (panel ${input.continuation.frameCount}, bottom right). Carry the same people, props, weather, lighting and screen direction into the next action. Do not copy a panel or repeat the previous action. Any later references reinforce identity and setting.`
      : null,
    input.continuation?.subject ? `Previous scene: ${truncatePromptField(input.continuation.subject, 380)}` : null,
    input.continuation?.lastDirection ? `Starting continuity: ${truncatePromptField(input.continuation.lastDirection, 180)}` : null,
    input.referenceImageCount && !input.continuation
      ? input.referenceImageCount === 1
        ? 'Use the uploaded reference image for character identity, design, materials and color across every shot.'
        : `Use the ${input.referenceImageCount} uploaded reference images as visual anchors for characters, products, material details, colors, silhouettes, and settings. Preserve recognizable design cues while building the storyboard panels.`
      : null,
    visual ? 'Style: Follow the art direction specified in the scene, shot list or visual references. Maintain the same visual medium, palette and rendering technique across every panel.'
      : `Style: ${STYLE_PROMPTS[input.style]}.`,
    targetGuidance,
    'For unspecified background roles, use generic non-famous people. Maintain facial identity, age, silhouette and distinctive details of the authorized character references throughout. Keep camera directions outside the artwork.',
    ...(input.shotPlan?.shots.flatMap((shot) =>
      shot.direction?.trim() ? [`Shot ${shot.panel} direction: ${truncatePromptField(shot.direction, 180)}`] : []
    ) ?? []),
    ...(input.shotPlan?.shots.flatMap((shot) =>
      shot.dialogueBeat ? [`Shot ${shot.panel} sound: ${truncatePromptField(shot.dialogueBeat, MAX_SHOT_DIALOGUE_CHARS, true)}`] : []
    ) ?? []),
    input.shotPlan && (!visual || input.shotPlan.shots.some(shot => !shot.direction?.trim()))
      ? visual
        ? 'Use these suggestions only for missing directions. The scene and explicit camera requests take priority.\nShot map:'
        : 'Shot map:' : null,
    ...(input.shotPlan?.shots.map((shot) => {
      if (shot.direction?.trim()) {
        if (visual) return null;
        return `Panel ${shot.panel}: follow the specified shot direction above. Derive camera, shot type and action from it. Dialogue: ${shot.dialogueBeat ? truncatePromptField(shot.dialogueBeat, MAX_SHOT_DIALOGUE_CHARS, true) : 'Silent / no dialogue'}.`;
      }
      const dialogueBeat = shot.dialogueBeat
        ? truncatePromptField(shot.dialogueBeat, MAX_SHOT_DIALOGUE_CHARS, true)
        : null;
      const plan = `Panel ${shot.panel}: ${shot.title}. Framing: ${shot.framing}. Beat: ${shot.actionBeat}. Visual priority: ${shot.visualPriority}${!visual && dialogueBeat ? `. Dialogue beat: ${dialogueBeat}` : ''}.`;
      if (visual) return plan;
      return `${plan} Metadata rows: Shot type: ${shot.title}; Camera: ${shot.framing}; Action: ${shot.actionBeat}; Dialogue: ${dialogueBeat ?? 'Silent / no dialogue'}.`;
    }) ?? []),
    editInstruction ? `Edit request: ${editInstruction}.` : null,
    visual ? 'Show only the storyboard images and the thin dividers. No printed text or watermark.' :
    'Make the board immediately usable as an image reference: no UI chrome, no captions inside thumbnails, no speech bubbles, no extra prompt text, no watermark.',
    'Prioritize readable staging, stable subject identity, coherent lighting, and clear start/middle/end motion beats.',
  ]
    .filter(Boolean)
    .join('\n');
}
