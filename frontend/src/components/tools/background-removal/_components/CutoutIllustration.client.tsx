'use client';

import Image from 'next/image';
import type { BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { ToolImageComparison } from '../../ToolImageComparison.client';
import { backgroundSwatch } from '../_lib/background-swatches';
import '../../tool-image-comparison.css';
import styles from './cutout.module.css';

type Props = { locale: string; color: Color; hero?: boolean };

/** A two-layer illustration. No sample URL may enter an upload, quote or generation. */
export function CutoutIllustration({ locale, color, hero = false }: Props) {
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const sizes = hero ? '(max-width: 930px) 95vw, (max-width: 1400px) 52vw, 710px'
    : '(max-width: 760px) 100vw, (max-width: 1350px) 68vw, 1080px';
  return (
    <ToolImageComparison className={styles.frame} background={backgroundSwatch(color, 28)} initial={41}
      label={localize('Compare the backgrounds', 'Comparer les fonds', 'Comparar los fondos')}
      valueText={localize('{percent}% original background', '{percent} % du fond d’origine', '{percent} % del fondo original')}
      before={<Image src="/assets/tools/atelier-v1/rink.webp" alt="" fill sizes={sizes} loading="eager" draggable={false} />}>
      <Image src="/assets/tools/atelier-v1/derby.webp" alt={localize('A roller derby skater leans into a turn.',
        'Une patineuse de roller derby se penche dans un virage.', 'Una patinadora de roller derby toma una curva.')}
        fill sizes={sizes} fetchPriority="high" loading="eager" draggable={false} />
      {hero && <span className={styles.legend}>{localize('Interactive illustration', 'Illustration interactive', 'Ilustración interactiva')}</span>}
    </ToolImageComparison>
  );
}
