'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Image as ImageIcon, Maximize2, Play } from 'lucide-react';
import type { UpscaleMediaType } from '@/types/tools-upscale';
import { sampleUpscaleSize, upscaleGuideHref, upscaleInspectorCopy } from '../_lib/upscale-inspector';
import { UpscaleDimensions } from './UpscaleDimensions';
import { UpscaleLoupe } from './UpscaleLoupe.client';
import styles from './upscale-inspector.module.css';

export function UpscaleInspector({ locale, badge, title, body }: {
  locale: string; badge: string; title: string; body: string;
}) {
  const [kind, setKind] = useState<UpscaleMediaType>('image');
  const [factor, setFactor] = useState<2 | 4>(2);
  useEffect(() => {
    const selectKind = () => {
      if (window.location.hash === '#upscale-video') setKind('video');
      else if (!window.location.hash) setKind('image');
    };
    selectKind();
    window.addEventListener('hashchange', selectKind);
    return () => window.removeEventListener('hashchange', selectKind);
  }, []);
  const c = upscaleInspectorCopy(locale);
  const sample = sampleUpscaleSize('factor', factor);
  return (
    <section id="upscale-video" className={`container-page ${styles.hero}`}>
      <div className={styles.intro}>
        <span><Maximize2 size={14} aria-hidden="true" />{badge}</span>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      <div className={styles.options}>
        <div role="group" aria-label={c.kind}>
          <button type="button" aria-pressed={kind === 'image'} onClick={() => setKind('image')}>
            <ImageIcon size={19} aria-hidden="true" />{c.image}
          </button>
          <button type="button" aria-pressed={kind === 'video'} onClick={() => setKind('video')}>
            <Play size={18} aria-hidden="true" />{c.video}
          </button>
        </div>
        <div role="group" aria-label={c.factor}>
          {([2, 4] as const).map(value => (
            <button type="button" key={value} aria-pressed={factor === value} onClick={() => setFactor(value)}>{value}×</button>
          ))}
        </div>
      </div>
      <UpscaleLoupe key={kind} locale={locale} kind={kind} scale={factor} />
      <div className={styles.actions}>
        <UpscaleDimensions locale={locale} size={sample} example />
        <a href={upscaleGuideHref(locale, kind, factor)} data-analytics-event="tool_cta_click" data-analytics-tool-name="upscale"
          data-analytics-tool-surface="public" data-analytics-cta-location="upscale_inspector">
          {kind === 'image' ? c.startImage : c.startVideo} <ArrowRight size={20} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
