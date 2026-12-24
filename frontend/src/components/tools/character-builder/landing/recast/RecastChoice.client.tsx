'use client';

import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { RECAST_METHODS, type RecastMethod } from '@/lib/character-studio-recast-format';
import { recastMethodCopy } from '../../_lib/recast-method-copy';
import type { RecastGuide } from './recast-guide';
import styles from './recast-guide.module.css';

export function RecastChoice({ locale, copy }: {
  locale: AppLocale; copy: Pick<RecastGuide, 'performance' | 'match' | 'direct' | 'open'>;
}) {
  const [method, select] = useState<RecastMethod>('match');
  const labels = recastMethodCopy(locale);
  const search = new URLSearchParams({ mode: 'recast', take: method, lang: locale });
  return (
    <div className={styles.choice}>
      <fieldset>
        <legend className="sr-only">{copy.performance}</legend>
        {RECAST_METHODS.map(id => (
          <label key={id}>
            <input type="radio" name="take" className="sr-only" value={id} checked={method === id}
              onChange={() => select(id)} />
            <span aria-hidden>{method === id ? <Check size={16} strokeWidth={2.25} /> : null}</span>
            <span><strong>{labels[id]}</strong>{copy[id]}</span>
          </label>
        ))}
      </fieldset>
      <a href={`/app/tools/character-builder?${search}`} data-analytics-event="tool_cta_click"
        data-analytics-tool-name="recast" data-analytics-tool-surface="public" data-analytics-cta-location="recast_hero">
        {copy.open} <ArrowRight size={19} aria-hidden />
      </a>
    </div>
  );
}
