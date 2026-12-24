import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { ToolImageComparison } from '../ToolImageComparison.client';
import { CREATOR_HERO_SIZES, CreatorArtwork } from './CreatorArtwork';

const labels = {
  en: {
    before: 'Slightly out of focus', after: 'Sharp focus', label: 'Compare focus on the eyes',
    value: '{percent}% of the image out of focus', disclosure: 'Drag across the eyes to compare. The blur is simulated.',
  },
  fr: {
    before: 'Léger flou', after: 'Sujet net', label: 'Comparer la netteté des yeux',
    value: '{percent} % de l’image dans le flou', disclosure: 'Comparez la netteté des yeux avec le curseur. Le flou est simulé.',
  },
  es: {
    before: 'Ligero desenfoque', after: 'Sujeto enfocado', label: 'Comparar el enfoque de los ojos',
    value: '{percent} % de la imagen sin enfocar', disclosure: 'Desliza la barra sobre los ojos para comparar. El desenfoque es simulado.',
  },
};

export function VideoFocusIllustration({ locale, alt }: { locale: AppLocale; alt: string }) {
  const copy = labels[locale];
  return <figure className="video-focus-illustration">
    <ToolImageComparison className="video-focus-split" label={copy.label} valueText={copy.value}
      after={<CreatorArtwork id="video-focus-fix" alt={alt} priority sizes={CREATOR_HERO_SIZES} />}
      before={<CreatorArtwork id="video-focus-fix" alt="" className="video-focus-blur" sizes={CREATOR_HERO_SIZES} />}>
      <div className="video-focus-labels" aria-hidden="true"><span>{copy.before}</span><span>{copy.after}</span></div>
    </ToolImageComparison>
    <figcaption>{copy.disclosure}</figcaption>
  </figure>;
}
