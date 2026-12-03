import { creatorCreditGenerationEligible } from '@/lib/creator-credit-engines';
import type { EngineCaps, EngineInputField } from '@/types/engines';

export function creatorWorkspaceEngines(engines: EngineCaps[]): EngineCaps[] {
  return engines.flatMap(engine => {
    const eligible = (resolution: string) => creatorCreditGenerationEligible(engine.id, resolution);
    const resolutions = engine.resolutions.filter(eligible);
    if (!resolutions.length || engine.availability === 'paused' || engine.availability === 'waitlist') return [];

    const modeCaps = engine.modeCaps && { ...engine.modeCaps };
    const modes = engine.modes.filter(mode => {
      const caps = modeCaps?.[mode];
      if (!modeCaps || !caps?.resolution) return true;
      const allowed = caps.resolution.filter(r => resolutions.some(value => value === r));
      if (!allowed.length) {
        delete modeCaps[mode];
        return false;
      }
      modeCaps[mode] = { ...caps, resolution: allowed };
      return true;
    });
    if (!modes.length) return [];

    const filterField = (field: EngineInputField): EngineInputField => {
      if (field.id !== 'resolution') return field;
      const values = (field.values ?? resolutions).filter(r => resolutions.some(value => value === r));
      return { ...field, values, default: values.find(value => value === field.default) ?? values[0] };
    };
    const schema = engine.inputSchema;
    return [{
      ...engine, resolutions, modes, modeCaps, upscale4k: false,
      inputSchema: schema && { ...schema, required: schema.required?.map(filterField), optional: schema.optional?.map(filterField) },
    }];
  });
}

export function creatorWorkspaceScope(scope: string, creatorMode = false): string {
  return creatorMode ? `creator:${scope}` : scope;
}

export function creatorWorkspaceHref(href: string, creatorMode: boolean): string {
  if (!creatorMode) return href;
  const url = new URL(href, 'https://workspace.invalid');
  if (url.origin !== 'https://workspace.invalid' || url.pathname !== '/app') return href;
  url.searchParams.set('creator', '1');
  return `${url.pathname}${url.search}${url.hash}`;
}

export const creatorWorkspaceCopy = {
  en: { title: 'Creator mode', funding: 'Video generation uses only your creator credits.', exit: 'Exit creator mode', empty: 'No eligible models are available right now.' },
  fr: { title: 'Mode créateur', funding: 'Vos générations vidéo utilisent uniquement vos crédits créateurs.', exit: 'Quitter le mode créateur', empty: 'Aucun modèle éligible n’est disponible pour le moment.' },
  es: { title: 'Modo creador', funding: 'Las generaciones de vídeo solo utilizan tus créditos de creador.', exit: 'Salir del modo creador', empty: 'Ningún modelo elegible está disponible en este momento.' },
};
