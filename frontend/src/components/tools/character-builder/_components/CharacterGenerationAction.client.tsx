'use client';

import { Loader2, Sparkles } from 'lucide-react';
import { currencyLocale } from '@/i18n/currency-locale';
import { getCharacterFormatResolution } from '@/lib/character-builder';
import type { StudioLocale } from '@/lib/character-studio-catalog';
import type { CharacterBuilderState } from '@/types/character-builder';
import type { CharacterPriceStatus } from '../_hooks/useCharacterBuilderPrice';
import type { StudioCopy } from '../_lib/character-studio-copy';

type Props = {
  state: CharacterBuilderState;
  labels: StudioCopy;
  locale: StudioLocale;
  guest: boolean;
  busy: boolean;
  price: number | null;
  priceStatus: CharacterPriceStatus;
  onRetryPrice?: () => void;
  canGenerate: boolean;
  onGenerate: (count: 1 | 4) => void;
};

export function CharacterGenerationAction({
  state, labels, locale, guest, busy, price, priceStatus, onRetryPrice, canGenerate, onGenerate,
}: Props) {
  return (
    <>
      {!guest && priceStatus === 'error' && (
        <div id="character-price-help" role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed">
          <p>{labels.priceIssue}</p>
          {onRetryPrice && <button type="button" onClick={onRetryPrice} className="mt-1 min-h-8 font-semibold underline underline-offset-4">{labels.retryPrice}</button>}
        </div>
      )}
      <button
        type="button"
        disabled={busy || !canGenerate}
        aria-busy={busy || undefined}
        aria-describedby={!guest && priceStatus === 'error' ? 'character-price-help' : undefined}
        onClick={() => onGenerate(1)}
        className="app-generation-action flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-brand px-3 py-3 text-left text-sm font-semibold text-on-brand transition hover:brightness-95 disabled:opacity-60"
      >
        <span className="flex min-w-0 items-center gap-2">
          {busy ? <Loader2 aria-hidden="true" size={17} className="shrink-0 animate-spin" /> : <Sparkles aria-hidden="true" size={17} className="shrink-0" />}
          <span>{guest ? labels.signInToCreate : busy
            ? labels.generating
            : state.outputMode === 'character-sheet'
              ? labels.generateSheet
              : state.characterId
                ? labels.generateLook
                : labels.generate}</span>
        </span>
        {(!guest || price != null) && <span role="status" aria-live="polite" aria-atomic="true" className="app-generation-price shrink-0 border-l border-current/30 pl-3 text-base font-semibold tabular-nums">
          <span className="sr-only">{labels.imagePrice} · {getCharacterFormatResolution(state.formatMode, state.qualityMode).toUpperCase()} : </span>
          {price == null ? (
            <span className="block max-w-24 whitespace-normal text-xs font-medium">{priceStatus === 'loading' ? labels.priceLoading : labels.priceUnavailable}</span>
          ) : new Intl.NumberFormat(currencyLocale(locale), { style: 'currency', currency: 'USD' }).format(price)}
        </span>}
      </button>
    </>
  );
}
