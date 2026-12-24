import type { AppLocale } from '@/i18n/locales';

const labels = {
  en: {
    previewEdit: 'Try a retouch on shots 3 and 5', restore: 'Show the original',
    editNote: 'The conductor reaches out in shot 3. A wide shot shows him pulling her aboard in shot 5. All four other shots and all cuts stay in place.',
    cutAt: 'Cut after shot', shotTiming: 'Shot timing', movePlayhead: 'Playhead',
    dragCuts: 'Drag a cut or use the arrow keys to adjust timing.', resetCuts: 'Reset timing',
    videoPrompt: 'Video prompt', full: 'Full prompt', edit: 'Edit this scene', download: 'Download board',
    copyPrompt: 'Copy prompt', copied: 'Copied', copyManually: 'Select the prompt and copy it manually.',
    follow: 'Try dragging a divider. Both shot times update in the prompt.',
    seePrompt: 'See the video prompt', nextStory: 'Continue a storyboard',
  },
  fr: {
    previewEdit: 'Voir la retouche des plans 3 et 5', restore: 'Revoir l’original',
    editNote: 'Le contrôleur tend la main au plan 3. Au plan 5, on le voit la hisser à bord en plan large. Les quatre autres plans et les coupes restent en place.',
    cutAt: 'Coupe après le plan', shotTiming: 'Minutage des plans', movePlayhead: 'Tête de lecture',
    dragCuts: 'Faites glisser une coupe ou ajustez-la avec les flèches.', resetCuts: 'Rétablir les durées',
    videoPrompt: 'Prompt vidéo', full: 'Prompt complet', edit: 'Modifier cette scène', download: 'Télécharger la planche',
    copyPrompt: 'Copier le prompt', copied: 'Copié', copyManually: 'Sélectionnez le prompt et copiez-le manuellement.',
    follow: 'Déplacez une séparation. Les deux horaires changent dans le prompt.',
    seePrompt: 'Voir le prompt vidéo', nextStory: 'Enchaîner deux planches',
  },
  es: {
    previewEdit: 'Ver el retoque de los planos 3 y 5', restore: 'Ver el original',
    editNote: 'El revisor le tiende la mano en el plano 3. El plano general 5 muestra cómo la ayuda a subir. Los otros cuatro planos y los cortes se conservan.',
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
