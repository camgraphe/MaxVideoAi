import { ArrowRight } from 'lucide-react';
import type { UpscaleSize } from '@/lib/tools-upscale';
import { upscaleInspectorCopy } from '../_lib/upscale-inspector';
import styles from './upscale-inspector.module.css';

export function UpscaleDimensions({ locale, size, example = false, compact = false }: {
  locale: string; size: UpscaleSize; example?: boolean; compact?: boolean;
}) {
  const c = upscaleInspectorCopy(locale);
  const { sourceWidth, sourceHeight, width, height } = size;
  if (![sourceWidth, sourceHeight, width, height].every(n => Number.isSafeInteger(n) && n > 0)) return null;
  return <div className={compact ? styles.smallSize : styles.size} aria-live="polite" aria-atomic="true" data-output-size>
    <div><strong>{sourceWidth} × {sourceHeight}</strong><span>{example ? c.sample : c.input}</span></div>
    <ArrowRight aria-hidden="true" size={compact ? 16 : 20} strokeWidth={1.4} />
    <div><strong>{width} × {height}</strong><span>{c.output}</span></div>
  </div>;
}
