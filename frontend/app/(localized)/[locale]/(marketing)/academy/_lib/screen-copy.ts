import type { AppLocale } from '@/i18n/locales';
import type { LessonScreen } from '@/lib/academy/screens';

export const screenCopy = {
  en: {
    show: 'View screenshot', close: 'Close', fit: 'Full view', zoom: 'Zoom in', original: 'Open image',
    pan: 'Scroll the image to see the rest of the interface.',
    price: 'Prices shown are illustrative. Check the current quote before generating.',
    draft: 'Example draft prepared locally to show the Use prompt button.',
    source: {
      'public UI': 'Product interface', 'public comparison': 'Model comparison', 'public price table': 'Pricing table',
      'public guide': 'Product guide', 'local product demo': 'Local product demo', archive: 'Archived view',
    },
  },
  fr: {
    show: 'Voir la capture', close: 'Fermer', fit: 'Vue entière', zoom: 'Agrandir', original: 'Ouvrir l’image',
    pan: 'Faites défiler la capture pour voir le reste de l’interface.',
    price: 'Les prix affichés sont indicatifs. Vérifiez le montant actuel avant de générer.',
    draft: 'Brouillon préparé en local pour montrer le bouton Use prompt.',
    source: {
      'public UI': 'Interface du produit', 'public comparison': 'Comparatif de modèles', 'public price table': 'Tableau des tarifs',
      'public guide': 'Guide du produit', 'local product demo': 'Démonstration locale du produit', archive: 'Capture d’archive',
    },
  },
  es: {
    show: 'Ver captura', close: 'Cerrar', fit: 'Vista completa', zoom: 'Ampliar', original: 'Abrir imagen',
    pan: 'Desplaza la captura para ver el resto de la interfaz.',
    price: 'Los precios de la captura son orientativos. Comprueba el precio actual antes de generar.',
    draft: 'Borrador de ejemplo preparado en local para mostrar el botón Use prompt.',
    source: {
      'public UI': 'Interfaz del producto', 'public comparison': 'Comparativa de modelos', 'public price table': 'Tabla de precios',
      'public guide': 'Guía del producto', 'local product demo': 'Demostración local del producto', archive: 'Captura de archivo',
    },
  },
} satisfies Record<AppLocale, { source: Record<LessonScreen['source'], string> } & Record<string, unknown>>;

export function screenCaption(locale: AppLocale, id: string, step: number, screen: LessonScreen, zoom: boolean) {
  const copy = screenCopy[locale];
  if (id === '31' && step === 3) return copy.draft;
  if (screen.source === 'public price table' || (screen.source === 'public comparison' && step === 3) ||
    ['Generate', 'Generate character', 'Estimated cost per run'].includes(screen.label ?? '')) {
    return copy.price;
  }
  return zoom ? copy.pan : null;
}
