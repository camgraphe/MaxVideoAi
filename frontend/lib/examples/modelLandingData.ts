import type { AppLocale } from '@/i18n/locales';
import { MODEL_FAMILIES, type ModelFamilyDefinition } from '@/config/model-families';
import { normalizeFamilyExamplesPageConfig } from '@/config/model-publication';
import { isRuntimeModelPublicCurrent, listRuntimeModels, type RuntimeModelEntry } from '@/config/model-runtime';
import { EN_KLING_V45_ADDITION, EN_KLING_V4_ADDITION, EN_KLING_V4_FLASH_ADDITION, EN_SEEDANCE_26, EN_SEEDANCE_FLASH_ADDITION, EN_MODEL_DATA } from '@/lib/examples/modelLandingData.en';
import { ES_KLING_V45_ADDITION, ES_KLING_V4_ADDITION, ES_KLING_V4_FLASH_ADDITION, ES_SEEDANCE_26, ES_SEEDANCE_FLASH_ADDITION, ES_MODEL_DATA } from '@/lib/examples/modelLandingData.es';
import { FR_KLING_V45_ADDITION, FR_KLING_V4_ADDITION, FR_KLING_V4_FLASH_ADDITION, FR_SEEDANCE_26, FR_SEEDANCE_FLASH_ADDITION, FR_MODEL_DATA } from '@/lib/examples/modelLandingData.fr';
import type { CanonicalExampleModelSlug, LocalizedModelDescriptor } from '@/lib/examples/modelLandingTypes';

export function getLocalizedModelData(
  locale: AppLocale,
  families: readonly ModelFamilyDefinition[] = MODEL_FAMILIES,
  models: readonly RuntimeModelEntry[] = listRuntimeModels(),
): Partial<Record<CanonicalExampleModelSlug, LocalizedModelDescriptor>> {
  const localizedData = locale === 'fr' ? FR_MODEL_DATA : locale === 'es' ? ES_MODEL_DATA : EN_MODEL_DATA;
  const data = { ...localizedData };
  const seedance = data.seedance;
  const seedanceExamples = normalizeFamilyExamplesPageConfig(families.find((family) => family.id === 'seedance')?.examplesPage);
  const includesSeedance = (id: string) => {
    const model = models.find((entry) => entry.id === id);
    return seedanceExamples.stage !== 'hidden' && isRuntimeModelPublicCurrent(model) &&
      model?.publication.examples.published && model.publication.examples.includeInFamilyCopy &&
      seedanceExamples.publishedModelSlugs.includes(model.slug);
  };
  const flash25 = includesSeedance('seedance-2-5-flash');
  const standard26 = includesSeedance('seedance-2-6');
  const flash26 = includesSeedance('seedance-2-6-flash');
  if (seedance && (flash25 || standard26 || flash26)) {
    const previous = locale === 'fr' ? FR_SEEDANCE_FLASH_ADDITION : locale === 'es' ? ES_SEEDANCE_FLASH_ADDITION : EN_SEEDANCE_FLASH_ADDITION;
    const current = locale === 'fr' ? FR_SEEDANCE_26 : locale === 'es' ? ES_SEEDANCE_26 : EN_SEEDANCE_26;
    const has26 = standard26 || flash26;
    data.seedance = {
      ...seedance,
      summary: [
        standard26 && current.standard,
        flash26 && current.flash,
        seedance.summary,
        flash25 && (has26 ? current.flash25Summary : previous.summary),
      ].filter(Boolean).join(' '),
      promptPatterns: [has26 && current.promptPatterns, seedance.promptPatterns, !has26 && flash25 && previous.promptPatterns]
        .filter(Boolean).join(' '),
      strengthsLimits: [
        has26 ? current.strengthsLimits : seedance.strengthsLimits,
        flash25 && (has26 ? current.flash25Limits : previous.strengthsLimits),
      ].filter(Boolean).join(' '),
      faq: [...(has26 ? current.faq : seedance.faq), ...(flash25 ? previous.faq : [])],
    };
  }
  const kling = data.kling;
  const examples = normalizeFamilyExamplesPageConfig(families.find((family) => family.id === 'kling')?.examplesPage);
  if (!kling || examples.stage === 'hidden') return data;
  const includesKling = (id: string) => {
    const model = models.find((entry) => entry.id === id);
    return isRuntimeModelPublicCurrent(model) && model?.publication.examples.published &&
      model.publication.examples.includeInFamilyCopy && examples.publishedModelSlugs.includes(model.slug);
  };
  const preview = includesKling('kling-v4-5-preview')
    ? { en: EN_KLING_V45_ADDITION, fr: FR_KLING_V45_ADDITION, es: ES_KLING_V45_ADDITION }[locale]
    : undefined;
  const additions = [
    { id: 'kling-v4', copy: locale === 'fr' ? FR_KLING_V4_ADDITION : locale === 'es' ? ES_KLING_V4_ADDITION : EN_KLING_V4_ADDITION },
    { id: 'kling-v4-flash', copy: locale === 'fr' ? FR_KLING_V4_FLASH_ADDITION : locale === 'es' ? ES_KLING_V4_FLASH_ADDITION : EN_KLING_V4_FLASH_ADDITION },
  ].filter(({ id }) => includesKling(id)).map(({ copy }) => copy);
  if (!preview && !additions.length) return data;
  return {
    ...data,
    kling: {
      ...kling,
      summary: [preview?.summary, ...additions.map((addition) => addition.summary), kling.summary].filter(Boolean).join(' '),
      promptPatterns: [preview?.promptPatterns, kling.promptPatterns, ...additions.map((addition) => addition.promptPatterns)].filter(Boolean).join(' '),
      strengthsLimits: [preview?.strengthsLimits, kling.strengthsLimits, ...additions.map((addition) => addition.strengthsLimits)].filter(Boolean).join(' '),
      pricingNotes: [preview?.pricingNotes, kling.pricingNotes].filter(Boolean).join(' '),
      faq: [...(preview?.faq ?? []), ...kling.faq, ...additions.flatMap((addition) => addition.faq)],
    },
  };
}
