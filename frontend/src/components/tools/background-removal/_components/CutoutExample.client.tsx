'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import type { BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { ToolImageComparison } from '../../ToolImageComparison.client';
import { backgroundSwatch } from '../_lib/background-swatches';
import { CutoutIllustration } from './CutoutIllustration.client';
import { CutoutMotion } from './CutoutMotion.client';
import styles from './cutout.module.css';

type Props = { locale: string; color: Color; hero?: boolean; photo?: boolean };

export function CutoutExample({ locale, color, hero, photo }: Props) {
  const [motion, setMotion] = useState(false);
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  if (photo) {
    const sizes = hero ? '(max-width: 930px) 95vw, 710px' : '(max-width: 760px) 100vw, 68vw';
    return <ToolImageComparison className={styles.frame} initial={41} background={backgroundSwatch(color, 28)}
      label={localize('Compare the photo', 'Comparer la photo', 'Comparar la foto')}
      valueText={localize('{percent}% original photo', '{percent} % de la photo d’origine', '{percent} % de la foto original')}
      before={<Image src="/assets/tools/cutout/photo-96223bcc1cc2.webp" alt="" fill sizes={sizes} draggable={false} />}
      after={<Image src="/assets/tools/cutout/cutout-bd666afaf3cb.webp" alt={localize('Skater with the background removed', 'Patineuse détourée', 'Patinadora sin fondo')} fill sizes={sizes} draggable={false} />}>
      <span className={styles.legend}>{localize('Photo example', 'Exemple photo', 'Ejemplo de foto')}</span>
    </ToolImageComparison>;
  }
  if (motion) return <CutoutMotion locale={locale} color={color} onClose={() => setMotion(false)} />;
  return <div className={styles.example}>
    <CutoutIllustration locale={locale} color={color} hero={hero} />
    <button type="button" className={styles.play} onClick={() => setMotion(true)}>
      <Play size={14} fill="currentColor" aria-hidden />
      {localize('Play example', 'Voir la vidéo', 'Ver ejemplo')} · 2 s
    </button>
  </div>;
}
