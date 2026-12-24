'use client';
import { useId, useState } from 'react';
import { Info, X } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { useStoryboardPricing } from '../_hooks/useStoryboardPricing';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy;
  boardPrice?: string;
  dimensions?: { sheet: string; shot: string };
  editPrice: string;
  quantity: number;
  count: number;
  editRate: ReturnType<typeof useStoryboardPricing>['editRate'];
  showRates: () => void;
  scriptView: boolean;
  showEditPrice?: boolean;
  separatePrice?: string | null;
  onRetry: () => void;
  unavailable: boolean;
};

/** A selection of several panels is a single provider operation. The exact
 * price above the form and the submission both come from the same quote. */
export function StoryboardRates({ copy, boardPrice, dimensions, editPrice, quantity, count, editRate, showRates,
  scriptView, showEditPrice, separatePrice, onRetry, unavailable }: Props) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const label = (n: number) => !n ? copy.wholeRate : n === 1 ? copy.revisionRate :
    n === 2 ? copy.pairRate : copy.rateGroup.replace('{count}', String(n));
  const price = (n: number) => boardPrice === '—' ? '—' : editRate(n).priceLabel;
  const options = [1, 2, 3, 4].filter(n => n < count && editRate(n).selection);
  const failed = unavailable || (boardPrice && editRate(2).unavailable) ||
    (expanded && [...options, 0].some(n => editRate(n).unavailable));
  return <div className={s.rates} data-board-rates>
    <button className={s.rateSummary} data-compare={Boolean(boardPrice)} type="button" aria-expanded={expanded} aria-controls={panelId}
      onClick={() => { if (!expanded) showRates(); setExpanded(!expanded); }} title={copy.priceDetails}>
      {boardPrice ? <><span>{copy.boardRate} <strong>{boardPrice}</strong></span>
        <span>{copy.editRateOne} <strong>{editPrice}</strong></span>
        <span>{copy.editRateTwo} <strong>{price(2)}</strong></span></> :
        <><span className={scriptView || unavailable || showEditPrice ? undefined : 'sr-only'} aria-live="polite">
            {copy.editTotal} · {label(quantity)} <strong>{editPrice}</strong></span>
          {scriptView ? <span>{copy.freePrompt}</span> : !unavailable && !showEditPrice && <span>
            {separatePrice ? copy.separatePrice.replace('{count}', String(quantity)).replace('{total}', separatePrice)
              : !quantity ? copy.originalKept : quantity === 1 ? copy.freeChanges : copy.onePrice}
          </span>}</>}
      {expanded ? <X size={15}/> : <Info size={15}/>}
      <span className="sr-only">{copy.priceDetails}</span>
    </button>
    <div id={panelId} hidden={!expanded} className={s.rateInfo}>
      <p>{copy.afterRender}</p>
      {dimensions && <p>{copy.sheetDimensions.replace('{sheet}', dimensions.sheet).replace('{shot}', dimensions.shot)}</p>}
      {expanded && <dl className={s.rateTable}>
        {[...options, 0].map(n => <div key={n} data-current={!boardPrice && (options.includes(quantity) ? quantity : 0) === n}>
          <dt>{n || options.length + 1 === count ? label(n) : copy.rateGroup.replace('{count}', `${options.length + 1}–${count}`)}</dt>
          <dd>{price(n)}</dd>
        </div>)}
      </dl>}
      <p>{copy.freeChanges}</p>
    </div>
    {failed && <p className={s.rateError} role="status">{copy.priceUnavailable}
      <button type="button" className="underline" onClick={onRetry}>{copy.retryPrice}</button>
    </p>}
  </div>;
}
