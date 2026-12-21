import type { AppLocale } from '@/i18n/locales';
import { formatEngineName } from './compare-page-engine-formatting';
import { isEngineGeneratable } from './compare-page-pricing';
import type { CompareSpecValues, EngineCatalogEntry } from './compare-page-types';

export function compareGenerationNotice(locale: AppLocale, left: EngineCatalogEntry, right: EngineCatalogEntry) {
  const a = formatEngineName(left);
  const b = formatEngineName(right);
  if (left.surfaces?.app?.enabled === false && right.surfaces?.app?.enabled === false) {
    return {
      en: `This comparison covers earlier releases. Neither ${a} nor ${b} is available for new generations on MaxVideoAI.`,
      fr: `Ce comparatif porte sur deux anciennes versions. Ni ${a} ni ${b} ne sont disponibles pour de nouvelles générations sur MaxVideoAI.`,
      es: `Esta comparativa cubre dos versiones anteriores. Ni ${a} ni ${b} están disponibles para nuevas generaciones en MaxVideoAI.`,
    }[locale];
  }
  if (![left, right].every(isEngineGeneratable)) {
    const [available, unavailable] = isEngineGeneratable(left) ? [left, right] : [right, left];
    if (!isEngineGeneratable(available) || unavailable.surfaces?.app?.enabled !== false) return;
    const current = formatEngineName(available);
    const previous = formatEngineName(unavailable);
    return {
      en: `For a new video on MaxVideoAI, use ${current}. You can still compare ${previous} here, but it is unavailable for new generations.`,
      fr: `Pour une nouvelle vidéo sur MaxVideoAI, choisissez ${current}. Vous pouvez toujours comparer ${previous} ici, mais il n’est plus disponible pour les nouvelles générations.`,
      es: `Para crear un vídeo en MaxVideoAI, elige ${current}. Puedes seguir comparando ${previous} aquí, aunque ya no está disponible para nuevas generaciones.`,
    }[locale];
  }
}

// Only compare like-for-like generation modes. Edits and extensions can have
// different limits, and a model's overall maximum may belong to another mode.
export function compareDecision(
  locale: AppLocale, left: EngineCatalogEntry, right: EngineCatalogEntry,
  leftSpecs: CompareSpecValues, rightSpecs: CompareSpecValues,
): string | undefined {
  const a = formatEngineName(left);
  const b = formatEngineName(right);
  if (![left, right].every(isEngineGeneratable)) return compareGenerationNotice(locale, left, right);
  for (const mode of ['t2v', 'i2v'] as const) {
    const limit = (spec: CompareSpecValues) => Math.max(...(spec.generationDurations?.find(row => row.mode === mode)?.seconds ?? []));
    const x = limit(leftSpecs);
    const y = limit(rightSpecs);
    if (![x, y].every(n => Number.isFinite(n) && n > 0) || x === y) continue;
    const text = mode === 't2v';
    return {
      en: `For a new clip from ${text ? 'text' : 'an image'} on MaxVideoAI, ${a} supports up to ${x} s and ${b} up to ${y} s. Available durations depend on resolution.`,
      fr: `Sur MaxVideoAI, pour un nouveau plan à partir ${text ? 'd’un texte' : 'd’une image'}, ${a} va jusqu’à ${x} s et ${b} jusqu’à ${y} s. La durée dépend de la résolution.`,
      es: `En MaxVideoAI, un clip nuevo a partir de ${text ? 'texto' : 'una imagen'} puede durar hasta ${x} s con ${a} y hasta ${y} s con ${b}. La duración depende de la resolución.`,
    }[locale];
  }

  const modesA = left.engine?.modes;
  const modesB = right.engine?.modes;
  if (!modesA?.length || !modesB?.length) return;
  const workflows = [
    { mode: 'extend', en: 'extend an existing clip', fr: 'prolonger un plan existant', es: 'extender un clip existente' },
    { mode: 'reframe', en: 'reframe a video', fr: 'recadrer une vidéo', es: 'reencuadrar un video' },
  ];
  for (const workflow of workflows) {
    if (modesA.includes(workflow.mode) === modesB.includes(workflow.mode)) continue;
    const [yes, no] = modesA.includes(workflow.mode) ? [a, b] : [b, a];
    return {
      en: `To ${workflow.en} on MaxVideoAI, choose ${yes}. ${no} does not offer a dedicated mode for this task.`,
      fr: `Pour ${workflow.fr} sur MaxVideoAI, choisissez ${yes}. ${no} ne propose pas de mode dédié à cet usage.`,
      es: `Para ${workflow.es} en MaxVideoAI, elige ${yes}. ${no} no ofrece un modo específico para esa tarea.`,
    }[locale];
  }
  const x = leftSpecs.maxResolution;
  const y = rightSpecs.maxResolution;
  if (x !== y && [x, y].every(value => /^(?:[0-9]+p|[24]K)$/.test(value))) {
    return {
      en: `On MaxVideoAI, ${a} outputs up to ${x} and ${b} up to ${y}. Check the available durations for the resolution you plan to use.`,
      fr: `Sur MaxVideoAI, ${a} monte jusqu’en ${x} et ${b} jusqu’en ${y}. Vérifiez les durées disponibles pour la résolution de votre projet.`,
      es: `En MaxVideoAI, ${a} llega hasta ${x} y ${b} hasta ${y}. Consulta las duraciones disponibles para la resolución de tu proyecto.`,
    }[locale];
  }
  return undefined;
}
