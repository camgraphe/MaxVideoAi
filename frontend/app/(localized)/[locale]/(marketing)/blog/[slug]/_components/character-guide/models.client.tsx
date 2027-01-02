'use client';

import { useState } from 'react';
import { ArrowUpRight, Image as Frame, LayoutGrid, Mic, UserRound } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { GuideCopy } from './en';
import s from './guide.module.css';

// Filters refer to the specific setup linked in each row, not every mode of that model.
const rows = [
  ['happywan', 'HappyWan', 'happywan', '2–45', 'ref2v', [1, 2]],
  ['seedance', 'Seedance 2.6', 'seedance-2-6', '4–30', 'ref2v', [1, 2]],
  ['wan', 'Wan 3', 'wan-3', '2–30', 'ref2v', [1, 2]],
  ['prime', 'Wan 3 Prime', 'wan-3-prime', '2–30', 'ref2v', [1, 2]],
  ['kling', 'Kling 4.0', 'kling-v4', '3–30', 'ref2v', [1, 3]],
  ['preview', 'Kling 4.5 Preview', 'kling-v4-5-preview', '3–45', 'i2v', [3]],
  ['previous', 'Seedance 2.5', 'seedance-2-5', '4–30', 'i2v', [3]],
  ['minimax', 'MiniMax H3 Max', 'minimax-h3-max', '5–15', 'ref2v', [1, 2, 3]],
] as const;
const icons = [LayoutGrid, UserRound, Mic, Frame];
type Copy = Pick<GuideCopy, 'filters' | 'columns' | 'uses' | 'modes' | 'try'>;

export function Models({ copy, locale, modelPath }: { copy: Copy; locale: AppLocale; modelPath: string }) {
  const [filter, setFilter] = useState(0);
  return (
    <>
      <div className={s.filters} role="group" aria-label={copy.columns[1]}>
        {copy.filters.map((name, i) => {
          const Icon = icons[i];
          return (
            <button type="button" key={name} onClick={() => setFilter(i)} aria-pressed={i === filter}>
              <Icon size={16} aria-hidden />
              {name}
            </button>
          );
        })}
      </div>
      <table className={s.table} aria-labelledby="models-heading">
        <thead>
          <tr>
            {copy.columns.map((name) => (
              <th scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, name, slug, duration, mode, options]) => (
            <tr key={slug} hidden={filter !== 0 && !options.some((i) => i === filter)}>
              <th scope="row">
                <a href={modelPath + '/' + slug}>{name}</a>
                <span>{copy.modes[mode === 'ref2v' ? 0 : 1]}</span>
              </th>
              <td>{copy.uses[key]}</td>
              <td>{duration} s</td>
              <td>
                <a
                  href={'/app?engine=' + slug + '&mode=' + mode + '&lang=' + locale}
                  aria-label={copy.try + ' ' + name}
                  data-analytics-event="tool_cta_click"
                  data-analytics-cta-location="blog_character_guide_models"
                  data-analytics-tool-name={slug}
                  data-analytics-tool-surface="public"
                >
                  {copy.try}
                  <ArrowUpRight size={16} aria-hidden />
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
