import type { LucideIcon } from 'lucide-react';
import {
  BadgeDollarSign,
  Bolt,
  Camera,
  Clock3,
  Film,
  Gauge,
  ImageIcon,
  Mic2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { LocalizedLinkHref } from '@/i18n/navigation';
import type { ModelGalleryCard } from '@/components/marketing/ModelsGallery';
import type { ModelsGalleryCompareHref } from '@/components/marketing/models-gallery/models-gallery-types';
import { buildCanonicalCompareSlug, getSuggestedOpponentSlugs, isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import { resolveExampleFamilyId } from '@/lib/model-families';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';

import { catalogFaq, catalogSelection, featuredMatches, featuredModels, isCatalogRefresh, launchPicks } from './catalog-selection';

const TOP_PICK_IDS = [
  'kling-v4-5-preview',
  'magi-2',
  'ltx-2-5-pro',
  'wan-3-prime',
  'flux-3-max',
  'happywan',
  'grok-imagine-video-1-5',
  'kling-v4',
  'seedance-2-5',
] as const;
const RECOMMENDED_IDS = [
  'kling-v4-5-preview',
  'seedance-2-6',
  'magi-2',
  'seedance-2-6-flash',
  'happywan',
  'kling-v4',
  'wan-3',
  'wan-3-prime',
  'ltx-2-5-fast',
  'ltx-2-5-pro',
  'grok-imagine-video-1-5',
  'flux-3-max',
  'flux-3',
  'flux-3-draft',
  'seedance-2-5',
  'seedance-2-0',
  'kling-3-pro',
  'veo-3-1',
  'ltx-2-3-fast',
  'luma-ray-3-2',
] as const;
const SEEDANCE_FAST_COMPARISON_SLUG = 'seedance-2-0-vs-seedance-2-0-fast';

export type ModelsCatalogDecisionBadge = {
  label: string;
  icon: LucideIcon;
};

export type ModelsCatalogTopPick = {
  id: string;
  label: string;
  reason: string;
  detail: string;
  score: number | null;
  scoreReviewLabel?: string | null;
  scoreReviewDisclosure?: string | null;
  launchReview?: ModelGalleryCard['launchReview'];
  icon: LucideIcon;
  href: LocalizedLinkHref;
};

export type ModelsCatalogUseCase = {
  id: string;
  title: string;
  subtitle: string;
  best: string;
  href: LocalizedLinkHref;
  icon: LucideIcon;
};

export type ModelsCatalogPricingLimitItem = {
  title: string;
  body: string;
  icon: LucideIcon;
};

export type ModelsCatalogPopularComparison = {
  label: string;
  href: ModelsGalleryCompareHref;
};

export type ModelsCatalogDecisionData = {
  badges: ModelsCatalogDecisionBadge[];
  topPicks: ModelsCatalogTopPick[];
  useCases: ModelsCatalogUseCase[];
  recommendedCards: ModelGalleryCard[];
  popularComparisons: ModelsCatalogPopularComparison[];
  pricingLimits: ModelsCatalogPricingLimitItem[];
  faqItems: Array<{ question: string; answer: string }>;
};

export type ModelsCatalogHeroCard = Pick<ModelGalleryCard, 'id' | 'label' | 'overallScore' | 'scoreReview' | 'launchReview' | 'href'>;

function cardMap<Card extends ModelsCatalogHeroCard>(cards: Card[]) {
  return new Map(cards.map((card) => [card.id, card]));
}

function pickCards(cards: ModelGalleryCard[], ids: readonly string[]) {
  const byId = cardMap(cards);
  return ids.map((id) => byId.get(id)).filter((card): card is ModelGalleryCard => Boolean(card));
}

export function buildModelCompareHref(left: string, right: string): ModelsGalleryCompareHref {
  const sorted = [left, right].sort();
  return {
    pathname: '/ai-video-engines/[slug]',
    params: { slug: `${sorted[0]}-vs-${sorted[1]}` },
    query: sorted[0] === left ? undefined : { order: left },
  };
}

export function buildDefaultModelCompareHref(modelSlug: string): ModelsGalleryCompareHref | null {
  if (['nano-banana', 'nano-banana-pro', 'nano-banana-2', 'gpt-image-2', 'gpt-image-2-5-flare', 'gpt-image-2-5-sunburst', 'seedream'].includes(modelSlug)) {
    return null;
  }
  const opponent = modelSlug === 'kling-v4' || modelSlug === 'kling-v4-5-preview'
    ? getSuggestedOpponentSlugs(modelSlug, 2).find(slug => isPublishedComparisonSlug(buildCanonicalCompareSlug(modelSlug, slug)))
    : modelSlug === 'flux-3-max' ? 'flux-3' : modelSlug === 'seedance-2-0' ? 'kling-3-pro' : 'seedance-2-0';
  if (!opponent) return null;
  if (!isPublishedComparisonSlug(buildCanonicalCompareSlug(modelSlug, opponent))) return null;
  return buildModelCompareHref(modelSlug, opponent);
}

export function buildModelExamplesHref(modelSlug: string): LocalizedLinkHref | null {
  const family = resolveExampleFamilyId(modelSlug);
  if (!family) return null;
  return { pathname: '/examples/[model]', params: { model: family } };
}

function textByLocale<T>(locale: AppLocale, values: Record<AppLocale | 'en', T>): T {
  return values[locale] ?? values.en;
}

function buildBadges(locale: AppLocale): ModelsCatalogDecisionBadge[] {
  const labels = textByLocale(locale, {
    en: ['Price before render', 'Pay-as-you-go', 'Updated specs', 'Video, image and audio'],
    fr: ['Prix avant rendu', "Paiement à l’usage", 'Caractéristiques à jour', 'Vidéo, image et audio'],
    es: ['Precio antes de renderizar', 'Pago por uso', 'Características actualizadas', 'Video, imagen y audio'],
  });
  return [
    { label: labels[0], icon: BadgeDollarSign },
    { label: labels[1], icon: Gauge },
    { label: labels[2], icon: ShieldCheck },
    { label: labels[3], icon: Sparkles },
  ];
}

function buildTopPickCopy(locale: AppLocale): Record<string, { reason: string; detail: string }> {
  return textByLocale(locale, {
    en: {
      'kling-v4-5-preview': { reason: '480p Draft to 1080p', detail: 'Try several takes up to 45 seconds and finish only your pick' },
      'seedance-2-6': { reason: 'Multi-shot video', detail: 'Direct up to 30 seconds in 4K with one prompt and your references' },
      'seedance-2-6-flash': { reason: 'Vertical openings', detail: 'Try two opening beats in 9:16 at up to 1080p' },
      'magi-2': { reason: 'Scenes with dialogue', detail: 'Up to 30 seconds in 1080p with sound' },
      'happywan': { reason: 'Longer scenes', detail: 'Up to 45 seconds in one generation' },
      'kling-v4': { reason: 'Multi-shot and reference controls', detail: 'Create 3–30 second sequences (720p, 1080p, 4K SDR) or edit an existing clip' },
      'flux-3-max': { reason: 'New: FLUX 3 Max', detail: '5–20 second videos with audio and frame control' },
      'ltx-2-5-pro': { reason: 'Create with LTX', detail: 'Production-focused LTX 2.5 generation' },
      'wan-3-prime': { reason: 'Create with Wan', detail: 'Premium Wan 3 generation' },
      'grok-imagine-video-1-5': { reason: 'Video with Grok', detail: 'Text, opening-image, and reference workflows' },
      'flux-3': { reason: 'Video with FLUX', detail: 'Standard-quality generation and video extension' },
      'seedance-2-5': { reason: 'Native Draft and editing', detail: 'Test a shot in 480p or extend an existing clip' },
      'seedance-2-0': { reason: 'Best native audio', detail: 'Native audio, lip sync, realistic motion' },
      'kling-3-pro': { reason: 'Best control', detail: 'Cinematic sequences and prompt control' },
      'veo-3-1': { reason: 'Best Google route', detail: 'Ad-ready prompts, references, and extend control' },
      'happy-horse-1-1': { reason: 'Best Alibaba audio route', detail: 'Text, image, and references with native audio' },
    },
    fr: {
      'kling-v4-5-preview': { reason: 'Du brouillon 480p au 1080p', detail: 'Testez plusieurs prises de 45 s maximum et finalisez celle que vous préférez' },
      'seedance-2-6': { reason: 'Vidéo en plusieurs plans', detail: 'Un prompt et vos références pour créer jusqu’à 30 s de vidéo en 4K' },
      'seedance-2-6-flash': { reason: 'Vidéo verticale', detail: 'Comparer deux débuts en 9:16 jusqu’en 1080p' },
      'magi-2': { reason: 'Scènes dialoguées', detail: 'Jusqu’à 30 secondes en 1080p avec son' },
      'happywan': { reason: 'Scènes plus longues', detail: 'Jusqu’à 45 secondes en une génération' },
      'kling-v4': { reason: 'Découpage et références', detail: 'Créez des séquences de 3 à 30 s (720p, 1080p, 4K SDR) ou retouchez une vidéo' },
      'flux-3-max': { reason: 'Nouveau : FLUX 3 Max', detail: 'Vidéos de 5 à 20 s avec audio et images de début/fin' },
      'ltx-2-5-pro': { reason: 'Pour les projets vidéo LTX', detail: 'Génération LTX 2.5 orientée production' },
      'wan-3-prime': { reason: 'Pour la vidéo avec Wan', detail: 'Génération premium Wan 3' },
      'grok-imagine-video-1-5': { reason: 'Vidéo avec Grok', detail: 'Texte, image d’ouverture et références' },
      'flux-3': { reason: 'Vidéo avec FLUX', detail: 'Génération standard et prolongation vidéo' },
      'seedance-2-5': { reason: 'Mode Draft et retouche', detail: 'Tester un plan en 480p ou prolonger une vidéo' },
      'seedance-2-0': { reason: 'Meilleur audio natif', detail: 'Audio natif, synchronisation labiale et mouvement réaliste' },
      'kling-3-pro': { reason: 'Contrôle de la scène', detail: 'Séquences de cinéma et suivi des instructions' },
      'veo-3-1': { reason: 'Vidéo avec Google', detail: 'Publicité, références et prolongation' },
      'happy-horse-1-1': { reason: 'Audio natif avec Alibaba', detail: 'Texte, image et références avec audio natif' },
    },
    es: {
      'kling-v4-5-preview': { reason: 'Del borrador en 480p al 1080p', detail: 'Prueba varias tomas de hasta 45 s y finaliza solo tu favorita' },
      'seedance-2-6': { reason: 'Video de varios planos', detail: 'Crea hasta 30 s de video en 4K con un prompt y tus referencias' },
      'seedance-2-6-flash': { reason: 'Video vertical', detail: 'Prueba dos inicios en 9:16 hasta 1080p' },
      'magi-2': { reason: 'Escenas con diálogo', detail: 'Hasta 30 segundos en 1080p con sonido' },
      'happywan': { reason: 'Escenas más largas', detail: 'Hasta 45 segundos en una sola generación' },
      'kling-v4': { reason: 'Planos y referencias', detail: 'Crea secuencias de 3 a 30 s (720p, 1080p, 4K SDR) o edita un video' },
      'flux-3-max': { reason: 'Nuevo: FLUX 3 Max', detail: 'Videos de 5 a 20 s con audio y control de fotogramas' },
      'ltx-2-5-pro': { reason: 'Video con LTX', detail: 'Generación LTX 2.5 orientada a producción' },
      'wan-3-prime': { reason: 'Video con Wan', detail: 'Generación premium Wan 3' },
      'grok-imagine-video-1-5': { reason: 'Video con Grok', detail: 'Texto, imagen inicial y referencias' },
      'flux-3': { reason: 'Video con FLUX', detail: 'Generación estándar y extensión de video' },
      'seedance-2-5': { reason: 'Modo Draft y edición', detail: 'Probar una toma en 480p o alargar un video' },
      'seedance-2-0': { reason: 'Mejor audio nativo', detail: 'Audio nativo, lip sync y movimiento realista' },
      'kling-3-pro': { reason: 'Mejor control', detail: 'Secuencias de cine y seguimiento del prompt' },
      'veo-3-1': { reason: 'Video con Google', detail: 'Anuncios, referencias y extensión' },
      'happy-horse-1-1': { reason: 'Audio nativo con Alibaba', detail: 'Texto, imagen y referencias con audio nativo' },
    },
  });
}

function buildUseCases(locale: AppLocale): ModelsCatalogUseCase[] {
  const copy = isCatalogRefresh() ? catalogSelection(locale).cases : textByLocale(locale, {
    en: [
      ['cinematic-video', 'Cinematic video', 'Film-like motion and scenes', 'Seedance 2.5'],
      ['native-audio', 'Native audio & lip sync', 'Dialogue and ambience', 'Seedance 2.0'],
      ['fast-drafts', 'Fast drafts', 'Quick iterations', 'Seedance 2.0 Fast'],
      ['image-to-video', 'Image-to-video', 'Bring images to life', 'Seedance 2.5'],
      ['product-ads', 'Product ads', 'Ad-ready clips and references', 'Seedance 2.5'],
      ['prompt-control', 'Prompt control', 'Strong adherence', 'Kling 3 Pro'],
      ['longest-duration', 'Longest duration', 'Longer clips and output limits', 'LTX 2.3 Fast'],
      ['best-value', 'Best value', 'Lower-cost iteration', 'LTX 2.3 Fast'],
    ],
    fr: [
      ['cinematic-video', 'Video cinematographique', 'Mouvement et scenes cine', 'Seedance 2.5'],
      ['native-audio', 'Audio natif & lip sync', 'Dialogue, ambiance et voix', 'Seedance 2.0'],
      ['fast-drafts', 'Drafts rapides', 'Iterations rapides', 'Seedance 2.0 Fast'],
      ['image-to-video', 'Image-to-video', 'Animer des images', 'Seedance 2.5'],
      ['product-ads', 'Pubs produit', 'Clips et references prets pour ads', 'Seedance 2.5'],
      ['prompt-control', 'Controle du prompt', 'Forte adherence', 'Kling 3 Pro'],
      ['longest-duration', 'Duree la plus longue', 'Clips plus longs et limites de sortie', 'LTX 2.3 Fast'],
      ['best-value', 'Meilleure valeur', 'Iteration moins chere', 'LTX 2.3 Fast'],
    ],
    es: [
      ['cinematic-video', 'Video cinematográfico', 'Movimiento y escenas de cine', 'Seedance 2.5'],
      ['native-audio', 'Audio nativo y sincronización labial', 'Diálogo, ambiente y voz', 'Seedance 2.0'],
      ['fast-drafts', 'Borradores rápidos', 'Pruebas rápidas', 'Seedance 2.0 Fast'],
      ['image-to-video', 'Imagen a video', 'Anima imágenes', 'Seedance 2.5'],
      ['product-ads', 'Anuncios de producto', 'Clips y referencias para anuncios', 'Seedance 2.5'],
      ['prompt-control', 'Control del prompt', 'Respeta las instrucciones', 'Kling 3 Pro'],
      ['longest-duration', 'Mayor duración', 'Clips más largos y límites de salida', 'LTX 2.3 Fast'],
      ['best-value', 'Mejor relación calidad-precio', 'Pruebas a menor costo', 'LTX 2.3 Fast'],
    ],
  });
  const hrefs: LocalizedLinkHref[] = [
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'cinematic-realism' } },
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'lipsync-dialogue' } },
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'fast-drafts' } },
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'image-to-video' } },
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'ads' } },
    { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'multi-shot-video' } },
    '#models-grid',
    isCatalogRefresh() ? '/pricing' : { pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'fast-drafts' } },
  ];
  const icons = [Film, Mic2, Bolt, ImageIcon, Camera, SlidersHorizontal, Clock3, Gauge];
  return copy.map(([id, title, subtitle, best], index) => ({
    id,
    title,
    subtitle,
    best,
    href: hrefs[index],
    icon: icons[index] ?? Camera,
  }));
}

function buildPricingLimits(locale: AppLocale): ModelsCatalogPricingLimitItem[] {
  const copy = textByLocale(locale, {
    en: [
      ['Pricing', 'Compare per-second video pricing and per-image still pricing before rendering.'],
      ['Duration', 'Check max video length before choosing a model for drafts or production clips.'],
      ['Output quality', 'Compare 720p, 1080p, 4K, audio, input modes, and model-specific limits.'],
    ],
    fr: [
      ['Prix', 'Comparez les prix video a la seconde et image par image avant le rendu.'],
      ['Duree', 'Verifiez la duree video maximale avant les drafts ou clips de production.'],
      ['Qualite de sortie', 'Comparez 720p, 1080p, 4K, audio, modes d entree et limites par modele.'],
    ],
    es: [
      ['Precio', 'Compara el costo por segundo de video y por imagen antes de generar.'],
      ['Duración', 'Revisa la duración máxima antes de elegir un modelo para borradores o producción.'],
      ['Calidad de salida', 'Compara 720p, 1080p, 4K, audio, modos de entrada y límites por modelo.'],
    ],
  });
  const icons = [BadgeDollarSign, Clock3, Trophy];
  return copy.map(([title, body], index) => ({ title, body, icon: icons[index] ?? Sparkles }));
}

function buildDecisionFaqItems(locale: AppLocale): Array<{ question: string; answer: string }> {
  return textByLocale(locale, {
    en: [
      {
        question: 'Which AI video model should I start with?',
        answer:
          'Use Seedance 2.5 to test framing in Draft or edit an existing video. Try Seedance 2.0 for a 4K scene, Kling 3 Pro for shot controls or LTX 2.3 Fast for quick variations.',
      },
      {
        question: 'Which models support native audio or lip sync?',
        answer:
          'Seedance, Kling, Veo, Sora, LTX, Wan, and other models may support audio or lip sync depending on the exact version. Check each model card for Audio, Lip sync, T2V, I2V, V2V, and First/Last support.',
      },
      {
        question: 'How is AI video pricing calculated?',
        answer:
          'Most video models are priced per second of generated output. Image models are usually priced per image or by output size. Open each model page for exact pricing and limits.',
      },
      {
        question: 'What is the maximum duration for AI video models?',
        answer:
          'Max duration varies by model. Some models are limited to 8-15 seconds, while others support longer clips. Use the duration filter or compare cards to find the right model.',
      },
      {
        question: 'Where can I find prompt examples?',
        answer:
          'Use the examples pages for model-specific prompts and outputs, including LTX, Kling, Seedance, Veo, Wan, Sora, and Pika examples.',
      },
      {
        question: 'What is the difference between video models and image models?',
        answer:
          'Video models generate motion clips from text, images, video references or first/last frames. Image models generate still images, edits, product visuals, and references that can be used before animation.',
      },
    ],
    fr: [
      {
        question: 'Par quel modele video IA commencer ?',
        answer:
          'Essayez Seedance 2.5 pour vérifier un cadrage en mode Draft ou retoucher une vidéo. Seedance 2.0 permet de créer une scène en 4K, Kling 3 Pro de diriger chaque plan et LTX 2.3 Fast de tester des variantes.',
      },
      {
        question: 'Quels modeles supportent l audio natif ou le lip sync ?',
        answer:
          'Seedance, Kling, Veo, Sora, LTX et d autres modeles peuvent supporter audio ou lip sync selon la version exacte. Verifiez Audio, Lip sync, T2V, I2V, V2V et First/Last sur chaque carte.',
      },
      {
        question: 'Comment le prix video IA est-il calcule ?',
        answer:
          'La plupart des modeles video sont factures a la seconde generee. Les modeles image sont plutot factures par image ou taille de sortie. Ouvrez chaque page modele pour le prix exact.',
      },
      {
        question: 'Quelle est la duree maximale des modeles video IA ?',
        answer:
          'La duree maximale varie selon le modele. Certains sont limites a 8-15 secondes, tandis que d autres supportent des clips plus longs. Utilisez le filtre duree ou les comparaisons.',
      },
      {
        question: 'Ou trouver des exemples de prompts ?',
        answer:
          'Utilisez les pages exemples pour voir des prompts et sorties par modele, dont LTX, Kling, Seedance, Veo, Wan et Sora.',
      },
      {
        question: 'Quelle difference entre modeles video et modeles image ?',
        answer:
          'Les modeles video generent des clips depuis texte, images, references video ou premieres/dernieres images. Les modeles image generent des visuels fixes, editions et references avant animation.',
      },
    ],
    es: [
      {
        question: '¿Con qué modelo de video con IA debería empezar?',
        answer:
          'Usa Seedance 2.5 para probar el encuadre en modo Draft o editar un video. Prueba Seedance 2.0 para escenas en 4K, Kling 3 Pro para dirigir cada toma o LTX 2.3 Fast para crear variantes rápidas.',
      },
      {
        question: '¿Qué modelos ofrecen audio nativo o sincronización labial?',
        answer:
          'Seedance, Kling, Veo, Sora, LTX y otros modelos ofrecen audio o sincronización labial según la versión. Revisa Audio, Lip sync, T2V, I2V, V2V y First/Last en cada tarjeta.',
      },
      {
        question: '¿Cómo se calcula el precio de un video con IA?',
        answer:
          'La mayoría de los modelos de video se cobran por segundo generado. Los modelos de imagen suelen cobrarse por imagen o tamaño de salida. Consulta la página de cada modelo para ver el precio y los límites exactos.',
      },
      {
        question: '¿Cuánto puede durar un video generado con IA?',
        answer:
          'La duración máxima varía según el modelo. Algunos modelos están limitados a 8-15 segundos, mientras que otros admiten clips más largos. Usa el filtro de duración o las comparaciones.',
      },
      {
        question: '¿Dónde encuentro ejemplos de prompts?',
        answer:
          'En las páginas de ejemplos puedes ver los prompts y los resultados de cada modelo, incluidos LTX, Kling, Seedance, Veo, Wan y Sora.',
      },
      {
        question: '¿Qué diferencia hay entre los modelos de video y los de imagen?',
        answer:
          'Los modelos de video generan clips a partir de texto, imágenes, videos de referencia o fotogramas iniciales y finales. Los de imagen permiten crear y editar imágenes fijas, fotos de productos y referencias para animarlas después.',
      },
    ],
  });
}

export function buildModelsCatalogDecisionData({
  activeLocale,
  cards,
}: {
  activeLocale: AppLocale;
  cards: ModelGalleryCard[];
}): ModelsCatalogDecisionData {
  const byId = cardMap(cards);
  const comparisonCandidates = [
    ['Kling 4.0 vs Kling 4.5 Preview', 'kling-v4', 'kling-v4-5-preview'],
    ['Kling 4.5 Preview vs Seedance 2.6', 'kling-v4-5-preview', 'seedance-2-6'],
    ...(isCatalogRefresh() ? featuredMatches : []),
    ['Kling 4.0 vs Kling 3.0 Omni Pro', 'kling-v4', 'kling-o3-pro'],
    ['FLUX 3 Max vs FLUX 3', 'flux-3-max', 'flux-3'],
    ['Seedance 2.0 vs Kling 3 Pro', 'seedance-2-0', 'kling-3-pro'],
    ['Seedance 2.0 vs Seedance 2.0 Fast', 'seedance-2-0', 'seedance-2-0-fast', SEEDANCE_FAST_COMPARISON_SLUG],
    ['Kling 3 Pro vs Veo 3.1', 'kling-3-pro', 'veo-3-1'],
    ['Happy Horse 1.1 vs Seedance 2.0', 'happy-horse-1-1', 'seedance-2-0'],
    ['Happy Horse 1.1 vs Veo 3.1', 'happy-horse-1-1', 'veo-3-1'],
    ['Veo 3.1 Fast vs Veo 3.1 Lite', 'veo-3-1-fast', 'veo-3-1-lite'],
  ] as const;

  return {
    ...buildModelsCatalogHeroData({ activeLocale, cards }),
    recommendedCards: pickCards(cards, isCatalogRefresh() ? Array.from(new Set([...featuredModels, ...RECOMMENDED_IDS])) : RECOMMENDED_IDS),
    popularComparisons: comparisonCandidates.flatMap(([label, left, right, authoredSlug]) => (
      byId.has(left) && byId.has(right) && isPublishedComparisonSlug(authoredSlug ?? buildCanonicalCompareSlug(left, right))
        ? [{ label, href: buildModelCompareHref(left, right) }]
        : []
    )),
    pricingLimits: buildPricingLimits(activeLocale),
    faqItems: isCatalogRefresh() ? catalogFaq(activeLocale) : buildDecisionFaqItems(activeLocale),
  };
}

/** Complete hero recommendations depend on identity and scores, never price ranges. */
export function buildModelsCatalogHeroData({ activeLocale, cards }: {
  activeLocale: AppLocale;
  cards: ModelsCatalogHeroCard[];
}): Pick<ModelsCatalogDecisionData, 'badges' | 'topPicks' | 'useCases'> {
  const byId = cardMap(cards);
  const topPickCopy: ReturnType<typeof buildTopPickCopy> = { ...buildTopPickCopy(activeLocale), ...(isCatalogRefresh() ? catalogSelection(activeLocale).picks : {}) };
  // Keep the 2.5 reference workflow visible next to the new action and vertical examples.
  const launching = byId.has('seedance-2-6') || byId.has('seedance-2-6-flash');
  const spotlight = isCatalogRefresh() ? featuredModels : launching ? launchPicks : [];
  const shortlist = Array.from(new Set([...spotlight, ...TOP_PICK_IDS]));
  const topPickIcons = [Sparkles, Trophy, Camera, Film, Sparkles, Mic2, SlidersHorizontal, Bolt, Gauge] as const;
  return {
    badges: buildBadges(activeLocale),
    topPicks: shortlist.filter(id => byId.has(id)).slice(0, 5).map((id, index): ModelsCatalogTopPick => {
      const card = byId.get(id)!;
      return {
        id,
        label: card.label,
        reason: topPickCopy[id].reason,
        detail: topPickCopy[id].detail,
        score: card.overallScore ?? null,
        scoreReviewLabel: card.scoreReview ? getBenchmarkScoreReviewCopy(activeLocale).label : null,
        scoreReviewDisclosure: card.scoreReview?.disclosure[activeLocale] ?? null,
        launchReview: card.launchReview,
        icon: topPickIcons[index] ?? Trophy,
        href: card.href,
      };
    }),
    useCases: buildUseCases(activeLocale),
  };
}
