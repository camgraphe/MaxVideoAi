import type { AppLocale } from '@/i18n/locales';

export const readerCopy = {
  fr: {
    contents: 'Sommaire', inLesson: 'Dans ce guide', chapter: 'Chapitres',
    search: 'Rechercher un guide', browse: 'Explorer les guides', result: 'Voir le résultat',
    clip: 'Tutoriel vidéo', intro: 'Introduction', code: 'Guide en Markdown',
    photo: 'Photo source', first: 'Première image du clip', sample: 'Exemple court',
    original: 'Prompt original', all: 'Guide complet', language: 'Anglais · sous-titres FR',
    copy: 'Copier le texte', copied: 'Texte copié', share: 'Copier le lien', shared: 'Lien copié',
  },
  en: {
    contents: 'Contents', inLesson: 'In this guide', chapter: 'Chapters',
    search: 'Search guides', browse: 'Browse guides', result: 'See the result',
    clip: 'Video tutorial', intro: 'Introduction', code: 'Markdown guide',
    photo: 'Source photo', first: 'First frame of the clip', sample: 'Short example',
    original: 'Original prompt', all: 'Complete guide', language: 'English · CC',
    copy: 'Copy text', copied: 'Text copied', share: 'Copy link', shared: 'Link copied',
  },
  es: {
    contents: 'Índice', inLesson: 'En esta guía', chapter: 'Capítulos',
    search: 'Buscar una guía', browse: 'Explorar las guías', result: 'Ver el resultado',
    clip: 'Videotutorial', intro: 'Introducción', code: 'Guía en Markdown',
    photo: 'Foto original', first: 'Primer fotograma del video', sample: 'Ejemplo breve',
    original: 'Prompt original', all: 'Guía completa', language: 'Inglés · subtítulos ES',
    copy: 'Copiar texto', copied: 'Texto copiado', share: 'Copiar enlace', shared: 'Enlace copiado',
  },
} satisfies Record<AppLocale, Record<string, string>>;
