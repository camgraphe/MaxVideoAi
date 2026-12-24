'use client';

import { ImageIcon, Video } from 'lucide-react';
import { toolboxCopy } from '../../toolbox-copy';
import styles from './cutout.module.css';

export type CutoutKind = 'video' | 'image';

export function CutoutModeSwitch({ locale, kind, disabled, onChange }: {
  locale: string;
  kind: CutoutKind;
  disabled?: boolean;
  onChange: (kind: CutoutKind) => void;
}) {
  const copy = toolboxCopy(locale);
  return (
    <div role="group" aria-label={copy.source} className={styles.kind} data-cutout-kind={kind}>
      {(['video', 'image'] as const).map(value => {
        const Icon = value === 'video' ? Video : ImageIcon;
        return (
          <button key={value} type="button" aria-pressed={kind === value} disabled={disabled}
            onClick={() => { if (kind !== value) onChange(value); }}>
            <Icon size={17} aria-hidden />{copy[value]}
          </button>
        );
      })}
    </div>
  );
}
