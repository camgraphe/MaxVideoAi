import { Check } from 'lucide-react';
import { BACKGROUND_REMOVAL_STUDIO_COLORS } from '@/lib/tools-background-removal';
import type { BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { toolboxCopy } from '../../toolbox-copy';
import { backgroundColorLabels, backgroundSwatch } from '../_lib/background-swatches';
import styles from './cutout.module.css';

export function CutoutPalette({ locale, color, onChange }: { locale: string; color: Color; onChange: (value: Color) => void }) {
  const title = toolboxCopy(locale).background;
  const labels = backgroundColorLabels(locale);
  return (
    <div role="group" aria-label={title}>
      <div className={styles.label}><span>{title}</span><strong aria-live="polite">{labels[color]}</strong></div>
      <div className={styles.swatches}>
        {BACKGROUND_REMOVAL_STUDIO_COLORS.map(value => (
          <button type="button" key={value} aria-pressed={color === value} aria-label={labels[value]}
            title={labels[value]} onClick={() => onChange(value)}>
            <span style={{ background: backgroundSwatch(value, 12) }}>
              {color === value && <Check size={15} strokeWidth={3} aria-hidden />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
