import type { AppLocale } from '@/i18n/locales';
import type { CreatorToolId } from '@/lib/toolbox/creator-availability';
import { getCreatorMarketingCopy } from './creator-copy';

type GuideIntro = { searchTitle: string; title: string; intro: string };
type Guides = Record<Exclude<CreatorToolId, 'video-focus-fix'>, GuideIntro>;

const guides: Record<AppLocale, Guides> = {
  en: {
    subtitles: {
      searchTitle: 'Add subtitles to a video | SRT, VTT or MP4',
      title: 'Add subtitles to your video.',
      intro: 'Start with speech from a video or audio file. Edit the words and timing, then download an SRT or VTT file or export an MP4 with captions.',
    },
    'lip-sync': {
      searchTitle: 'AI lip sync for a photo or video',
      title: 'Make a portrait speak.',
      intro: 'Upload a portrait and a voice recording to animate the face. Already have a video? Match the speaker’s lips to a new line of dialogue.',
    },
    'product-photo-editor': {
      searchTitle: 'AI product photo editor for backgrounds and lighting',
      title: 'Relight a product photo.',
      intro: 'Start with one product shot. Describe the light and background you want, then compare the result with your original.',
    },
    'product-video-editor': {
      searchTitle: 'AI product video editor for lighting and backgrounds',
      title: 'Change the scene in a product video.',
      intro: 'Choose a few seconds of footage and describe a new setting or lighting setup. Compare both shots before you choose a take.',
    },
    'motion-transfer': {
      searchTitle: 'AI motion transfer from video to a character',
      title: 'Give your character your moves.',
      intro: 'Film a gesture and choose a character image. Motion Transfer uses the movement in your clip to animate the character.',
    },
  },
  fr: {
    subtitles: {
      searchTitle: 'Sous-titrer une vidéo | Export SRT, VTT ou MP4',
      title: 'Ajoutez des sous-titres à votre vidéo.',
      intro: 'Importez une vidéo ou un enregistrement audio. Corrigez le texte et le minutage, puis téléchargez un fichier SRT ou VTT ou une vidéo MP4 sous-titrée.',
    },
    'lip-sync': {
      searchTitle: 'Synchronisation labiale par IA sur photo ou vidéo',
      title: 'Faites parler un portrait.',
      intro: 'Associez une photo à votre voix pour animer le visage. Vous avez déjà une vidéo ? Synchronisez les lèvres avec une nouvelle réplique.',
    },
    'product-photo-editor': {
      searchTitle: 'Retouche photo de produit par IA | Fond et éclairage',
      title: 'Changez la lumière d’une photo produit.',
      intro: 'Partez d’une seule photo. Décrivez le décor et l’éclairage souhaités, puis comparez le résultat avec votre cliché d’origine.',
    },
    'product-video-editor': {
      searchTitle: 'Retouche vidéo de produit par IA | Décor et lumière',
      title: 'Changez le décor d’une vidéo produit.',
      intro: 'Sélectionnez quelques secondes de votre vidéo. Décrivez le décor ou la lumière à modifier, puis comparez les deux versions du plan.',
    },
    'motion-transfer': {
      searchTitle: 'Transfert de mouvement par IA sur un personnage',
      title: 'Animez un personnage avec vos gestes.',
      intro: 'Filmez un geste et choisissez une image de votre personnage. Motion Transfer reproduit le mouvement de la vidéo sur le personnage.',
    },
  },
  es: {
    subtitles: {
      searchTitle: 'Agregar subtítulos a un video | SRT, VTT o MP4',
      title: 'Agrega subtítulos a tu video.',
      intro: 'Sube un video o un archivo de audio. Corrige el texto y ajusta los tiempos. Descarga los subtítulos en SRT o VTT o exporta un MP4 con subtítulos.',
    },
    'lip-sync': {
      searchTitle: 'Sincronización labial con IA para fotos y videos',
      title: 'Haz hablar a un retrato.',
      intro: 'Sube una foto y una grabación de voz para animar el rostro. Si ya tienes un video, sincroniza los labios con un diálogo nuevo.',
    },
    'product-photo-editor': {
      searchTitle: 'Editor de fotos de producto con IA | Luz y fondo',
      title: 'Cambia la luz de una foto de producto.',
      intro: 'Usa una sola foto. Describe el fondo y la iluminación que buscas y compara el resultado con la imagen original.',
    },
    'product-video-editor': {
      searchTitle: 'Editor de videos de producto con IA | Escena y luz',
      title: 'Cambia el fondo de tu video de producto.',
      intro: 'Elige unos segundos de tu video. Describe el nuevo escenario o la iluminación y compara las dos versiones de la toma.',
    },
    'motion-transfer': {
      searchTitle: 'Transfiere movimiento de un video a un personaje con IA',
      title: 'Anima a un personaje con tus gestos.',
      intro: 'Graba un gesto y elige una imagen de tu personaje. Motion Transfer usa el movimiento del video para animarlo.',
    },
  },
};

export function getCreatorGuideCopy(locale: AppLocale, id: CreatorToolId, illustrated: boolean) {
  const copy = getCreatorMarketingCopy(locale, id);
  const intro = id !== 'video-focus-fix' && illustrated ? guides[locale][id] : null;
  return { ...copy, searchTitle: copy.name, ...intro };
}
