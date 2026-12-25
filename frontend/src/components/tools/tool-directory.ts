import { CREATOR_TOOLBOX, TOOLBOX, type CreatorToolId, type ToolId, type ToolMediaKind } from '@/lib/toolbox/catalogue';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { QUICK_TOOL_ART, type QuickToolArtId } from './toolbox-art';
import { toolboxCopy } from './toolbox-copy';

export const toolLanguage = (locale: string) => locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en';
export const toolSections = ['planning', 'editing', 'finishing'] as const;
export type DirectorySection = typeof toolSections[number];
type EditId = Exclude<CreatorToolId, 'video-focus-fix'>;
type FeatureId = 'storyboard' | 'character-builder' | 'recast' | 'angle' | EditId;
export type DirectoryItem = {
  id: ToolId | CreatorToolId | 'recast';
  key: FeatureId | QuickToolArtId;
  section: DirectorySection;
  href: string;
  guide?: string;
  kind?: ToolMediaKind;
  title: string;
  body: string;
  tag?: string;
  art: string;
  terms: string;
};
type Details = Record<FeatureId, [title: string, body: string, search: string]>;

const wording = {
  en: {
    search: 'Find a tool', clear: 'Clear search', reset: 'Show all tools', empty: 'No tools match this search.',
    planning: 'Plan & cast', editing: 'Edit & animate', finishing: 'Finishing',
    cards: {
      storyboard: ['Storyboard Maker', 'Turn a scene into 4, 6 or 8 shots, ready for video.', 'sequence story script grid frames'],
      'character-builder': ['Character Studio', 'Create one character and save a wardrobe of looks.', 'identity face cast outfit'],
      recast: ['Recast', 'Give a role to your character or direct a new take.', 'actor identity performance replace face voice'],
      angle: ['Camera angles', 'See the same subject from a new viewpoint.', 'perspective orbit camera shot'],
      'motion-transfer': ['Motion Transfer', 'Guide a character with gestures from a video.', 'dance pose movement performance'],
      'lip-sync': ['Lip Sync', 'Make a portrait or a video speak with your recording.', 'voice speech talking sync'],
      'product-photo-editor': ['Product photo', 'Set a scene around your product or change the light.', 'commerce studio background edit'],
      'product-video-editor': ['Product video', 'Change the setting or lighting of a moving shot.', 'commerce edit style background'],
      subtitles: ['Subtitles', 'Time the words and export SRT, VTT or a captioned MP4.', 'captions transcript voice'],
    },
  },
  fr: {
    search: 'Rechercher un outil', clear: 'Effacer la recherche', reset: 'Voir tous les outils', empty: 'Aucun outil ne correspond à cette recherche.',
    planning: 'Scène et casting', editing: 'Retouche et animation', finishing: 'Finitions',
    cards: {
      storyboard: ['Storyboard Maker', 'Découpez une scène en 4, 6 ou 8 plans pour la vidéo.', 'scénario séquence histoire grille dessin'],
      'character-builder': ['Character Studio', 'Créez un personnage et gardez ses différentes tenues.', 'identité visage casting looks'],
      recast: ['Recast', 'Confiez un rôle à votre personnage ou dirigez une nouvelle prise.', 'acteur casting changer visage voix scène'],
      angle: ['Angles de caméra', 'Retrouvez le même sujet sous un autre angle.', 'perspective point de vue orbite cadrage'],
      'motion-transfer': ['Transfert de mouvement', 'Guidez votre personnage avec les gestes d’une vidéo.', 'danse pose mouvement jeu performance'],
      'lip-sync': ['Lip Sync', 'Faites parler un portrait ou une vidéo avec votre voix.', 'synchronisation labiale lèvres son dialogue audio'],
      'product-photo-editor': ['Photo produit', 'Imaginez un décor ou modifiez la lumière autour du produit.', 'commerce studio fond retouche'],
      'product-video-editor': ['Vidéo produit', 'Changez le décor ou l’éclairage d’un produit en mouvement.', 'commerce modifier style fond retoucher'],
      subtitles: ['Sous-titres', 'Calez les mots et exportez un SRT, un VTT ou un MP4 sous-titré.', 'transcrire transcription voix audio'],
    },
  },
  es: {
    search: 'Buscar una herramienta', clear: 'Borrar búsqueda', reset: 'Ver todas las herramientas', empty: 'No hay herramientas para esta búsqueda.',
    planning: 'Escena y reparto', editing: 'Edición y animación', finishing: 'Acabado',
    cards: {
      storyboard: ['Storyboard Maker', 'Divide una escena en 4, 6 u 8 planos para tu video.', 'guion secuencia guión gráfico'],
      'character-builder': ['Character Studio', 'Crea un personaje y guarda sus distintos looks.', 'identidad rostro reparto vestuario'],
      recast: ['Recast', 'Dale un papel a tu personaje o dirige una nueva toma.', 'actor cambiar cara voz actuación'],
      angle: ['Ángulos de cámara', 'Muestra al mismo sujeto desde otro punto de vista.', 'perspectiva órbita encuadre'],
      'motion-transfer': ['Transferir movimiento', 'Guía a un personaje con los gestos de un video.', 'baile pose movimiento actuación'],
      'lip-sync': ['Lip Sync', 'Haz hablar a un retrato o un video con tu voz.', 'sincronizar labios audio diálogo'],
      'product-photo-editor': ['Foto de producto', 'Cambia la luz o el entorno del producto.', 'comercio estudio fondo editar'],
      'product-video-editor': ['Video de producto', 'Cambia el fondo o la luz de una toma en movimiento.', 'comercio editar estilo'],
      subtitles: ['Subtítulos', 'Ajusta los tiempos y exporta SRT, VTT o MP4 con subtítulos.', 'transcripción voz audio'],
    },
  },
} satisfies Record<'en' | 'fr' | 'es', Record<'search' | 'clear' | 'reset' | 'empty' | DirectorySection, string> & { cards: Details }>;

export const directoryCopy = (locale: string) => wording[toolLanguage(locale)];
const production: FeatureId[] = ['storyboard', 'character-builder', 'recast', 'angle'];
const editing: EditId[] = ['motion-transfer', 'lip-sync', 'product-photo-editor', 'product-video-editor', 'subtitles'];
const artwork: Record<FeatureId, string> = {
  storyboard: 'tide-01', 'character-builder': 'casting', recast: 'encore', angle: 'coast',
  'motion-transfer': 'tide-03', 'lip-sync': 'voice', 'product-photo-editor': 'satchel', 'product-video-editor': 'splash', subtitles: 'tide-04',
};
export const toolCover = (name: string) => `/assets/tools/atelier-v1/${name}.webp`;

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[-_’']/g, ' ');
}

/** Recast is a navigation mode. It is never a new standalone generation capability. */
export function toolDirectory(locale: string, filter: ToolMediaKind | 'all' = 'all', search = '') {
  const language = toolLanguage(locale);
  const copy = directoryCopy(language);
  const labels = toolboxCopy(language);
  const result: DirectoryItem[] = [];
  for (const id of [...production, ...editing]) {
    const target = id === 'recast' ? 'character-builder' : id;
    const tool = TOOLBOX.find(row => row.id === target) ?? CREATOR_TOOLBOX.find(row => row.id === target && isCreatorToolPublic(row.id));
    if (!tool || (id !== 'recast' && filter !== 'all' && !tool.inputKinds.includes(filter))) continue;
    const [title, body, terms] = copy.cards[id];
    result.push({ id, key: id, title, body, terms, art: toolCover(artwork[id]), section: production.includes(id) ? 'planning' : 'editing',
      href: tool.href + (id === 'recast' ? '?mode=recast' : ''), guide: `/tools/${id}`,
      kind: filter === 'all' ? undefined : filter });
  }
  for (const [key, art] of Object.entries(QUICK_TOOL_ART) as [QuickToolArtId, string][]) {
    const id = key === 'upscale-image' || key === 'upscale-video' ? 'upscale' : key;
    const tool = id === 'video-focus-fix' ? CREATOR_TOOLBOX.find(row => row.id === id && isCreatorToolPublic(row.id))
      : TOOLBOX.find(row => row.id === id && row.group === 'quick');
    if (!tool) continue;
    const imageMode = (id === 'video-focus-fix' || id === 'background-removal') && filter === 'image';
    const kind = key === 'upscale-image' || imageMode ? 'image' : 'video';
    if (!tool.inputKinds.includes(kind) || (filter !== 'all' && filter !== kind)) continue;
    const href = id === 'upscale' || imageMode ? `${tool.href}?kind=${kind}` : tool.href;
    const guide = key === 'upscale-video' ? '/tools/upscale#upscale-video'
      : id === 'upscale' || id === 'background-removal' || id === 'video-focus-fix' ? `/tools/${id}`
      : `/tools/video-restoration#${id}`;
    const label = labels.tools[key];
    const title = id === 'background-removal' && imageMode
      ? { en: 'Image Background Remover', fr: 'Détourage photo', es: 'Quitar fondo de imagen' }[language] : label.title;
    const terms = id === 'background-removal' ? key + ' remove bg png webm green screen alpha' : key;
    result.push({ id, key, kind, art, ...label, title, href, guide, section: 'finishing', terms });
  }
  const tokens = normalize(search).trim().split(/\s+/).filter(Boolean);
  return tokens.length ? result.filter(item => {
    const label = normalize([item.title, item.id, item.body, item.terms, item.tag, copy[item.section]].join(' '));
    return tokens.every(token => label.includes(token));
  }) : result;
}
