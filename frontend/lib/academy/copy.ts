import type { AppLocale } from '@/i18n/locales';
import type { AcademyTopic } from '@/lib/academy/catalog';

export const academyCopy = {
  en: {
    suggestions: 'Suggested lessons',
    title: 'MaxVideoAI Academy | AI video, image and audio tutorials',
    intro: 'From a product photo to a moving shot. Find a tool, follow the steps and try it with your own footage.',
    search: 'Search lessons', clear: 'Clear search', all: 'All lessons', topics: 'Browse by topic', results: 'Results', reset: 'Clear filters',
    empty: 'No matching lessons. Try a tool name or a shorter search.',
    groups: { start: 'Start here', image: 'Images', video: 'Video', edit: 'Editing', character: 'Characters', audio: 'Audio', studio: 'Milo & Studio', connect: 'Connections' },
    download: 'Download all lessons in Markdown',
    docs: 'Documentation', docsLink: 'Browse MaxVideoAI Academy tutorials',
    help: 'Account, pricing or job questions?', helpLink: 'Read the documentation',
    needs: 'What you need', steps: 'Steps', caution: 'What to check', prompt: 'Prompt', example: 'Example',
    copy: 'Copy prompt', copied: 'Copied', copyError: 'Select the prompt to copy it manually.',
    transcript: 'Transcript', audio: 'English audio', captions: 'Captions', play: 'Play from',
    related: 'Related lessons', reviewed: 'Reviewed', next: 'Next lesson', back: 'All lessons', lesson: 'Lesson',
    reference: 'View the source image', referenceAlt: 'Intact chocolate dome on an ivory plate',
  },
  fr: {
    suggestions: 'Tutoriels suggérés',
    title: 'MaxVideoAI Academy | Tutoriels vidéo, image et audio IA',
    intro: 'De la photo produit au plan animé. Choisissez un outil, suivez les étapes et essayez avec vos propres images.',
    search: 'Rechercher un tutoriel', clear: 'Effacer la recherche', all: 'Tous les tutoriels', topics: 'Parcourir par thème', results: 'Résultats', reset: 'Effacer les filtres',
    empty: 'Aucun tutoriel trouvé. Essayez le nom d’un outil ou une recherche plus courte.',
    groups: { start: 'Premiers pas', image: 'Image', video: 'Vidéo', edit: 'Montage', character: 'Personnages', audio: 'Audio', studio: 'Milo et Studio', connect: 'Connexions' },
    download: 'Télécharger les tutoriels en Markdown',
    docs: 'Documentation', docsLink: 'Tutoriels de MaxVideoAI Academy',
    help: 'Une question sur votre compte, les tarifs ou une génération ?', helpLink: 'Lire la documentation',
    needs: 'À préparer', steps: 'Étapes', caution: 'Point à vérifier', prompt: 'Prompt', example: 'Exemple',
    copy: 'Copier le prompt', copied: 'Copié', copyError: 'Sélectionnez le prompt pour le copier manuellement.',
    transcript: 'Transcription', audio: 'Audio en anglais', captions: 'Sous-titres', play: 'Lire à partir de',
    related: 'Tutoriels associés', reviewed: 'Vérifié le', next: 'Tutoriel suivant', back: 'Tous les tutoriels', lesson: 'Tutoriel',
    reference: 'Voir l’image source', referenceAlt: 'Dôme en chocolat intact sur une assiette ivoire',
  },
  es: {
    suggestions: 'Tutoriales sugeridos',
    title: 'MaxVideoAI Academy | Tutoriales de vídeo, imagen y audio con IA',
    intro: 'De la foto de un producto a un plano en movimiento. Elige una herramienta, sigue los pasos y prueba con tus propias imágenes.',
    search: 'Buscar tutoriales', clear: 'Borrar búsqueda', all: 'Todos los tutoriales', topics: 'Explorar por tema', results: 'Resultados', reset: 'Borrar filtros',
    empty: 'No hay tutoriales que coincidan. Prueba con el nombre de una herramienta o una búsqueda más breve.',
    groups: { start: 'Primeros pasos', image: 'Imágenes', video: 'Vídeo', edit: 'Edición', character: 'Personajes', audio: 'Audio', studio: 'Milo y Studio', connect: 'Conexiones' },
    download: 'Descargar los tutoriales en Markdown',
    docs: 'Documentación', docsLink: 'Tutoriales de MaxVideoAI Academy',
    help: '¿Tienes dudas sobre tu cuenta, los precios o una generación?', helpLink: 'Consulta la documentación',
    needs: 'Qué necesitas', steps: 'Pasos', caution: 'Qué comprobar', prompt: 'Prompt', example: 'Ejemplo',
    copy: 'Copiar prompt', copied: 'Copiado', copyError: 'Selecciona el prompt para copiarlo manualmente.',
    transcript: 'Transcripción', audio: 'Audio en inglés', captions: 'Subtítulos', play: 'Reproducir desde',
    related: 'Tutoriales relacionados', reviewed: 'Revisado el', next: 'Siguiente tutorial', back: 'Todos los tutoriales', lesson: 'Tutorial',
    reference: 'Ver la imagen original', referenceAlt: 'Cúpula de chocolate intacta en un plato de color marfil',
  },
} satisfies Record<AppLocale, { groups: Record<AcademyTopic, string> } & Record<string, unknown>>;

export function clock(seconds: number) {
  const full = Math.floor(seconds);
  return `${Math.floor(full / 60)}:${String(full % 60).padStart(2, '0')}`;
}
