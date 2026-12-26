import { HAPPYWAN_REFERENCE_LIMITS } from '@/lib/happywan';
import { MAGI_2_REFERENCE_LIMITS } from '@/lib/magi-2';
import { seedanceModelArkReferenceLimits } from '@/lib/seedance-model-variants';
import { text } from './best-for-editorial-copy';

// File counts in References mode. Timing limits apply to all uploads of the same type.
export const referenceLimits: Record<string, { image: number; video: number; audio: number; seconds: number }> = {
  'seedance-2-6': { ...seedanceModelArkReferenceLimits('seedance-2-6'), seconds: 30 },
  happywan: { ...HAPPYWAN_REFERENCE_LIMITS, seconds: 45 },
  'kling-v4': { image: 10, video: 5, audio: 0, seconds: 30 },
  'seedance-2-5': { ...seedanceModelArkReferenceLimits('seedance-2-5'), seconds: 30 },
  'magi-2': { ...MAGI_2_REFERENCE_LIMITS, seconds: 30 },
  'wan-3': { image: 10, video: 5, audio: 5, seconds: 15 },
};

export const guide = {
  breadcrumb: text('Breadcrumb', 'Fil d’Ariane', 'Ruta de navegación'),
  crumb: text('Reference to video', 'Vidéo par références', 'Video con referencias'),
  title: text('Best AI models for reference-to-video', 'Les meilleurs modèles vidéo IA avec références', 'Los mejores modelos de video con referencias'),
  compare: text('Compare models', 'Comparer les modèles', 'Comparar modelos'),
  tryPrompt: text('Try a prompt', 'Tester le prompt', 'Probar el prompt'),
  gallery: text('Films and the references behind them', 'Films et références de départ', 'Películas y sus referencias'),
  prompt: text('View prompt', 'Voir le prompt', 'Ver el prompt'),
  selection: text('Which model fits your references?', 'Quel modèle choisir pour vos références ?', '¿Qué modelo encaja con tus referencias?'),
  inputs: text('These are upload limits in MaxVideoAI’s References mode. Video and audio each have their own time limit.', 'Limites du mode Références de MaxVideoAI. Les fichiers vidéo et audio ont chacun leur durée maximale cumulée.', 'Límites de carga del modo Referencias de MaxVideoAI. El video y el audio tienen límites de tiempo separados.'),
  noAudio: text('No upload', 'Aucun import', 'Sin carga'),
  single: text('image', 'image', 'imagen'),
  many: text('images', 'images', 'imágenes'),
  voice: text('voice', 'voix', 'voz'),
  model: text('Model', 'Modèle', 'Modelo'),
  images: text('Images', 'Images', 'Imágenes'),
  clips: text('Videos', 'Vidéos', 'Videos'),
  recordings: text('Audio files', 'Fichiers audio', 'Audios'),
  why: text('When to use it', 'Quand le choisir', 'Cuándo usarlo'),
  method: text('How we chose these models and counted files', 'Sélection des modèles et limites des fichiers', 'Cómo seleccionamos los modelos y contamos los archivos'),
  detail: text(
    'We checked which inputs MaxVideoAI accepts, how you can time a shot and whether you can edit a clip you already have. The order reflects those uses. The films use different prompts, so they cannot establish which model produces the best picture.',
    'Nous avons vérifié les fichiers acceptés par MaxVideoAI, la maîtrise de la durée des plans et les possibilités de modification. La sélection reflète ces usages. Les films ont des prompts différents et ne permettent pas de classer la qualité d’image.',
    'Revisamos las entradas que acepta MaxVideoAI, el control de la duración de cada toma y las opciones de edición. El orden refleja esos usos. Los videos tienen prompts diferentes y no permiten comparar la calidad de imagen.'
  ),
  timing: text(
    'Video and audio have separate time limits. The seconds shown apply to all files of that type together. Kling 4.0 counts the opening image in its ten images and shares video time with video elements. It can generate sound from your prompt.',
    'Le son et la vidéo ont chacun leur limite. Les secondes indiquées s’appliquent à l’ensemble des fichiers du même type. Chez Kling 4.0, l’image de départ compte parmi les dix images. Les éléments vidéo partagent la durée disponible avec les extraits. Le modèle peut générer du son à partir du prompt.',
    'El video y el audio tienen límites de tiempo separados. Los segundos se aplican al conjunto de archivos de cada tipo. Kling 4.0 incluye el fotograma inicial entre las diez imágenes. Los elementos de video comparten el tiempo con los clips. El modelo puede generar sonido a partir del prompt.'
  ),
  perType: text('total', 'au total', 'en total'),
  exercise: text('Starting from three images?', 'Vous partez de trois images ?', '¿Tienes tres imágenes?'),
  revised: text('Reviewed', 'Mis à jour le', 'Revisado el'),
};
