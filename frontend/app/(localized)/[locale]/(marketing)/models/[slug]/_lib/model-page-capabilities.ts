import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import { z } from 'zod';
import { getFalEngineBySlug } from '@/config/falEngines';
import { KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import type { AppLocale } from '@/i18n/locales';
import fluxVisuals from '@/config/model-flux-workflow-visuals.json';
import klingVisuals from '@/config/model-kling-v4-workflow-visuals.json';
import illustrations from '@/config/model-capability-illustrations.json';
import { getCapabilityDemoMedia } from './model-page-capability-demo-media';
import { getSeedanceScene } from '@/lib/video/seedance-26-recipes';
import { getCinematicIllustration } from './model-page-cinematic-illustrations';

const text = z.string().trim().min(1);
const illustrationCopy = z.object({
  layout: z.enum(['stills', 'references', 'reveal', 'sequence']),
  frames: z.array(z.object({ id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), alt: text }).strict()).min(1).max(3),
  credit: text,
}).strict()
  .refine(value => !['reveal', 'sequence'].includes(value.layout) || value.frames.length === 2, 'An image comparison needs two frames')
  .refine(value => value.layout !== 'references' || value.frames.length === 3, 'A reference scene needs two inputs and an intended frame')
  .refine(value => new Set(value.frames.map(frame => frame.id)).size === value.frames.length, 'Each frame needs its own illustration');
const visualCopy = z.object({
  labels: z.array(text).min(1).max(10),
  caption: text,
  resultLabel: text.optional(),
  promptNote: text.optional(),
  filmLinkLabel: text.optional(),
  storyboard: z.object({ title: text, frameLabel: text, workflowLink: text, promptNote: text }).strict().optional(),
  illustration: illustrationCopy.optional(),
}).strict().refine(value => !value.illustration || value.illustration.frames.length === value.labels.length,
  'Each illustration needs a localized label');
type Still = { url: string; width: number; height: number };
export type CapabilityVisual = z.infer<typeof visualCopy> & {
  images: string[];
  video?: string;
  poster?: string;
  width?: number;
  height?: number;
  seconds?: number[];
  stillSize?: Pick<Still, 'width' | 'height'>;
  reveal?: { before: Still; after: Still };
};
const action = z.object({ label: text, mode: z.enum(['t2v', 'i2v', 'fl2v', 'ref2v', 'v2v', 'extend']), model: text.optional() }).strict();
export const cinematicCapabilitiesSchema = z.object({
  title: text, intro: text, diagramLabel: text,
  items: z.array(z.object({
    id: z.string().regex(/^[a-z-]+$/), label: text, title: text, body: text,
    stages: z.array(text).length(3), uses: z.array(text).length(3), note: text,
    actions: z.array(action).min(1).max(3),
    visual: visualCopy.optional(),
    proof: z.object({
      kind: z.enum(['create', 'modify', 'extend']), caption: text, note: text, prompt: text,
      labels: z.tuple([text, text]), detailsLabel: text, previewLabel: text, resetLabel: text,
    }).strict().optional(),
    demonstration: z.object({
      caption: text, sourceLabels: z.array(text).max(3), resultLabel: text, textExampleLabel: text.optional(),
      continuation: z.object({ previewLabel: text, resetLabel: text }).strict().optional(),
      copy: z.object({ title: text, body: text, note: text.optional(), uses: z.array(text).length(3).optional() }).strict().optional(),
    }).strict().optional(),
  }).strict()).min(3).max(6),
  controls: z.object({ title: text, body: text }).strict(),
  handoff: z.object({ title: text, body: text, actions: z.array(action).length(2) }).strict().optional(),
}).strict()
  .refine(copy => new Set(copy.items.map(item => item.id)).size === copy.items.length, 'Unique workflow sections')
  .refine(copy => !copy.items.some(item => item.demonstration) || copy.items.every(item => item.demonstration || item.visual?.illustration),
    'Every demonstrated mode needs reviewed media or an illustration')
  .refine(copy => copy.items.every(item => !item.demonstration || item.demonstration.sourceLabels.length > 0
    || item.actions[0].mode === 't2v'), 'Only text-to-video may show a result without media inputs')
  .refine(copy => copy.items.every(item => !item.demonstration || (item.id === 'extend') === Boolean(item.demonstration.continuation)),
    'Only the continuation demonstration has filmstrip controls');

/** Editorial modes must exist in Create. A neighbouring model is always named in the UI. */
export function buildCinematicCapabilities(copy: z.infer<typeof cinematicCapabilitiesSchema> | undefined, model: string, locale: AppLocale, publicGallery: readonly ExampleGalleryVideo[] = []) {
  if (!copy) return undefined;
  function destination(value: z.infer<typeof action>) {
    const target = value.model ?? model;
    const engine = getFalEngineBySlug(target);
    if (!engine?.engine.modes.includes(value.mode)) throw new Error(`Unsupported cinematic workflow: ${target}/${value.mode}`);
    if (target !== model && !value.label.includes(engine.marketingName)) throw new Error('Cross-model actions must name the destination');
    const params = new URLSearchParams({ engine: engine.id, mode: value.mode, lang: locale });
    if (engine.id === KLING_V45_ID) params.set('resolution', '480p');
    return { ...value, href: `/app?${params}` };
  }
  return { ...copy, locale, items: copy.items.map(item => {
    const demo = item.demonstration ? getCapabilityDemoMedia(model, item.id, publicGallery) : undefined;
    if (item.demonstration && demo !== null && item.demonstration.sourceLabels.length !== demo?.sources.length) {
      throw new Error(`Missing exact workflow media or source label: ${model}/${item.id}`);
    }
    if (item.proof && (model !== illustrations.modelSlug || item.id !== item.proof.kind)) throw new Error('Missing model-owned capability illustration');
    const mode = item.proof?.kind === 'create' ? 'ref2v' : item.proof?.kind === 'modify' ? 'v2v' : 'extend';
    const href = item.proof ? destination({ label: item.label, mode }).href + `&videoPrompt=capability-${item.id}` : undefined;
    let visual: CapabilityVisual | undefined;
    if (item.visual?.illustration) {
      const { frames, layout } = item.visual.illustration;
      const stills = frames.map(({ id }) => getCinematicIllustration(model, id));
      const [before, after] = stills;
      if ((layout === 'reveal' || layout === 'sequence') && (before.width !== after.width || before.height !== after.height)) {
        throw new Error(`Comparison images must share a frame size: ${model}/${item.id}`);
      }
      visual = { ...item.visual, images: stills.map(still => still.url),
        stillSize: { width: before.width, height: before.height }, reveal: layout === 'reveal' ? { before, after } : undefined };
    }
    if (item.visual && model === fluxVisuals.modelSlug) {
      const source = item.id === 'text' || item.id === 'image' || item.id === 'endpoints' || item.id === 'keyframes'
        ? fluxVisuals[item.id] : undefined;
      if (!source || source.images.length !== item.visual.labels.length) throw new Error('Missing FLUX workflow visual');
      visual = { ...item.visual, ...source };
      if (visual.storyboard && visual.seconds?.length !== visual.images.length) throw new Error('Each storyboard reference needs a time position');
    }
    if (model === klingVisuals.modelSlug) {
      const ids = klingVisuals.modes[item.id as keyof typeof klingVisuals.modes];
      const frames = ids?.map(id => klingVisuals.frames[id as keyof typeof klingVisuals.frames]);
      if (!item.visual || !frames?.[0] || frames.length !== item.visual.labels.length || frames.some(frame => !frame)) {
        throw new Error('Each Kling workflow needs its own reviewed visuals and captions');
      }
      const [before, after] = frames;
      visual = {
        ...item.visual,
        images: frames.map(frame => frame.url),
        stillSize: { width: before.width, height: before.height },
        reveal: item.id === 'edit' && after ? { before, after } : undefined,
      };
    }
    const board = item.id === 'keyframes' && visual?.storyboard ? fluxVisuals.keyframes.recipe : undefined;
    const film = visual?.video && (item.id === 'image' || item.id === 'endpoints') ? fluxVisuals[item.id].recipe : undefined;
    const scene = getSeedanceScene(model, item.id);
    // Never attach an old example to a replacement film, or borrow another mode’s inputs.
    const plan = scene && !demo ? scene : undefined;
    const reviewedHref = demo && 'jobId' in demo && (scene || 'reuseOriginal' in demo)
      ? destination(item.actions[0]).href + '&from=' + encodeURIComponent(demo.jobId) : undefined;
    const recipe = board ?? film ?? plan;
    const recipeMode = plan ? item.actions[0].mode : board ? 'ref2v' : item.id === 'image' ? 'i2v' : 'fl2v';
    if (plan && (plan.mode !== recipeMode || plan.frames.some((frame, i) => frame.id !== item.visual?.illustration?.frames[i]?.id))) {
      throw new Error('Public recipe does not match the illustrated mode');
    }
    const recipeHref = recipe ? destination({ label: item.label, mode: recipeMode }).href + `&videoPrompt=${recipe.id}` : undefined;
    const recipeTitle = visual?.storyboard?.title ?? visual?.resultLabel;
    const recipeNote = visual?.storyboard?.promptNote ?? visual?.promptNote;
    return { ...item, ...(demo ? item.demonstration?.copy : undefined), visual: demo ? undefined : visual,
      actions: item.actions.map((action, index) => {
        const link = destination(action);
        return index === 0 && (reviewedHref || (plan && recipeHref)) ? { ...link, href: reviewedHref ?? recipeHref! } : link;
      }),
      demonstration: item.demonstration && demo ? { ...item.demonstration, ...demo,
        creation: reviewedHref ? { href: reviewedHref, refineHref: reviewedHref + '&assistant=milo&refine=example' } : undefined } : undefined,
      videoRecipe: recipe && recipeHref && recipeTitle && recipeNote ? { title: recipeTitle, note: recipeNote, prompt: recipe.prompt,
        creation: { href: recipeHref, refineHref: `${recipeHref}&assistant=milo&refine=example` } } : undefined,
      proof: item.proof && href ? {
      ...item.proof, images: illustrations.images, creation: { href, refineHref: `${href}&assistant=milo&refine=example` },
    } : undefined };
  }),
    handoff: copy.handoff ? { ...copy.handoff, actions: copy.handoff.actions.map(destination) } : undefined };
}
export type CinematicCapabilities = NonNullable<ReturnType<typeof buildCinematicCapabilities>>;
