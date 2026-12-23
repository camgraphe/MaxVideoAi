import React from 'react';
import Link from 'next/link';
import { ArrowRight, Focus, MoveHorizontal } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';

const copy = {
  en: {
    title: 'What made the shot blurry?',
    focus: 'Missed focus', focusBody: 'The subject looks soft even when it stays still. Another part of the frame may be sharp.', focusAction: 'Fix video focus',
    motion: 'Motion blur', motionBody: 'Edges streak in the direction the camera or subject moved during exposure.', motionAction: 'Remove motion blur',
  },
  fr: {
    title: 'D’où vient le flou du plan ?',
    focus: 'Mise au point ratée', focusBody: 'Le sujet reste flou même à l’arrêt. Une autre zone du plan peut être nette.', focusAction: 'Corriger la mise au point',
    motion: 'Flou de mouvement', motionBody: 'Les contours s’étirent dans le sens du mouvement de la caméra ou du sujet.', motionAction: 'Corriger le flou de mouvement',
  },
  es: {
    title: '¿Qué provocó el desenfoque?',
    focus: 'Error de enfoque', focusBody: 'El sujeto se ve borroso aunque esté quieto. Otra zona del plano puede verse nítida.', focusAction: 'Corregir el enfoque',
    motion: 'Desenfoque de movimiento', motionBody: 'Los bordes dejan estelas en la dirección en que se movió la cámara o el sujeto.', motionAction: 'Corregir el desenfoque de movimiento',
  },
};

export const getVideoBlurChoicesCopy = (locale: AppLocale) => copy[locale];

export function VideoBlurChoices({ locale }: { locale: AppLocale }) {
  const text = getVideoBlurChoicesCopy(locale);
  return <section id="choose-blur" className="video-blur-choices" aria-labelledby="video-blur-title">
    <h2 id="video-blur-title">{text.title}</h2>
    <div className="video-blur-grid">
      <article><Focus aria-hidden="true" size={22} /><h3>{text.focus}</h3><p>{text.focusBody}</p>
        <Link href={`/app/tools/video-focus-fix?lang=${locale}`} prefetch={false}>{text.focusAction}<ArrowRight aria-hidden="true" size={17} /></Link></article>
      <article><MoveHorizontal aria-hidden="true" size={22} /><h3>{text.motion}</h3><p>{text.motionBody}</p>
        <Link href={`/app/tools/fix-blur?lang=${locale}`} prefetch={false}>{text.motionAction}<ArrowRight aria-hidden="true" size={17} /></Link></article>
    </div>
  </section>;
}
