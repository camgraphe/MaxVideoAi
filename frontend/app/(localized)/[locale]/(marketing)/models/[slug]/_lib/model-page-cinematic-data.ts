import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import { z } from 'zod';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import { buildCinematicCapabilities, type CinematicCapabilities } from './model-page-capabilities';
import workspacePreviews from '@/config/model-cinematic-workspace-previews.json';
import draftIllustration from '@/config/model-draft-workflow-illustration.json';
import magiIllustration from '@/config/model-cinematic-magi-illustration.json';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { seedancePageFilms } from './model-page-seedance-films';
import { getMagi2Films } from './model-page-magi-2-films';
import { KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import { klingPageFilms } from './model-page-kling-v45-films';
import { getPartnerByBrandId } from '@/lib/brand-partners';
import { locales, type AppLocale } from '@/i18n/locales';
import type { ModelEditorialImage } from './model-page-editorial-images';
import type { ModelExamplesContent } from './model-page-examples-content';
import type { ModelCinematicContent, ModelCinematicExamplesContent } from './model-page-cinematic-content';
import { miloEntryHref } from '@/lib/prompt-assistance/marketing-entry';
import { getImageEditorialPreset, imageEditorialPresetHref } from '@/lib/image/editorial-presets';
import { KLING_IMAGE_V4_ID } from '@/lib/image/kling-image-v4';
import type { PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';
import { cinematicProofVideo } from './model-page-proof-video';
import { getCinematicVideoMedia, cinematicVideoMetadata, type CinematicShotStill, type CinematicVideoMedia } from './model-page-cinematic-media';
import { getFalEngineBySlug } from '@/config/falEngines';
import { getGalleryVideoPreset } from '@/lib/video/gallery-presets';
import { cinematicWorkflowHref } from './model-page-workflow-proofs';
import { getCinematicPreviewFilm } from './model-page-cinematic-preview-film';
import { canShowCinematicEditorialReview } from './model-page-cinematic-editorial-review';
import { isHappyWanEngineId } from '@/lib/happywan';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const promptLanguageSchema = z.enum(locales).optional();
const file = z.object({ url: z.string(), sha256: hash, width: z.number().positive(), height: z.number().positive() });
const frameSchema = z.object({
  id: z.string(), sourceEngineId: z.string().min(1), kind: z.literal('start-frame'),
  videoUrl: z.null(), prompt: z.string().min(1), manifestSha256: hash,
  original: file.extend({ url: z.string().url().startsWith('https://media.maxvideoai.com/renders/images/') }),
  display: file.extend({ url: z.string().regex(/^\/assets\/model-examples\/[a-z0-9-]+\/[a-f0-9]{64}\.webp$/) }),
});

const ui = {
  // Keep actions tied to the actual image model, including video-page start frames.
  en: { previousExamples: 'Previous examples', nextExamples: 'Next examples', play: "Play video", loading: "Loading…", retry: "Try again", playTogether: "Play both", pause: "Pause", timeline: "Comparison timeline", mute: "Mute result", unmute: "Unmute result", restart: "Restart both", close: 'Close', heroPrompt: 'Prompt for this visual', promptLibrary: 'Prompts to adapt', promptTemplate: 'Prompt starting point', copyVideo: 'Copy video prompt', detailSource: 'Detail from the same image', unretouched: 'No retouching', frame: 'Frame', shotPlan: 'Direct the shot', frameDirection: 'Use the original first frame to anchor the subject, lighting and composition.', animateFrame: 'Animate the supplied first frame.', videoPrompt: 'Video prompt', zoom: 'Inspect detail', zoomOut: 'Full frame', face: 'Face & hair', texture: 'Fabric & texture', gradient: 'Colour', before: 'Source', after: 'Edit', aboutExamples: 'About these examples', copy: 'Copy prompt', copied: 'Copied', original: 'Open original', prompt: 'Prompt & settings', source: 'Exact edit source', compare: 'Reveal the edit', background: 'Preview background', light: 'Light', dark: 'Dark', motion: 'Planned motion', sound: 'Planned sound', still: 'Start frame · GPT Image 2.6 Sunburst', sourcePrompt: 'Image prompt (English)' },
  fr: { previousExamples: 'Exemples précédents', nextExamples: 'Exemples suivants', play: "Lire la vidéo", loading: "Chargement…", retry: "Réessayer", playTogether: "Lire ensemble", pause: "Pause", timeline: "Position de la comparaison", mute: "Couper le son du résultat", unmute: "Activer le son du résultat", restart: "Recommencer ensemble", close: 'Fermer', heroPrompt: 'Prompt de ce visuel', promptLibrary: 'Prompts à adapter', promptTemplate: 'Base de prompt', copyVideo: 'Copier le prompt vidéo', detailSource: 'Détail de la même image', unretouched: 'Sans retouche', frame: 'Image', shotPlan: 'Diriger le plan', frameDirection: 'Utilisez la première image originale pour guider le sujet, la lumière et la composition.', animateFrame: 'Anime la première image fournie.', videoPrompt: 'Prompt vidéo', zoom: 'Inspecter les détails', zoomOut: 'Vue complète', face: 'Visage et cheveux', texture: 'Tissu et texture', gradient: 'Couleur', before: 'Source', after: 'Retouche', aboutExamples: 'À propos de ces exemples', copy: 'Copier le prompt', copied: 'Copié', original: 'Ouvrir l’original', prompt: 'Prompt et réglages', source: 'Source exacte de la retouche', compare: 'Révéler la retouche', background: 'Fond de prévisualisation', light: 'Clair', dark: 'Sombre', motion: 'Mouvement prévu', sound: 'Son prévu', still: 'Image de départ · GPT Image 2.6 Sunburst', sourcePrompt: 'Prompt de l’image (anglais)' },
  es: { previousExamples: 'Ejemplos anteriores', nextExamples: 'Ejemplos siguientes', play: "Reproducir video", loading: "Cargando…", retry: "Reintentar", playTogether: "Reproducir ambos", pause: "Pausa", timeline: "Posición de la comparación", mute: "Silenciar resultado", unmute: "Activar sonido del resultado", restart: "Reiniciar ambos", close: 'Cerrar', heroPrompt: 'Prompt de este ejemplo', promptLibrary: 'Prompts para adaptar', promptTemplate: 'Punto de partida del prompt', copyVideo: 'Copiar prompt de video', detailSource: 'Detalle de la misma imagen', unretouched: 'Sin retoques', frame: 'Fotograma', shotPlan: 'Dirigir el plano', frameDirection: 'Usa el primer fotograma original para orientar el sujeto, la luz y la composición.', animateFrame: 'Anima el primer fotograma proporcionado.', videoPrompt: 'Prompt de video', zoom: 'Inspeccionar detalles', zoomOut: 'Encuadre completo', face: 'Rostro y cabello', texture: 'Tejido y textura', gradient: 'Color', before: 'Origen', after: 'Edición', aboutExamples: 'Sobre estos ejemplos', copy: 'Copiar prompt', copied: 'Copiado', original: 'Abrir original', prompt: 'Prompt y ajustes', source: 'Origen exacto de la edición', compare: 'Mostrar la edición', background: 'Fondo de vista previa', light: 'Claro', dark: 'Oscuro', motion: 'Movimiento previsto', sound: 'Sonido previsto', still: 'Fotograma inicial · GPT Image 2.6 Sunburst', sourcePrompt: 'Prompt de imagen (inglés)' },
};

const creationUi = {
  en: { reuse: 'Use this prompt', refine: 'Refine with Milo', price: 'Generation price', priceLoading: 'Checking price…', priceUnavailable: 'Price in Create', priceUnit: '/ image', priceNote: 'Before taxes', framePrice: 'Start-frame image price' },
  fr: { reuse: 'Utiliser ce prompt', refine: 'Affiner avec Milo', price: 'Prix de génération', priceLoading: 'Tarif en cours…', priceUnavailable: 'Prix dans Créer', priceUnit: '/ image', priceNote: 'Hors taxes', framePrice: 'Prix de l’image de départ' },
  es: { reuse: 'Usar este prompt', refine: 'Refinar con Milo', price: 'Precio de generación', priceLoading: 'Consultando precio…', priceUnavailable: 'Precio en Crear', priceUnit: '/ imagen', priceNote: 'Sin impuestos', framePrice: 'Precio del fotograma inicial' },
};
export type CinematicAsset = Pick<ModelEditorialImage, 'id' | 'title' | 'prompt' | 'original' | 'display' | 'metadataLabel' | 'source' | 'references' | 'alphaVerified' | 'illustrative'> & {
  engineId?: string;
  promptLanguage?: AppLocale;
  subjectPosition?: 'left';
  watchHref?: string;
  originalVideoHref?: string;
  chapters?: Array<{ seconds: number; imageUrl: string; timeLabel: string; caption?: string }>;
  editorialReview?: true;
  video?: NonNullable<ReturnType<typeof cinematicProofVideo>>;
  videoCreation?: { href: string; refineHref: string };
  creation?: { href: string; refineHref: string; quoteInput: PublicModelQuoteInput; locale: AppLocale; isStartFrame: boolean };
};
export type CinematicPresentation = {
  locale: AppLocale;
  content: ModelCinematicContent;
  examples: ModelCinematicExamplesContent;
  assets: CinematicAsset[];
  hero?: CinematicAsset;
  heroDisplay?: { desktop: string; mobile: string };
  heroBrandMark?: string;
  inlineFilmIds?: string[];
  galleryPair?: string[];
  promptFilm?: Omit<CinematicAsset, 'title' | 'metadataLabel'>;
  previewFilm?: ReturnType<typeof getCinematicPreviewFilm>;
  createFilm?: {
    id: string; title: string; eyebrow: string; body: string; video: string; poster: string; metadata: string; audio: boolean;
    preview?: boolean; soundLabel?: string; prompt?: string; creation?: { href: string; refineHref: string };
  };
  createBreakdown?: {
    copy: NonNullable<ModelCinematicExamplesContent['createBreakdown']>;
    frames: readonly CinematicShotStill[];
  };
  imageGallery?: {
    title: string;
    intro: string;
    items: Array<{ title: string; image: CinematicAsset; href: string }>;
  };
  imageBriefs?: {
    title: string;
    intro: string;
    items: Array<{ recipeId: string; use: string; title: string; body: string; prompt: string; settings: string; href: string }>;
  };
  media?: CinematicVideoMedia;
  capabilities?: CinematicCapabilities;
  workspacePreview?: { url: string; width: number; height: number; mobile: { url: string; width: number; height: number } };
  draftVisual?: typeof draftIllustration;
  assistantHref: string;
  ui: typeof ui.en & typeof creationUi.en;
};

const softCaptureOriginalSha256 = '91d544b7c7481b105dba3eb7f5945d71d4409784cb2ea5e15a9add89c6cf3aac';

function assertShotBreakdown(
  copy: NonNullable<ModelCinematicExamplesContent['createBreakdown']>,
  frames: readonly CinematicShotStill[] | undefined,
) {
  if (copy.shots.length !== frames?.length || copy.shots.some((shot, index) => shot.id !== frames[index]?.id)) {
    throw new Error('Cinematic shot breakdown must match its reviewed source stills');
  }
}

/** Stills retain their image-model attribution; they never enter the video gallery/schema. */
export function buildCinematicPresentation(content: ModelCinematicContent | null, examples: ModelExamplesContent,
  editorialImages: ModelEditorialImage[], locale: AppLocale, registeredMedia?: CinematicVideoMedia,
  publicGallery: readonly ExampleGalleryVideo[] = []): CinematicPresentation | null {
  if (!content) return null;
  if (!examples.cinematic) throw new Error('Missing exact-locale cinematic examples');
  if (content.modelSlug === KLING_IMAGE_V4_ID && editorialImages.some(image => image.illustrative || image.engineId !== KLING_IMAGE_V4_ID)) {
    throw new Error('Kling Image examples must come from Kling Image 4.0');
  }
  const isVideo = content.variant === 'video';
  // A text hero is intentional. Named proof panels and media keep their exact-model requirements.
  const hasTextHero = isVideo && content.heroAssetId === null && !content.workflows && Boolean(examples.cinematic.gallery);
  let assets: CinematicAsset[] = isVideo ? [] : editorialImages;
  const media = isVideo ? registeredMedia ?? getCinematicVideoMedia(content.modelSlug) : undefined;
  const isHappyWan = isHappyWanEngineId(content.modelSlug);
  const editorialReview = isHappyWan ? media?.editorialReview : undefined;
  const activeReview = editorialReview && canShowCinematicEditorialReview(editorialReview) ? editorialReview : undefined;
  const editorialAssetIds = new Set(editorialReview?.assets.map(asset => asset.id));
  if ((isVideo && !media && !hasTextHero) || (media && media.modelSlug !== content.modelSlug)) {
    throw new Error('No reviewed media registered for this model');
  }
  if (media) {
    assets = z.array(frameSchema).parse(media.frames).map(frame => {
      if (!frame.display.url.startsWith(`/assets/model-examples/${content.modelSlug}/`)) throw new Error('Start-frame media belongs to another model');
      const title = examples.cinematic?.assetTitles?.find(item => item.id === frame.id)?.title;
      if (!title) throw new Error('Missing localized start-frame title');
      const frameLabel = { en: 'Start frame', fr: 'Image de départ', es: 'Fotograma inicial' }[locale];
      return { ...frame, engineId: frame.sourceEngineId, title, metadataLabel: `${frameLabel} · ${media.frameSourceLabel} · ${frame.original.width} × ${frame.original.height}` };
    });
    for (const proof of media.publicProofs ?? []) {
      if (proof.modelSlug !== content.modelSlug || !proof.display.url.startsWith(`/assets/model-examples/${content.modelSlug}/`)) throw new Error('Public proof belongs to another model');
      const title = examples.cinematic.assetTitles?.find(item => item.id === proof.id)?.title;
      if (!title) throw new Error('Missing localized public proof title');
      const params = new URLSearchParams({ engine: content.modelSlug });
      if (proof.jobId) {
        params.set('from', proof.jobId);
      } else {
        const recipe = getGalleryVideoPreset(content.modelSlug, proof.id);
        const providerModelId = getFalEngineBySlug(content.modelSlug)?.modes.find(mode => mode.mode === 't2v')?.falModelId;
        const sourceHash = proof.clip.sha256;
        if (!providerModelId || proof.providerModelId !== providerModelId || recipe?.prompt !== proof.prompt ||
          !sourceHash || !hash.safeParse(sourceHash).success || !proof.clip.src.startsWith('https://media.maxvideoai.com/') ||
          !proof.clip.src.endsWith(`/${sourceHash}.mp4`)) {
          throw new Error('Direct video proof needs its exact provider model, original and workspace recipe');
        }
        params.set('mode', 't2v');
        params.set('videoPrompt', recipe.id);
      }
      params.set('lang', locale);
      const href = `/app?${params}`;
      assets.push({ ...proof, title, engineId: content.modelSlug, metadataLabel: '', watchHref: proof.jobId ? galleryWatchPath(proof.jobId) : undefined,
        originalVideoHref: proof.jobId ? undefined : proof.clip.src,
        promptLanguage: promptLanguageSchema.parse(proof.promptLanguage),
        videoCreation: { href, refineHref: `${href}&assistant=milo&refine=example` } });
    }
    if (media.promptingFrame) {
      const { id, proofId, image } = media.promptingFrame;
      const proof = assets.find(asset => asset.id === proofId);
      const panel = examples.cinematic.panels.find(item => item.placement === 'prompting' && item.assetIds.includes(id));
      if (!panel || !proof?.videoCreation) throw new Error('A prompting frame needs its localized caption and original film');
      const mode = content.workflows?.items.find(item => item.id === 'create')?.createMode;
      const href = cinematicWorkflowHref(proof.videoCreation.href, 'create', mode);
      assets.push({ id, title: panel.title, metadataLabel: panel.note, prompt: proof.prompt, original: image, display: image, engineId: content.modelSlug,
        watchHref: '#proof-create', videoCreation: { href, refineHref: `${href}&assistant=milo&refine=example` } });
    }
  }
  assets = assets.map(asset => {
    const video = media?.examples[asset.id];
    if (video && media?.openingRecipe?.id === asset.id) {
      const recipe = media.openingRecipe;
      const params = new URLSearchParams({ engine: content.modelSlug, mode: recipe.mode, videoPrompt: recipe.id, lang: locale });
      const href = `/app?${params}`;
      return { ...asset, engineId: content.modelSlug, original: recipe.original, display: recipe.original, prompt: recipe.prompt, video, metadataLabel: cinematicVideoMetadata(media, video, locale === 'fr' ? 'Son' : locale === 'es' ? 'Sonido' : 'Sound'),
        videoCreation: { href, refineHref: `${href}&assistant=milo&refine=example` } };
    }
    if (video && media) return { ...asset, video, metadataLabel: cinematicVideoMetadata(media, video, locale === 'fr' ? 'Son' : locale === 'es' ? 'Sonido' : 'Sound') };
    const engineId = asset.engineId ?? content.modelSlug;
    const preset = getImageEditorialPreset(engineId, asset.id);
    if (!preset) return asset;
    const href = imageEditorialPresetHref(engineId, asset.id, locale);
    return { ...asset, creation: { href, refineHref: `${href}&assistant=milo&refine=example`, quoteInput: preset.quoteInput,
      locale, isStartFrame: content.variant === 'video' } };
  });
  const illustrationTitle = hasTextHero && content.modelSlug === magiIllustration.modelSlug
    ? examples.cinematic.assetTitles?.find(item => item.id === magiIllustration.id)?.title
    : undefined;
  const illustration: CinematicAsset | undefined = illustrationTitle ? {
    id: magiIllustration.id, title: illustrationTitle, prompt: magiIllustration.prompt,
    original: magiIllustration.original, display: magiIllustration.original, metadataLabel: content.caption,
    illustrative: true, promptLanguage: 'en',
  } : undefined;
  const reviewedFilms = illustration ? getMagi2Films(locale, publicGallery) : undefined;
  const seedanceFilms = hasTextHero && isSeedance26EngineId(content.modelSlug)
    ? seedancePageFilms(content.modelSlug, locale, publicGallery) : undefined;
  const klingFilms = hasTextHero && content.modelSlug === KLING_V45_ID
    ? klingPageFilms(locale, publicGallery, examples.cinematic.assetTitles?.find(item => item.id === 'passenger')?.title)
    : undefined;
  const hero = assets.find(asset => asset.id === content.heroAssetId) ?? reviewedFilms?.hero ?? seedanceFilms?.hero ?? klingFilms?.hero ?? illustration;
  const { imageBriefs: briefCopy, imageGallery: imageGalleryCopy, panels: authoredPanels } = examples.cinematic;
  if (media && activeReview) {
    for (const asset of activeReview.assets) {
      if (assets.some(item => item.id === asset.id)) throw new Error('Editorial review asset conflicts with an existing proof');
      const title = examples.cinematic.assetTitles?.find(item => item.id === asset.id)?.title;
      if (!title) continue;
      const metadataLabel = asset.video
        ? cinematicVideoMetadata(media, asset.video, { en: 'Sound', fr: 'Son', es: 'Sonido' }[locale])
        : authoredPanels.find(panel => panel.assetIds.includes(asset.id))?.note ?? '';
      assets.push({
        id: asset.id, title, prompt: asset.prompt ?? '', original: asset.display, display: asset.display,
        video: asset.video, metadataLabel, engineId: content.modelSlug, editorialReview: true,
      });
    }
  }
  const hasHeroBrief = content.variant === 'image' && briefCopy &&
    (content.heroAssetId === null || briefCopy.items.some(item => item.recipeId === content.heroAssetId));
  if (!hero && !hasHeroBrief && !hasTextHero) {
    throw new Error('Missing reviewed cinematic hero');
  }
  const panels = authoredPanels.filter(panel => {
    const optional = panel.showWhenReady || panel.assetIds.some(id => editorialAssetIds.has(id));
    return !optional || panel.assetIds.every(id => assets.some(asset => asset.id === id));
  });
  const renderedRecipes = new Set(panels.flatMap(panel =>
    panel.recipe ? [panel.recipe.id, ...panel.assetIds] : panel.assetIds));
  if (hero) renderedRecipes.add(hero.id);
  const imageBriefs = briefCopy && {
    ...briefCopy,
    items: briefCopy.items.filter(item => !renderedRecipes.has(item.recipeId)).map(item => {
      const preset = getImageEditorialPreset(content.modelSlug, item.recipeId);
      if (!preset) throw new Error(`Missing image brief preset: ${item.recipeId}`);
      const { resolution, aspectRatio, quantity } = preset.quoteInput;
      const count = quantity && quantity > 1 ? `${quantity} ${locale === 'es' ? 'imágenes' : 'images'}` : undefined;
      return { ...item, prompt: preset.snapshot.prompt, settings: [resolution, aspectRatio, count].filter(Boolean).join(' · '),
        href: imageEditorialPresetHref(content.modelSlug, item.recipeId, locale) };
    }),
  };
  const imageGallery = imageGalleryCopy && {
    ...imageGalleryCopy,
    items: imageGalleryCopy.items.map(item => {
      const image = assets.find(asset => asset.id === item.recipeId);
      const preset = getImageEditorialPreset(content.modelSlug, item.recipeId);
      if (!image || image.video || image.illustrative || image.engineId !== content.modelSlug
        || !preset || preset.snapshot.prompt !== image.prompt) {
        throw new Error('An image recipe tile needs its own reviewed artwork and exact preset');
      }
      return { title: item.title, image, href: imageEditorialPresetHref(content.modelSlug, item.recipeId, locale) };
    }),
  };
  const panelIds = authoredPanels.map(panel => panel.id);
  if (new Set(panelIds).size !== panelIds.length) throw new Error('Duplicate cinematic panel');
  if (content.workflows) {
    const proofIds = panels.filter(panel => !panel.placement || panel.placement === 'examples').map(panel => panel.id);
    const workflowIds = content.workflows.items.map(item => item.id);
    if (workflowIds.length !== proofIds.length || workflowIds.some(id => !proofIds.includes(id))) {
      throw new Error('Each offered workflow needs its own visible proof panel');
    }
  }
  if (content.overview) {
    const targets = content.overview.benefits.map(benefit => benefit.panelId);
    if (new Set(targets).size !== targets.length || targets.some(target => !panels.some(panel => panel.id === target && (!panel.placement || panel.placement === 'examples')))) {
      throw new Error('Cinematic overview benefits must link to distinct visible proof panels');
    }
  }
  const workflowBreakdown = content.workflows?.items.find(item => item.id === 'create')?.shotBreakdown;
  if (workflowBreakdown) assertShotBreakdown(workflowBreakdown, media?.createStills);
  const highlightTargets = new Set(['proof-create', 'specs', 'prompting', 'decision-pricing',
    ...(content.specialty ? ['model-workflow'] : []), ...(content.capabilities ? ['capabilities'] : []),
    ...(workflowBreakdown ? ['shot-breakdown'] : []),
  ]);
  if (content.highlights?.some(item => !highlightTargets.has(item.target))) throw new Error('Highlight needs a visible section');
  const focuses = content.workflows?.items.flatMap(item => item.focus ? [item.focus] : []) ?? [];
  if (focuses.some(focus => !media?.focuses[focus.id])) throw new Error('Missing reviewed media for cinematic focus');
  if (new Set(focuses.map(focus => focus.id)).size !== focuses.length || focuses.some(focus => !assets.some(asset => asset.id === focus.assetId))) {
    throw new Error('Cinematic focuses need unique anchors and reviewed assets');
  }
  // A reviewed comparison board replaces its original single-frame placeholder.
  // That unused frame can illustrate a focus, but visible images still occur once.
  const panelVisualIds = panels.flatMap(panel => {
    if (panel.layout === 'edit') return panel.assetIds.slice(1);
    const workflow = content.workflows?.items.find(item => item.id === panel.id);
    return workflow && workflow.id !== 'create' && media?.boards.some(board => board.id === workflow.id) ? [] : panel.assetIds;
  });
  const authoredGallery = examples.cinematic.gallery;
  const galleryAsset = assets.find(asset => asset.id === authoredGallery?.previewAssetId && (!isHappyWan || asset.editorialReview));
  if (!isHappyWan && authoredGallery?.previewAssetId && !galleryAsset) throw new Error('Gallery preview needs a reviewed asset');
  const gallery = authoredGallery?.previewAssetId && !galleryAsset
    ? { ...authoredGallery, previewAssetId: undefined, previewLabel: undefined }
    : authoredGallery;
  const createCopy = examples.cinematic.createFilm;
  const createAsset = assets.find(asset => asset.id === createCopy?.assetId);
  if (createCopy && (content.workflows || examples.cinematic.previewFilm?.placement === 'create'
    || !createAsset?.video || !createAsset.videoCreation || createAsset.engineId !== content.modelSlug)) {
    throw new Error('Create needs one reviewed film from the same model');
  }
  const visualIds = [...(hero ? [hero.id] : []), ...(createAsset ? [createAsset.id] : []), ...panelVisualIds,
    ...focuses.map(focus => focus.assetId), ...(galleryAsset ? [galleryAsset.id] : []),
    ...(imageGallery?.items.map(item => item.image.id) ?? [])];
  if (new Set(visualIds).size !== visualIds.length) throw new Error('A cinematic visual has one placement; only the edit comparator may reuse its sources');
  for (const panel of panels) {
    const selected = panel.assetIds.map(id => assets.find(asset => asset.id === id));
    if (selected.some(asset => !asset)) throw new Error('Missing reviewed cinematic example');
    if (panel.layout === 'edit') {
      if (selected.length < 2 || selected.length > 3 || selected.slice(1).some((asset, index) =>
        asset?.source?.original.sha256 !== selected[index]?.original.sha256
      )) throw new Error('Cinematic edit needs the exact successive references');
    }
    if (panel.layout === 'references') {
      const result = selected.at(-1);
      const sources = selected.slice(0, -1);
      const references = result?.references ?? [];
      if (content.variant !== 'image' || !result || panel.recipe?.id !== result.id
        || panel.references?.captions.length !== sources.length || references.length !== sources.length
        || sources.some((source, index) => source?.id !== references[index].id
          || source.original.sha256 !== references[index].originalSha256)) {
        throw new Error('Composition proof needs the exact ordered reference originals and their roles');
      }
    }
    if (panel.layout === 'cutout' && (selected.length !== 1 || !selected[0]?.alphaVerified)) throw new Error('Cinematic cutout needs verified alpha');
    if (panel.layout === 'series' && (
      content.variant !== 'image' || selected.length !== 3 ||
      !panel.recipe || !getImageEditorialPreset(content.modelSlug, panel.recipe.id)
    )) throw new Error('Cinematic image series needs three reviewed illustrations and a preset');
    if (panel.layout === 'poster' && (content.variant !== 'image' || selected.length !== 1)) {
      throw new Error('Cinematic poster needs one reviewed image');
    }
  }
  for (const placement of ['prompting', 'details']) {
    const placed = authoredPanels.filter(panel => panel.placement === placement);
    if (placed.length > 1 || (placed[0] && placed[0].assetIds.length !== 1)) throw new Error(`Cinematic ${placement} allows one dedicated visual`);
  }
  const assistantEntry = new URL(miloEntryHref(locale), 'https://maxvideoai.com');
  assistantEntry.pathname = content.variant === 'image' ? '/app/image' : '/app';
  assistantEntry.searchParams.set('engine', content.modelSlug);
  if (content.modelSlug === KLING_V45_ID) assistantEntry.searchParams.set('resolution', '480p');
  if (content.variant === 'video') assistantEntry.searchParams.set('mode', 't2v');
  const workspacePreview = content.specialty ? workspacePreviews.entries.find(entry => entry.modelSlug === content.modelSlug && entry.locale === locale) : undefined;
  const draftVisual = content.specialty?.kind === 'draft' && content.specialty.draftPreview && content.modelSlug === draftIllustration.modelSlug ? draftIllustration : undefined;
  if (content.specialty?.draftPreview && !draftVisual) throw new Error('Draft illustration needs an exact-model source');
  if (draftVisual && content.specialty?.draftPreview) {
    const angleIds = content.specialty.draftPreview.angles.map(angle => angle.id);
    if (new Set(angleIds).size !== 3 || !draftVisual.angles.every(angle => angleIds.includes(angle.id)) || !angleIds.includes(draftVisual.selectedAngleId)) throw new Error('Draft illustration needs matching localized camera angles');
  }
  if (content.specialty && !draftVisual && !workspacePreview) throw new Error('Missing exact-locale workspace preview');
  const previewFilm = getCinematicPreviewFilm(content.modelSlug, examples.cinematic.previewFilm);
  const createSettings = createCopy && getGalleryVideoPreset(content.modelSlug, createCopy.assetId);
  const createMetadata = createSettings ? [
    media?.modelLabel, `${createSettings.durationSec} s`, createSettings.resolution, createSettings.aspectRatio, createCopy?.dialogueLabel,
  ].filter(Boolean).join(' · ') : createAsset?.metadataLabel ?? '';
  const createFilm = previewFilm?.placement === 'create' ? { ...previewFilm, audio: true, preview: true }
    : createCopy && createAsset?.video ? { ...createCopy, id: createAsset.id, title: createAsset.title,
      video: createAsset.video.src, poster: createAsset.video.poster, audio: createAsset.video.audio,
      metadata: createMetadata, prompt: createAsset.prompt, creation: createAsset.videoCreation } : undefined;
  const breakdownCopy = examples.cinematic.createBreakdown;
  const reviewedCreate = activeReview?.create;
  let createBreakdown: CinematicPresentation['createBreakdown'];
  if (createFilm && breakdownCopy && reviewedCreate) {
    const originalSha256 = previewFilm?.placement === 'create' && createFilm.id === 'soft-capture'
      ? softCaptureOriginalSha256 : media?.publicProofs?.find(proof => proof.id === createFilm.id)?.clip.sha256;
    if (reviewedCreate.filmId !== createFilm.id || reviewedCreate.sourceSha256 !== originalSha256) {
      throw new Error('The reviewed Create stills must use the exact film original');
    }
    assertShotBreakdown(breakdownCopy, reviewedCreate.frames);
    createBreakdown = { copy: breakdownCopy, frames: reviewedCreate.frames };
  }
  const presentedMedia = media?.editorialReview ? { ...media, editorialReview: undefined } : media;
  return {
    locale, content, capabilities: buildCinematicCapabilities(content.capabilities, content.modelSlug, locale, publicGallery), workspacePreview, draftVisual,
    examples: { ...examples.cinematic, panels, gallery, createBreakdown: createBreakdown?.copy }, assets, hero, previewFilm, createFilm,
    heroDisplay: reviewedFilms?.heroDisplay ?? klingFilms?.heroDisplay,
    promptFilm: reviewedFilms?.promptFilm ?? seedanceFilms?.promptFilm ?? klingFilms?.promptFilm,
    heroBrandMark: illustration ? getPartnerByBrandId('magi')?.compactMark?.dark.src : undefined,
    inlineFilmIds: reviewedFilms?.inlineFilmIds ?? seedanceFilms?.inlineFilmIds ?? klingFilms?.inlineFilmIds,
    galleryPair: reviewedFilms?.galleryPair,
    createBreakdown, imageBriefs, imageGallery, media: presentedMedia, ui: { ...ui[locale], ...creationUi[locale] },
    assistantHref: assistantEntry.pathname + assistantEntry.search,
  };
}
