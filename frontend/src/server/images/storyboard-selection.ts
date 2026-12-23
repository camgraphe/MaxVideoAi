import { storyboardGrid } from '@/lib/storyboard-grid';
import { storyboardRenderSize, type StoryboardRetouchLayout } from '@/lib/storyboard-retouch';
import { extractStoryboardGeneratorDraftFromPrompt } from '@/lib/storyboard-generator-handoff';
import { normalizeGptImage2Quality, resolveGptImage2PricingTier, type GptImage2ImageSize } from '@/lib/image/gptImage2';
import type { StoryboardPanelPatch } from './storyboard-operation';

/** Price the exact raster the model renders. An old aspect-ratio band must
 * never raise the compatibility floor above the one for the full sheet.
 * The current supplier cost, reference count and edit multiplier still apply. */
export function storyboardPricingSize(
  resolution: string, customImageSize: GptImage2ImageSize | null, editReferenceSize: GptImage2ImageSize | null,
  render: StoryboardRetouchLayout | undefined, quality: string | null,
) {
  if (!render) return { resolution, customImageSize, editReferenceSize };
  const output = storyboardRenderSize(render);
  const oldPrice = (size: GptImage2ImageSize | null) =>
    resolveGptImage2PricingTier('auto', size).prices[normalizeGptImage2Quality(quality)];
  return {
    ...output,
    editReferenceSize: oldPrice(output.customImageSize) < oldPrice(editReferenceSize) ? output.customImageSize : editReferenceSize,
  };
}

/** The stored prompt describes the whole board for later edits and Create.
 * The provider only receives instructions for the replacement frames. */
export function storyboardSelectionPrompt(prompt: string, patch: StoryboardPanelPatch): string {
  const { render, panels, width, height, count } = patch;
  if (!render) return prompt;
  const input = storyboardGrid(count, height > width);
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
    ...lines,
    request && `Requested change takes priority: ${request}`,
    'Only render the replacements. No captions, numbering, timecodes, labels, borders or lettering.',
  ].filter(Boolean).join('\n');
}
