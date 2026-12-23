import type { AppLocale } from '@/i18n/locales';

const labels = {
  en: {
    cutAt: 'Cut after shot', shotTiming: 'Shot timing', movePlayhead: 'Playhead',
    dragCuts: 'Drag a cut or use the arrow keys to adjust timing.', resetCuts: 'Reset timing',
    videoPrompt: 'Video prompt', full: 'Full prompt', edit: 'Edit this scene', download: 'Download board',
    copyPrompt: 'Copy prompt', copied: 'Copied', copyManually: 'Select the prompt and copy it manually.',
    follow: 'Try dragging a divider. Both shot times update in the prompt.',
    seePrompt: 'See the video prompt', nextStory: 'Continue a storyboard',
  },
  fr: {
    cutAt: 'Coupe après le plan', shotTiming: 'Minutage des plans', movePlayhead: 'Tête de lecture',
    dragCuts: 'Faites glisser une coupe ou ajustez-la avec les flèches.', resetCuts: 'Rétablir les durées',
    videoPrompt: 'Prompt vidéo', full: 'Prompt complet', edit: 'Modifier cette scène', download: 'Télécharger la planche',
    copyPrompt: 'Copier le prompt', copied: 'Copié', copyManually: 'Sélectionnez le prompt et copiez-le manuellement.',
    follow: 'Déplacez une séparation. Les deux horaires changent dans le prompt.',
    seePrompt: 'Voir le prompt vidéo', nextStory: 'Enchaîner deux planches',
  },
  es: {
    cutAt: 'Corte después del plano', shotTiming: 'Duración de los planos', movePlayhead: 'Cabezal de reproducción',
    dragCuts: 'Arrastra un corte o usa las flechas para ajustar el tiempo.', resetCuts: 'Restablecer tiempos',
    videoPrompt: 'Prompt de video', full: 'Prompt completo', edit: 'Editar esta escena', download: 'Descargar hoja',
    copyPrompt: 'Copiar prompt', copied: 'Copiado', copyManually: 'Selecciona el prompt y cópialo manualmente.',
    follow: 'Arrastra un divisor. El prompt actualiza los tiempos de ambos planos.',
    seePrompt: 'Ver el prompt de video', nextStory: 'Continuar un storyboard',
  },
};
export const walkthrough = (locale: AppLocale) => labels[locale];
export type WalkthroughLabels = ReturnType<typeof walkthrough>;
