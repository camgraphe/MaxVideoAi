'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ButtonLink } from '@/components/ui/Button';
import { CutoutExample } from '../_components/CutoutExample.client';
import { CutoutModeSwitch, type CutoutKind } from '../_components/CutoutModeSwitch.client';
import { backgroundColorLabels, backgroundSwatch } from '../_lib/background-swatches';
import styles from '../_components/cutout.module.css';

const presets = ['Transparent', 'Green', 'White', 'Black'] as const;

export function CutoutGuideDemo({ locale, primary, secondary, children }: {
  locale: string; primary: string; secondary: string; children: ReactNode;
}) {
  const [kind, setKind] = useState<CutoutKind>('video');
  const [color, setColor] = useState<typeof presets[number]>('Transparent');
  const labels = backgroundColorLabels(locale);
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const photo = kind === 'image';
  const action = photo ? localize('Open photo editor', 'Ouvrir l’éditeur photo', 'Abrir editor de fotos') : primary;
  const href = `/app/tools/background-removal?lang=${locale}&background=${color}${photo ? '&kind=image' : ''}`;
  const format = photo ? 'PNG' : color === 'Transparent' ? 'WebM · VP9' : 'MP4 · H.264';
  return <>
    <div className={styles.guideText}>
      {children}
      <div className={styles.guideOptions}>
        <CutoutModeSwitch kind={kind} locale={locale} onChange={setKind} />
        <p aria-live="polite">{photo ? 'JPG, PNG, WebP' : 'MP4, MOV, WebM · 60 s max'}</p>
      </div>
      <div className={styles.guideActions}>
        <ButtonLink href={href} linkComponent={Link} size="lg" className="cutout-primary !bg-[#dab17b] !bg-none !text-slate-950 hover:!bg-[#e6c699]"
          data-analytics-event="tool_cta_click" data-analytics-tool-name="background-removal"
          data-analytics-tool-surface="public" data-analytics-cta-location="example">
          {action}<ArrowRight className="h-4 w-4" aria-hidden />
        </ButtonLink>
        <Link href="/tools" prefetch={false}>{secondary}</Link>
      </div>
    </div>
    <div className={styles.demo}>
      <CutoutExample key={kind} locale={locale} color={color} photo={photo} hero />
      <div className={styles.palette}>
        <div role="group" aria-label={localize('Background', 'Fond', 'Fondo')}>
          {presets.map(value => (
            <button type="button" key={value} aria-label={labels[value]} title={labels[value]}
              aria-pressed={value === color} onClick={() => setColor(value)}>
              <span style={{ background: backgroundSwatch(value, 10) }} />
            </button>
          ))}
        </div>
        <span className={styles.outputHint} aria-live="polite">{labels[color]} · {format}</span>
      </div>
    </div>
  </>;
}
