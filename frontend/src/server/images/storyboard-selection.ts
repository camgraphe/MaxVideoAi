import { storyboardGridFromSize } from '@/lib/storyboard-grid';
import { storyboardRenderSize, storyboardRetouchLayout } from '@/lib/storyboard-retouch';
import { extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import { normalizeGptImage2Quality, resolveGptImage2PricingTier, type GptImage2ImageSize } from '@/lib/image/gptImage2';
import type { StoryboardPanelPatch } from './storyboard-operation';

export type StoryboardBillablePatch = Pick<StoryboardPanelPatch, 'count' | 'render'>;

/** The native quote always uses the exact raster. An old aspect band can
 * otherwise price two portrait retouches above three. For a selection, keep
 * the highest historical band needed by any subset, capped at the original
 * sheet's band. This never changes the rendered pixels or supplier tariff. */
export function storyboardPricingSize(
  resolution: string, customImageSize: GptImage2ImageSize | null, editReferenceSize: GptImage2ImageSize | null,
  patch: StoryboardBillablePatch | undefined, quality: string | null,
) {
  if (!patch?.render) return { resolution, customImageSize, editReferenceSize };
  const { count, render } = patch;
  const output = storyboardRenderSize(render);
  const oldPrice = (size: GptImage2ImageSize | null) =>
    resolveGptImage2PricingTier('auto', size).prices[normalizeGptImage2Quality(quality)];
  let band = output.customImageSize;
  for (let quantity = 1; quantity < render.rows * render.columns; quantity++) {
    const subset = storyboardRetouchLayout(editReferenceSize, { frameCount: count, quantity });
    if (subset && oldPrice(subset) > oldPrice(band)) band = { width: subset.width, height: subset.height };
  }
  const floorSize = oldPrice(band) < oldPrice(editReferenceSize) ? band : editReferenceSize;
  return { ...output, editReferenceSize: floorSize };
}

/** The stored prompt describes the whole board for later edits and Create.
 * The provider only receives instructions for the replacement frames. */
export function storyboardSelectionPrompt(prompt: string, patch: StoryboardPanelPatch): string {
  const { render, panels, width, height, count } = patch;
  if (!render) return prompt;
  const input = storyboardGridFromSize(count, width, height);
  const draft = extractStoryboardGeneratorDraftFromPrompt(prompt);
  const request = prompt.match(/^Edit request: (.+)$/m)?.[1]?.replace(/^Only shots [\d, ]+\.\s*/, '');
  const lines = panels.map((number, i) => {
    const { x, y } = input.cells[number - 1];
    const to = panels.length === 1 ? 'Full image' :
      `Output row ${Math.floor(i / render.columns) + 1}, column ${i % render.columns + 1}`;
    const direction = draft.directions?.[number - 1] || draft.plannedFraming?.[number - 1];
    return `${to} replaces source frame ${number} (row ${y + 1}, column ${x + 1}).${direction ? ' ' + direction : ''}`;
  });
  return [
    panels.length === 1
      ? 'Return one single full-bleed film still. Fill the entire canvas with the requested frame.'
      : `Return exactly ${panels.length} equal film stills in ${render.rows} row(s) and ${render.columns} column(s). Frames touch edge to edge, with no gaps or dividers.`,
    `Canvas: ${render.width} × ${render.height} pixels. Each replacement frame is ${(render.width / render.columns).toFixed(0)} × ${(render.height / render.rows).toFixed(0)} pixels.`,
    `The attached image is a continuity reference in ${input.rows} rows and ${input.columns} columns. Count from top left, row by row. Do not copy the full sheet.`,
    'Preserve the cast, wardrobe, props, lighting, lens character and screen direction of the adjacent shots.',
    'Keep the original framing and action except where the new directions below change them.',
    render.width / render.columns < render.height / render.rows
      ? 'Compose each portrait picture independently. Allow space around the action, keep both sides of any exchange in view and preserve the setting on wide shots.'
      : 'Compose each landscape picture independently. Preserve the setting, distances and room for movement in wide shots.',
    ...lines,
    request && `Requested change takes priority: ${request}`,
    'Only render the replacements. No captions, numbering, timecodes, labels, borders or lettering.',
  ].filter(Boolean).join('\n');
}
