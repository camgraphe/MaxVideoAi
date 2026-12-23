'use client';
import { useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import Image from 'next/image';
import type { BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { backgroundSwatch } from '../_lib/background-swatches';
import styles from './cutout.module.css';

type Props = { locale: string; color: Color; hero?: boolean };

/** A two-layer illustration. No sample URL may enter an upload, quote or generation. */
export function CutoutIllustration({ locale, color, hero = false }: Props) {
  const [split, setSplit] = useState(41);
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const sizes = hero ? '(max-width: 930px) 95vw, (max-width: 1400px) 52vw, 710px'
    : '(max-width: 760px) 100vw, (max-width: 1350px) 68vw, 1080px';
  return (
    <div className={styles.frame} style={{ background: backgroundSwatch(color, 28) }}>
      <div className={styles.environment} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
        <Image src="/assets/tools/atelier-v1/rink.webp" alt="" fill sizes={sizes} loading="eager" draggable={false} />
      </div>
      <Image src="/assets/tools/atelier-v1/derby.webp" alt={localize('A roller derby skater leans into a turn.',
        'Une patineuse de roller derby se penche dans un virage.', 'Una patinadora de roller derby toma una curva.')}
        fill sizes={sizes} fetchPriority="high" loading="eager" draggable={false} />
      <input type="range" min={0} max={100} value={split} onChange={event => setSplit(event.target.valueAsNumber)}
        className={styles.range} aria-label={localize('Compare the backgrounds', 'Comparer les fonds', 'Comparar los fondos')}
        aria-valuetext={localize(`${split}% original background`, `${split} % du fond d’origine`, `${split} % del fondo original`)} />
      <div className={styles.divider} style={{ left: split + '%' }} aria-hidden>
        <span style={{ left: `clamp(calc(21px - ${split}cqw), 0px, calc(${100 - split}cqw - 21px))` }}>
          <ChevronsLeftRight size={22} />
        </span>
      </div>
      {hero && <span className={styles.legend}>{localize('Interactive illustration', 'Illustration interactive', 'Ilustración interactiva')}</span>}
    </div>
  );
}
