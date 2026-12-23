'use client';
import { useId, useState } from 'react';
import { Info, X } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy;
  boardPrice?: string;
  editPrice: string;
  bundle: boolean;
  scriptView: boolean;
  onRetry: () => void;
  unavailable: boolean;
};

/** A selection of several panels is a single provider operation. The exact
 * price above the form and the submission both come from the same quote. */
export function StoryboardRates({ copy, boardPrice, editPrice, bundle, scriptView, onRetry, unavailable }: Props) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  return <div className={s.rates} data-board-rates>
    <button className={s.rateSummary} type="button" aria-expanded={expanded} aria-controls={panelId}
      onClick={() => setExpanded(!expanded)} title={copy.priceDetails}>
      {boardPrice ? <><span>{copy.boardRate} <strong>{boardPrice}</strong></span>
        <span>{copy.revisionRate} <strong>{editPrice}</strong></span></> :
        <><span>{copy.editTotal} <strong>{editPrice}</strong></span>
          {scriptView && <span>{copy.freePrompt}</span>}</>}
      {expanded ? <X size={15}/> : <Info size={15}/>}
      <span className="sr-only">{copy.priceDetails}</span>
    </button>
    <div id={panelId} hidden={!expanded} className={s.rateInfo}>
      <p>{boardPrice ? copy.afterRender : copy.onePrice}</p>
      {bundle && boardPrice && <p>{copy.firstFrameRate}</p>}
      <p>{copy.freeChanges}</p>
    </div>
    {unavailable && <p className={s.rateError} role="status">{copy.priceUnavailable}
      <button type="button" className="underline" onClick={onRetry}>{copy.retryPrice}</button>
    </p>}
  </div>;
}
