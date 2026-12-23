import type { AssetFieldRole } from '@/components/asset-dropzone/asset-dropzone-types';
import type { EngineCaps, EngineInputField } from '@/types/engines';

export function workspaceReferenceCopy(locale: string) {
  return locale === 'fr' ? {
    subjects: 'Sujets Kling (optionnel)',
    subjectsHint: 'Plusieurs vues d’un même sujet, en complément des références ci-dessus.',
    sending: 'Envoi…',
    importing: 'Import en cours', referenceFailed: 'Référence à corriger',
    parked: 'Mises de côté pour ce modèle', parkedCount: (count: number) => count === 1 ? '1 mise de côté' : `${count} mises de côté`,
    calculating: 'Calcul…', priceUnavailable: 'Prix indisponible', kinds: { image: 'Images', video: 'Vidéos', audio: 'Audio' },
    start: 'Image de début', end: 'Image de fin', title: 'Références', add: 'Ajouter des références', manage: 'Gérer', close: 'Fermer', replace: 'Remplacer', remove: 'Retirer', upload: 'Importer', library: 'Choisir dans Médias', required: 'Requis', unavailable: 'Indisponible pour ce modèle', details: 'Formats et conseils', options: 'Options', placeholder: 'Décrivez votre création…',
  } : locale === 'es' ? {
    subjects: 'Sujetos Kling (opcional)',
    subjectsHint: 'Varias vistas de un mismo sujeto, además de las referencias anteriores.',
    sending: 'Enviando…',
    importing: 'Importando', referenceFailed: 'Corrige una referencia',
    parked: 'En espera para este modelo', parkedCount: (count: number) => `${count} en espera`,
    calculating: 'Calculando…', priceUnavailable: 'Precio no disponible', kinds: { image: 'Imágenes', video: 'Videos', audio: 'Audio' },
    start: 'Imagen inicial', end: 'Imagen final', title: 'Referencias', add: 'Añadir referencias', manage: 'Gestionar', close: 'Cerrar', replace: 'Reemplazar', remove: 'Quitar', upload: 'Subir', library: 'Elegir en Medios', required: 'Obligatorio', unavailable: 'No disponible para este modelo', details: 'Formatos y consejos', options: 'Opciones', placeholder: 'Describe tu creación…',
  } : {
    subjects: 'Kling subjects (optional)',
    subjectsHint: 'Multiple views of one subject, alongside the references above.',
    sending: 'Sending…',
    importing: 'Importing reference', referenceFailed: 'Fix a reference',
    parked: 'Set aside for this model', parkedCount: (count: number) => `${count} set aside`,
    calculating: 'Calculating…', priceUnavailable: 'Price unavailable', kinds: { image: 'Images', video: 'Videos', audio: 'Audio' },
    start: 'Start frame', end: 'End frame', title: 'References', add: 'Add references', manage: 'Manage', close: 'Close', replace: 'Replace', remove: 'Remove', upload: 'Upload', library: 'Choose from Media', required: 'Required', unavailable: 'Unavailable for this model', details: 'Formats and guidance', options: 'Options', placeholder: 'Describe your creation…',
  };
}

export function resolveWorkspaceReferenceFieldTitle(
  field: EngineInputField,
  role: AssetFieldRole,
  locale: string
): string {
  if (role === 'reference' && ['reference_image_urls', 'reference_video_urls', 'reference_audio_urls'].includes(field.id)
    && /^reference (images|videos|audio)$/i.test(field.label.trim())) {
    const kind = field.type === 'audio' ? 'audio' : field.type === 'video' ? 'video' : 'image';
    return workspaceReferenceCopy(locale).kinds[kind];
  }
  if (locale !== 'fr' && locale !== 'es') return field.label;
  const label = field.label.trim();
  const capacity = typeof field.maxCount === 'number' && Number.isFinite(field.maxCount) && field.maxCount > 1
    ? Math.floor(field.maxCount)
    : null;
  const suffix = capacity == null ? '' : locale === 'fr' ? ` (jusqu’à ${capacity})` : ` (hasta ${capacity})`;

  if (field.type === 'image' && field.id === 'image_url' && /^first frame$/i.test(label)) {
    return workspaceReferenceCopy(locale).start;
  }
  if (field.type === 'image' && field.id === 'end_image_url' && /^last frame$/i.test(label)) {
    return workspaceReferenceCopy(locale).end;
  }
  if (field.id === 'video_url' && /^source video$/i.test(label)) {
    return locale === 'fr' ? 'Vidéo source' : 'Video fuente';
  }
  if (role !== 'reference') return field.label;
  if (field.id === 'image_urls' && /^reference images(?:\s*\([^)]*\))?$/i.test(label)) {
    return locale === 'fr' ? `Images de référence${suffix}` : `Imágenes de referencia${suffix}`;
  }
  if (field.id === 'video_urls' && /^reference video clips(?:\s*\([^)]*\))?$/i.test(label)) {
    return locale === 'fr' ? `Clips vidéo de référence${suffix}` : `Clips de video de referencia${suffix}`;
  }
  if (field.id === 'audio_urls' && /^reference audio clips(?:\s*\([^)]*\))?$/i.test(label)) {
    return locale === 'fr' ? `Clips audio de référence${suffix}` : `Clips de audio de referencia${suffix}`;
  }
  return field.label;
}

export function resolveWorkspaceReferenceFieldDescription(
  field: EngineInputField,
  engine: EngineCaps,
  locale: string
): string | undefined {
  if (!engine.id.startsWith('wan-3')) return field.description;
  const constraints = engine.inputSchema?.constraints;
  if (field.id === 'reference_audio_urls' && constraints?.maxCombinedAudioDurationSec
    && field.description === `Combined audio duration <=${constraints.maxCombinedAudioDurationSec} seconds.`) {
    // The cumulative limit is already shown beside the import action.
    return undefined;
  }
  const fps = constraints?.minimumReferenceVideoFps;
  if (field.id === 'reference_video_urls' && fps && constraints?.maxCombinedVideoDurationSec
    && field.description === `Combined video duration <=${constraints.maxCombinedVideoDurationSec} seconds; each video must be >=${fps} fps.`) {
    return locale === 'fr' ? `Chaque vidéo doit être à au moins ${fps} images/s.`
      : locale === 'es' ? `Cada video debe tener al menos ${fps} fotogramas/s.`
      : `Each video must be at least ${fps} fps.`;
  }
  return field.description;
}
