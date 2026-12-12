import type { AppLocale } from '@/i18n/locales';
import { getModelFamilyDefinition } from '@/config/model-families';
import { getLocalizedModelData } from '@/lib/examples/modelLandingData';
import { getExampleFamilyIds, getExampleFamilyVariantLabels } from '@/lib/model-families';
import type {
  CanonicalExampleModelSlug,
  ExampleModelLanding,
  LocalizedModelDescriptor,
} from '@/lib/examples/modelLandingTypes';

export { getHubExamplesFaq } from '@/lib/examples/modelLandingFaq';
export type { ExampleFaqItem, ExampleModelLanding, ExampleSectionItem } from '@/lib/examples/modelLandingTypes';

export function getCanonicalExampleModelSlugs(): CanonicalExampleModelSlug[] {
  return getExampleFamilyIds();
}

export function getExampleModelLabel(_locale: AppLocale, slug: string): string | null {
  const normalized = slug.trim().toLowerCase() as CanonicalExampleModelSlug;
  return getModelFamilyDefinition(normalized)?.label ?? null;
}

function formatLocalizedList(locale: AppLocale, items: string[]): string {
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  const conjunction = locale === 'fr' ? 'et' : locale === 'es' ? 'y' : 'and';
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, ${conjunction} ${items[items.length - 1]}`;
}

function buildGenericLocalizedModelData(
  locale: AppLocale,
  label: string,
  variantsSentence: string
): LocalizedModelDescriptor {
  if (locale === 'fr') return {
    subtitle: `Exemples de vidéos ${label}, prompts, réglages et estimations de prix.`,
    intro: `${variantsSentence} Comparez le mouvement de caméra, la durée du plan et les détails qui restent nets. Ouvrez la fiche d’une vidéo ${label} pour retrouver le prompt, les réglages et le tarif actuel estimé, lorsqu’ils sont disponibles.`,
    promptPatterns: `Pour reprendre une scène ${label}, commencez par décrire une action et un mouvement de caméra. Gardez le même sujet et testez ensuite le même plan avec la caméra fixe.`,
    strengthsLimits: 'Regardez le début et la fin du plan. Le sujet garde-t-il sa forme ? Le mouvement correspond-il au prompt ? La fiche du modèle précise les fichiers acceptés, les résolutions et les durées possibles.',
    pricingNotes: `Le tarif actuel estimé dépend du modèle ${label}, du mode, de la durée et de la résolution. Comparez le même plan à réglages identiques, puis vérifiez le prix dans l’application avant de lancer la génération.`,
    faq: [
      {
        question: `Où trouver un exemple de prompt pour ${label} ?`,
        answer: 'Ouvrez une vidéo proche du plan recherché. Si le créateur a partagé son prompt, reprenez-le en changeant uniquement le sujet ou le mouvement de caméra.',
      },
      {
        question: `Les modèles ${label} acceptent-ils tous les mêmes fichiers ?`,
        answer: 'Les entrées varient selon la version et le mode. Vérifiez si le modèle accepte du texte, une image de départ ou une vidéo de référence avant de préparer vos fichiers.',
      },
      {
        question: `Comment choisir un modèle ${label} ?`,
        answer: 'Choisissez des exemples qui partent du même type de contenu que le vôtre. Vérifiez les durées et les résolutions sur la fiche du modèle, puis comparez les prix pour ces réglages.',
      },
    ],
  };

  if (locale === 'es') return {
    subtitle: `Ejemplos de videos de ${label} con prompts, ajustes y precios estimados.`,
    intro: `${variantsSentence} Compara el movimiento de la cámara, la duración de la toma y los detalles que se mantienen en foco. Abre un video de ${label} para ver el prompt, los ajustes y el precio actual estimado cuando estén disponibles.`,
    promptPatterns: `Para adaptar un prompt de ${label}, empieza con una acción y un movimiento de cámara. Mantén al mismo sujeto y repite la toma con la cámara fija.`,
    strengthsLimits: 'Compara el inicio y el final de la toma. ¿El sujeto conserva su forma? ¿Se mueve como indica el prompt? Consulta la ficha del modelo para ver los archivos compatibles, las resoluciones y las duraciones.',
    pricingNotes: `El precio actual estimado depende del modelo de ${label}, el modo, la duración y la resolución. Compara la misma toma con los mismos ajustes y revisa el precio en la app antes de generar.`,
    faq: [
      {
        question: `¿Dónde encuentro un prompt para probar ${label}?`,
        answer: 'Abre un video parecido a la toma que buscas. Si el creador compartió el prompt, úsalo como punto de partida y cambia solo el sujeto o el movimiento de cámara.',
      },
      {
        question: `¿Todos los modelos de ${label} admiten los mismos archivos?`,
        answer: 'Los tipos de entrada varían según la versión y el modo. Antes de preparar tus archivos, revisa si el modelo admite texto, una imagen inicial o un video de referencia.',
      },
      {
        question: `¿Cómo elijo un modelo de ${label}?`,
        answer: 'Busca ejemplos que usen el mismo tipo de entrada que tú. Consulta las duraciones y resoluciones en la ficha del modelo y compara los precios con esos ajustes.',
      },
    ],
  };

  return {
    subtitle: `${label} video examples with prompts, settings and price estimates.`,
    intro: `${variantsSentence} Compare how the camera moves, how long the shot lasts and which details stay in focus. Open a ${label} video to see its prompt, settings and current price estimate when available.`,
    promptPatterns: `Start your ${label} prompt with one action and one camera move. Keep the subject the same and try a second take with the camera locked off.`,
    strengthsLimits: 'Watch the start and end of a shot. Does the subject keep its shape? Does it move as the prompt describes? Check the model page for supported inputs, resolutions and durations.',
    pricingNotes: `The current price estimate depends on the ${label} model, mode, duration and resolution. Compare the same shot with the same settings, then check the price in the app before generating.`,
    faq: [
      {
        question: `Where can I find a ${label} prompt to try?`,
        answer: 'Open a video that matches the shot you want. If the creator shared a prompt, start with their wording and change just the subject or camera move.',
      },
      {
        question: `Do all ${label} models accept the same inputs?`,
        answer: 'Input types vary by version and mode. Check whether the model accepts text, a starting image or a reference clip before preparing your files.',
      },
      {
        question: `How do I choose a ${label} model?`,
        answer: 'Start with examples that use the same type of input as yours. Check the duration and resolution on the model page, then compare prices for those settings.',
      },
    ],
  };
}

export function getExampleModelLanding(locale: AppLocale, slug: string): ExampleModelLanding | null {
  const normalized = slug.trim().toLowerCase() as CanonicalExampleModelSlug;
  const family = getModelFamilyDefinition(normalized);
  if (!family) return null;

  const label = family.label;
  const variants = getExampleFamilyVariantLabels(normalized);
  const variantsList = formatLocalizedList(locale, variants);
  const variantsSentence =
    variantsList.length > 0
      ? locale === 'fr'
        ? `Cette page regroupe ${variantsList}.`
        : locale === 'es'
          ? `Esta página reúne ${variantsList}.`
          : `This page includes ${variantsList}.`
      : locale === 'fr'
        ? `Cette page regroupe plusieurs modèles ${label}.`
        : locale === 'es'
          ? `Esta página reúne varios modelos de ${label}.`
          : `This page includes multiple ${label} models.`;
  const localized = getLocalizedModelData(locale)[normalized] ?? buildGenericLocalizedModelData(locale, label, variantsSentence);
  const metaTitle =
    localized.metaTitle ??
    (locale === 'fr'
      ? `Exemples vidéo IA ${label} (prompts + réglages) | MaxVideoAI`
      : locale === 'es'
        ? `Ejemplos de video con IA de ${label} (prompts + ajustes) | MaxVideoAI`
        : `${label} AI Video Examples (Prompts + Settings) | MaxVideoAI`);
  const sectionPromptTitle =
    locale === 'fr'
      ? `Rédiger un prompt pour ${label}`
      : locale === 'es'
        ? `Cómo escribir un prompt para ${label}`
        : `How to write a ${label} prompt`;
  const sectionLimitsTitle =
    locale === 'fr'
      ? 'Forces et limites par modèle'
      : locale === 'es'
        ? 'Fortalezas y límites por modelo'
        : 'Strengths and limits by model';
  const sectionPricingTitle =
    locale === 'fr'
      ? 'Estimer le coût de votre vidéo'
      : locale === 'es'
        ? 'Cuánto costaría tu video'
        : 'What affects the price?';

  return {
    slug: normalized,
    label,
    cover: family.cover && localized.coverAlt
      ? { ...family.cover, alt: localized.coverAlt }
      : undefined,
    metaTitle,
    metaDescription:
      localized.metaDescription ??
      (locale === 'fr'
        ? `Exemples vidéo IA ${label} avec prompts, réglages et tarifs actuels estimés sur les fiches disponibles. ${variantsSentence}`
        : locale === 'es'
          ? `Ejemplos de video con IA de ${label} con prompts, ajustes y precios actuales estimados en las fichas disponibles. ${variantsSentence}`
          : `${label} examples with prompts, settings, and current price estimates on available detail pages. ${variantsSentence}`),
    heroTitle:
      localized.heroTitle ??
      (locale === 'fr' ? `Exemples ${label}` : locale === 'es' ? `Ejemplos de ${label}` : `${label} Examples`),
    heroSubtitle: localized.subtitle,
    heroLink: localized.heroLink,
    guideTitle: localized.guideTitle,
    intro: localized.intro,
    summary: localized.summary,
    sections: [
      {
        title: localized.sectionTitles?.[0] ?? sectionPromptTitle,
        body: localized.promptPatterns,
      },
      {
        title: localized.sectionTitles?.[1] ?? sectionLimitsTitle,
        body: localized.strengthsLimits,
      },
      {
        title: localized.sectionTitles?.[2] ?? sectionPricingTitle,
        body: localized.pricingNotes,
      },
    ],
    faqTitle:
      locale === 'fr'
        ? `Questions sur ${label}`
        : locale === 'es'
          ? `Preguntas sobre ${label}`
          : `Questions about ${label}`,
    faqItems: localized.faq,
  };
}
