import type { PromptAssistanceContext } from '@/components/composer/usePromptAssistancePreview';
import { promptSessionScope } from '@/lib/prompt-assistance/session';
import { getStoryboardVideoTarget, type StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import type { PromptAssistanceDraftContext } from '@/lib/prompt-assistance/contract';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import { STORYBOARD_IMAGE_ENGINE_ID } from '@/lib/storyboard-pricing';
import { storyboardImageRef } from '@/lib/storyboard-reference-identity';
import type { ToolAssetRef } from '@/lib/toolbox/contract';
import { isGridCount } from '@/lib/storyboard-grid';
import type { storyboardSnapshot } from './storyboard-revision';
import type { StoryboardOutputConfig } from './storyboard-templates';

export type StoryboardMiloOptions = {
  newDocument?: { current: (() => boolean) | null };
  owner?: string;
  locale: string;
  onSignIn: () => void;
  onPlanBlocked: (blocked: boolean) => void;
  onDirections: (directions: string[]) => void;
  scene: Omit<StoryboardContext, 'cuts' | 'count' | 'orientation' | 'layout'>;
  config: StoryboardOutputConfig;
  inputs: Array<{ ref?: ToolAssetRef; board?: boolean }>;
  boardRef?: ToolAssetRef;
  openingRef?: ToolAssetRef;
};

type Reference = PromptAssistanceDraftContext['references'][number];

function identity(owner: string, live: PromptAssistanceDraftContext): PromptAssistanceContext {
  return {
    accountKey: owner,
    scopeKey: JSON.stringify([owner, live.surface, promptSessionScope(live).split(':')[1]]),
    contextKey: JSON.stringify(live),
    live,
  };
}

function image(fieldId: string, slot: number, ref: ToolAssetRef | undefined, label: string): Reference[] {
  const valid = storyboardImageRef(ref);
  return valid ? [{ fieldId, slot, ref: valid, label }] : [];
}

/** The layout mask is not user media. Missing identities are never inferred from URLs. */
export function planningContext(owner: string, scene: StoryboardContext, config: StoryboardOutputConfig,
  inputs: StoryboardMiloOptions['inputs']) {
  return identity(owner, {
    surface: 'image', workflow: 'storyboard', engineId: STORYBOARD_IMAGE_ENGINE_ID, mode: 'i2i',
    settings: { resolution: config.resolution, quality: config.quality, numImages: 1, outputFormat: 'png',
      ...(config.customImageSize ? { customImageHeight: config.customImageSize.height, customImageWidth: config.customImageSize.width } : {}) },
    references: inputs.flatMap((input, slot) => {
      const linked = scene.editor?.linkedBoards?.find(row => row.slot === slot);
      const label = (scene.editShots || input.board) && !slot ? 'Current board'
        : scene.preceding && !slot ? 'Previous board' : linked ? `Board ${linked.number}` : `Reference ${slot + 1}`;
      return image('image_urls', slot, input.ref, label);
    }),
    storyboard: scene,
  });
}

export function videoContext(owner: string, board: ReturnType<typeof storyboardSnapshot>, cuts: number[] | undefined,
  target: string, attached: boolean, refs: Pick<StoryboardMiloOptions, 'boardRef' | 'openingRef'>, audio?: boolean, resolution?: StoryboardVideoResolution) {
  const engine = getStoryboardVideoTarget(target);
  if (!engine || !isGridCount(board.frameCount) || !cuts) return;
  const openingOnly = engine.mode === 'i2v';
  // The Omni form uses a unified opening, while Milo verifies the native ref2v field.
  const openingField = engine.id.startsWith('kling-o3-') ? 'start_image_url' : 'image_url';
  const references = openingOnly ? image('image_url', 0, refs.openingRef, 'First frame') : [
    ...image(engine.field, 0, refs.boardRef, 'Storyboard'),
    ...(attached && engine.opening ? image(openingField, 0, refs.openingRef, 'First frame') : []),
  ];
  return identity(owner, {
    surface: 'video', workflow: 'storyboard', engineId: engine.id, mode: engine.mode,
    settings: { ...(resolution && { resolution }), ...(typeof audio === 'boolean' ? { audio } : {}), durationSec: board.durationSec, aspectRatio: board.orientation === 'portrait' ? '9:16' : '16:9' },
    references,
    storyboard: {
      count: board.frameCount, cuts, board: board.sequence?.number, orientation: board.orientation, layout: board.layout,
      scene: board.subject.slice(0, 2200), action: board.action.slice(0, 2600), dialogue: (board.soundByShot?.some(Boolean)
        ? board.soundByShot.map((line, i) => line && (i + 1) + '. ' + line).filter(Boolean).join('\n')
        : board.dialogue).slice(0, 3000),
      attachedOpening: attached,
    },
  });
}

export function formatShotList(count: number, directions: string[]) {
  return Array.from({ length: count }, (_, i) => `${i + 1}. ${directions[i]?.trim() ?? ''}`).join('\n');
}

/** Only accept the exact requested numbers, in order. A selected shot keeps its original number. */
export function parseShotList(text: string, count: number, selected: readonly number[] = []): string[] | null {
  const lines = text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length !== (selected.length || count)) return null;
  const parsed: string[] = [];
  for (const [i, line] of lines.entries()) {
    const match = line.match(/^(?:(?:shot|plan|plano)\s*)?0?(\d+)\s*[.):-]\s*(.+)$/iu);
    const n = selected[i] ?? i + 1;
    if (!match || Number(match[1]) !== n || n < 1 || n > count || n <= (selected[i - 1] ?? 0)) return null;
    const value = match[2].trim();
    if (!value || value.length > 150) return null;
    parsed.push(value);
  }
  return parsed;
}
