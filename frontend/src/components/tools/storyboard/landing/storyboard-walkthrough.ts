import type { AppLocale } from '@/i18n/locales';

const labels = {
  en: {
    previewEdit: 'Try a retouch on shots 3 and 5', restore: 'Show the original',
    editNote: 'The conductor reaches out in shot 3. A wide shot shows him pulling her aboard in shot 5. All four other shots and all cuts stay in place.',
    cutAt: 'Cut after shot', shotTiming: 'Shot timing', movePlayhead: 'Playhead',
    lessTime: 'Shorten this shot by 0.1 s', moreTime: 'Extend this shot by 0.1 s',
    dragCuts: 'Drag a cut, tap it to adjust by 0.1 s, or use the arrow keys.', resetCuts: 'Reset timing',
    videoPrompt: 'Video prompt', full: 'Full prompt', edit: 'Open in editor', download: 'Download storyboard',
    copyPrompt: 'Copy prompt', copied: 'Copied', copyManually: 'Select the prompt and copy it manually.',
    follow: 'Drag a cut or tap for 0.1 s steps. The prompt updates as you go.',
    seePrompt: 'See the video prompt', nextStory: 'Continue a storyboard',
  },
  fr: {
    previewEdit: 'Voir la retouche des plans 3 et 5', restore: 'Revoir l’original',
    editNote: 'Le contrôleur tend la main au plan 3. Au plan 5, on le voit la hisser à bord en plan large. Les quatre autres plans et les coupes restent en place.',
    cutAt: 'Coupe après le plan', shotTiming: 'Minutage des plans', movePlayhead: 'Tête de lecture',
    lessTime: 'Raccourcir ce plan de 0,1 s', moreTime: 'Allonger ce plan de 0,1 s',
    dragCuts: 'Faites glisser une coupe, touchez-la pour l’ajuster de 0,1 s ou utilisez les flèches.', resetCuts: 'Rétablir les durées',
    videoPrompt: 'Prompt vidéo', full: 'Prompt complet', edit: 'Ouvrir dans l’éditeur', download: 'Télécharger la planche',
    copyPrompt: 'Copier le prompt', copied: 'Copié', copyManually: 'Sélectionnez le prompt et copiez-le manuellement.',
    follow: 'Glissez une coupe ou touchez-la pour la régler au dixième. Le prompt se met à jour.',
    seePrompt: 'Voir le prompt vidéo', nextStory: 'Enchaîner deux planches',
  },
  es: {
    previewEdit: 'Ver el retoque de los planos 3 y 5', restore: 'Ver el original',
    editNote: 'El revisor le tiende la mano en el plano 3. El plano general 5 muestra cómo la ayuda a subir. Los otros cuatro planos y los cortes se conservan.',
    cutAt: 'Corte después del plano', shotTiming: 'Duración de los planos', movePlayhead: 'Cabezal de reproducción',
    lessTime: 'Acortar el plano 0,1 s', moreTime: 'Alargar el plano 0,1 s',
    dragCuts: 'Arrastra un corte, tócalo para ajustarlo 0,1 s o usa las flechas.', resetCuts: 'Restablecer tiempos',
    videoPrompt: 'Prompt de video', full: 'Prompt completo', edit: 'Abrir en el editor', download: 'Descargar storyboard',
    copyPrompt: 'Copiar prompt', copied: 'Copiado', copyManually: 'Selecciona el prompt y cópialo manualmente.',
    follow: 'Arrastra un corte o tócalo para ajustar décimas de segundo. El prompt se actualiza al instante.',
    seePrompt: 'Ver el prompt de video', nextStory: 'Continuar un storyboard',
  },
};
export const walkthrough = (locale: AppLocale) => labels[locale];
export type WalkthroughLabels = ReturnType<typeof walkthrough>;
