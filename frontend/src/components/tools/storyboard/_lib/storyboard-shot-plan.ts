import type { StoryboardStyle, StoryboardTargetModel } from './storyboard-prompt';

export type StoryboardShotPlanInput = {
  subject: string;
  action: string;
  dialogue?: string;
  style: StoryboardStyle;
  targetModel: StoryboardTargetModel;
  durationSec: number;
  frameCount: number;
  referenceImageCount?: number;
  directions?: string[];
};

type ShotTitle = 'Establishing context' | 'Subject setup' | 'Main action' | 'Detail'
  | 'Secondary angle' | 'Reaction' | 'Payoff' | 'End frame';

export type StoryboardShot = {
  id: string;
  panel: number;
  title: ShotTitle;
  framing: string;
  actionBeat: string;
  visualPriority: string;
  dialogueBeat?: string;
  direction?: string;
};

export type StoryboardShotPlan = {
  summary: string;
  targetGuidance: string;
  styleGuidance: string;
  referenceGuidance?: string;
  shots: StoryboardShot[];
};

type ShotTemplate = {
  title: ShotTitle;
  framing: string;
  actionBeat: string;
  visualPriority: string;
};

// A fallback for undescribed shots. Keep enough room to read the action,
// even on a tall frame. Authored directions take priority in both prompts.
const establishing: ShotTemplate = {
  title: 'Establishing context',
  framing: 'Wide shot with the setting and all participants in view',
  actionBeat: 'Establish who is where before the action starts',
  visualPriority: 'Readable distances, landmarks and direction of travel',
};
const setup: ShotTemplate = {
  title: 'Subject setup',
  framing: 'Medium wide from a second angle with space ahead',
  actionBeat: 'Show what draws attention or sets the action in motion',
  visualPriority: 'Keep both sides of any exchange and the relevant prop visible',
};
const movement: ShotTemplate = {
  title: 'Main action',
  framing: 'Wide action shot with the whole movement in frame',
  actionBeat: 'Show the decisive gesture or interaction and its destination',
  visualPriority: 'Leave room for hands, props and movement through the setting',
};
const response: ShotTemplate = {
  title: 'Reaction',
  framing: 'Reverse angle for an exchange or a medium view of the result',
  actionBeat: 'Show the immediate response to the action',
  visualPriority: 'Maintain eyelines and screen direction with a shared background landmark',
};
const detail: ShotTemplate = {
  title: 'Detail',
  framing: 'A single insert if a detail matters, otherwise hold a medium view',
  actionBeat: 'Reveal a change that explains what happens next',
  visualPriority: 'Show the key object or expression and what it relates to',
};
const payoff: ShotTemplate = {
  title: 'Payoff',
  framing: 'Wider view from the side with clear foreground and background',
  actionBeat: 'Reveal how the action has changed the situation',
  visualPriority: 'Keep the cause and its effect readable together',
};
const ending: ShotTemplate = {
  title: 'End frame',
  framing: 'Wide final composition with room around the subject',
  actionBeat: 'Settle on the new situation in the same location',
  visualPriority: 'A clear final position in relation to the surroundings',
};

const SHOT_TEMPLATES: Record<4 | 6 | 8, ShotTemplate[]> = {
  4: [establishing, movement, response, ending],
  6: [establishing, setup, movement, response, payoff, ending],
  8: [
    establishing, setup, movement, detail,
    {
      title: 'Secondary angle',
      framing: 'Wide view along the path of movement',
      actionBeat: 'Reconnect the detail to the next action',
      visualPriority: 'Preserve the axis of movement and the relative scale of the subjects',
    },
    response, payoff, ending,
  ],
};

const STYLE_GUIDANCE: Record<StoryboardStyle, string> = {
  realistic: 'Realistic style: natural continuity, practical lens language, stable physical detail.',
  anime: 'Anime style: expressive poses, clean production-board clarity, stylized motion beats.',
  ugc: 'UGC style: handheld social-video energy, creator framing, natural reaction beats.',
  cinema: 'Cinema style: controlled lighting, stronger lens language, clear start/middle/end staging.',
};

const TARGET_GUIDANCE: Record<StoryboardTargetModel, string> = {
  seedance: 'Video reference: preserve character identity, facial features, wardrobe, product details and spatial continuity.',
  kling: 'Kling opening: plan a clean first frame and keep the board as a separate video reference.',
};

function normalizeFrameCount(frameCount: number): 4 | 6 | 8 {
  if (frameCount === 4 || frameCount === 6 || frameCount === 8) return frameCount;
  if (frameCount < 6) return 4;
  if (frameCount > 6) return 8;
  return 6;
}

function parseDialogue(dialogue?: string): string[] {
  if (!dialogue?.trim()) return [];
  return dialogue
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function assignDialogue(shots: StoryboardShot[], dialogueLines: string[]): StoryboardShot[] {
  if (!dialogueLines.length || shots.length < 3) return shots;
  const buckets = shots.map(() => [] as string[]);
  let next = 1;
  for (const line of dialogueLines) {
    // Unnumbered lines start at the first interior shot. Keep overflow with
    // the final interior beat instead of silently dropping a speaker.
    const match = line.match(/^(?:(?:shot|plan|plano)\s*)?0?([1-8])[\.:)\-]\s+(.+)$/i);
    const explicit = match && Number(match[1]) <= shots.length;
    const index = explicit ? Number(match[1]) - 1 : Math.min(next, shots.length - 2);
    buckets[index].push(explicit ? match[2] : line);
    next = index + 1;
  }
  return shots.map((shot, i) => buckets[i].length ? { ...shot, dialogueBeat: buckets[i].join(' ') } : shot);
}

export function buildStoryboardShotPlan(input: StoryboardShotPlanInput): StoryboardShotPlan {
  const frameCount = normalizeFrameCount(input.frameCount);
  const subject = input.subject.trim() || 'the subject';
  const action = input.action.trim() || 'the requested action';
  const styleGuidance = STYLE_GUIDANCE[input.style];
  const targetGuidance = TARGET_GUIDANCE[input.targetModel];
  const referenceGuidance = input.referenceImageCount
    ? `Use ${input.referenceImageCount} reference images to preserve identity, product shape, packaging, material, color, location, and style cues.`
    : undefined;
  const dialogueLines = parseDialogue(input.dialogue);
  const referenceSuffix = referenceGuidance ? '. Preserve reference details' : '';

  const shots = SHOT_TEMPLATES[frameCount].map<StoryboardShot>((template, index) => ({
    id: `panel-${index + 1}`,
    panel: index + 1,
    title: template.title,
    framing: template.framing,
    direction: input.directions?.[index],
    actionBeat: input.directions?.[index]?.trim() || template.actionBeat,
    visualPriority: `${template.visualPriority}${referenceSuffix}`,
  }));

  return {
    summary: `${frameCount} panel ${input.durationSec}s storyboard plan for ${
      input.targetModel === 'seedance' ? 'video reference' : 'video with a clean opening'
    }: ${subject}. ${action}.`,
    targetGuidance,
    styleGuidance,
    referenceGuidance,
    shots: assignDialogue(shots, dialogueLines),
  };
}
