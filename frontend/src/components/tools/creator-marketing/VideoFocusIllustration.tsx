import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { CreatorArtwork } from './CreatorArtwork';

const labels = {
  en: { before: 'Slightly out of focus', after: 'Sharp focus', disclosure: 'Illustration of optical defocus' },
  fr: { before: 'Léger flou', after: 'Sujet net', disclosure: 'Simulation d’un flou de mise au point' },
  es: { before: 'Ligero desenfoque', after: 'Sujeto enfocado', disclosure: 'Simulación de un error de enfoque' },
};

export function VideoFocusIllustration({ locale, alt }: { locale: AppLocale; alt: string }) {
  const copy = labels[locale];
  const sizes = '(max-width: 760px) 100vw, 55vw';
  return <figure className="video-focus-illustration">
    <div className="video-focus-split">
      <CreatorArtwork id="video-focus-fix" alt={alt} priority sizes={sizes} />
      <div className="video-focus-blur" aria-hidden="true"><CreatorArtwork id="video-focus-fix" alt="" sizes={sizes} /></div>
      <div className="video-focus-divider" aria-hidden="true" />
      <div className="video-focus-labels" aria-hidden="true"><span>{copy.before}</span><span>{copy.after}</span></div>
    </div>
    <figcaption>{copy.disclosure}</figcaption>
  </figure>;
}
