'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CutoutIllustration } from '../_components/CutoutIllustration.client';
import { backgroundColorLabels, backgroundSwatch } from '../_lib/background-swatches';
import styles from '../_components/cutout.module.css';

const presets = ['Transparent', 'Green', 'White', 'Black'] as const;

export function CutoutGuideDemo({ locale }: { locale: string }) {
  const [color, setColor] = useState<typeof presets[number]>('Transparent');
  const labels = backgroundColorLabels(locale);
  const action = locale === 'fr' ? 'Utiliser ce fond' : locale === 'es' ? 'Usar este fondo' : 'Use this background';
  return <div className={styles.demo}>
    <CutoutIllustration locale={locale} color={color} hero />
    <div className={styles.palette}>
      <div role="group" aria-label={locale === 'fr' ? 'Fond' : locale === 'es' ? 'Fondo' : 'Background'}>
        {presets.map(value => (
          <button type="button" key={value} aria-label={labels[value]} title={labels[value]}
            aria-pressed={value === color} onClick={() => setColor(value)}>
            <span style={{ background: backgroundSwatch(value, 10) }} />
          </button>
        ))}
      </div>
      <Link href={`/app/tools/background-removal?lang=${locale}&background=${color}`} prefetch={false}
        data-analytics-event="tool_cta_click" data-analytics-tool-name="background-removal"
        data-analytics-tool-surface="public" data-analytics-cta-location="example">
        {action}<ArrowUpRight size={17} aria-hidden />
      </Link>
    </div>
  </div>;
}
