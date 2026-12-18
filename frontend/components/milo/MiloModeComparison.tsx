import type { AppLocale } from '@/i18n/locales';
import { miloModes } from './milo-mode-copy';
import css from './milo-mode-comparison.module.css';

const modes = ['Lite','Standard','Max'] as const;

type Props = {
  locale: AppLocale;
  simulated?: boolean;
  selected?: typeof modes[number];
};

// Describe suitable requests rather than promising different tool permissions.
// The wallet and launch terms continue to come from the account status, never this table.
export function MiloModeComparison({ locale, simulated=false, selected }: Props) {
  const copy = miloModes[locale];
  return <div className={css.comparison} data-milo-comparison="" data-compact={!!selected||undefined}>
    <table className={css.table}>
      <caption>{copy.summary}</caption>
      <thead><tr>
        <th scope="col" className={css.label}>Milo</th>
        {modes.map(name=><th key={name} scope="col" data-selected={selected===name||undefined}>{name}</th>)}
      </tr></thead>
      <tbody>{copy.rows.map(([topic,...examples])=><tr key={topic}>
        <th scope="row">{topic}</th>
        {examples.map((text,i)=><td key={modes[i]} data-selected={selected===modes[i]||undefined}>{text}</td>)}
      </tr>)}</tbody>
    </table>
    <div className={css.notes}>
      <p>{copy.common}</p>
      {!simulated&&<p>{copy.media}</p>}
    </div>
  </div>;
}

export function MiloModesSection({locale}: {locale:AppLocale}) {
  const copy=miloModes[locale];
  return <section className={css.section} aria-labelledby="milo-modes">
    <h2 id="milo-modes">{copy.title}</h2>
    <MiloModeComparison locale={locale}/>
  </section>;
}
