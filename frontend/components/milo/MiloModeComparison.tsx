import { Check, Layers3, WandSparkles, Clapperboard, MessageCircle, Wallet } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { miloModes } from './milo-mode-copy';
import css from './milo-mode-comparison.module.css';

const modes = ['Lite', 'Standard', 'Max'] as const;
const icons = [WandSparkles, Clapperboard, Layers3];

type Props = {
  locale: AppLocale;
  simulated?: boolean;
  compact?: boolean;
  selected?: typeof modes[number];
};

// These are use cases, not exclusive permissions. Billing still comes from the account.
export function MiloModeComparison({ locale, simulated = false, compact = false, selected }: Props) {
  const copy = miloModes[locale];
  return <div className={css.comparison} data-milo-comparison="" data-compact={compact || undefined}>
    {!simulated && (compact ? <p className={css.intro}>{copy.creditPurpose}</p> :
      <dl className={css.costs} data-milo-costs="">
        <div>
          <dt><MessageCircle size={18} aria-hidden />{copy.assistantTitle}</dt>
          <dd>{copy.summary}</dd>
        </div>
        <div>
          <dt><Wallet size={18} aria-hidden />{copy.generationTitle}</dt>
          <dd>{copy.media}</dd>
        </div>
      </dl>
    )}
    <div className={css.list}>
      {modes.map((name, i) => {
        const Icon = icons[i];
        return <article key={name} className={css.mode} data-selected={selected === name || undefined}>
          <div className={css.heading}>
            <Icon size={20} strokeWidth={1.7} aria-hidden />
            <h3>{name}</h3>
          </div>
          <p className={css.purpose}>{copy.purpose[i]}</p>
          <p className={css.scope}>{copy.scope[i]}</p>
          <ul>{copy.checklists[i].map(task => <li key={task}>
            <Check size={16} strokeWidth={2.6} aria-hidden />{task}
          </li>)}</ul>
          {!simulated && <p className={css.funding}>{copy.funding[i]}</p>}
        </article>;
      })}
    </div>
    {!simulated && <div className={css.notes}><p>{copy.paidAnalysis}</p></div>}
  </div>;
}

export function MiloModesSection({ locale }: { locale: AppLocale }) {
  const copy = miloModes[locale];
  return <section className={css.section} aria-labelledby="milo-modes">
    <h2 id="milo-modes">{copy.title}</h2>
    <MiloModeComparison locale={locale} selected="Standard" />
  </section>;
}
