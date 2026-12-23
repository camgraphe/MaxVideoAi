'use client';
import type { ReactNode } from 'react';
import { ComposerGenerationQuote } from '@/components/composer/ComposerGenerationQuote.client';
import { GenerationActionHelp } from '@/components/composer/GenerationActionHelp.client';
import type { PromptAssistanceGenerationState } from '@/components/composer/PromptAssistanceComposer.client';
import type { AudioWorkspaceCopy } from '../copy';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import styles from './audio-creation.module.css';
import video from './audio-soundtrack.module.css';

export function AudioGenerationDock({
  canGenerate, copy, durationLabel, generationHint, onGenerate, priceLabel,
  quality, locale, milo, loading, error, retry,
}: {
  canGenerate: boolean;
  copy: AudioWorkspaceCopy;
  durationLabel: string | null;
  generationHint: string;
  onGenerate: () => void;
  priceLabel: string;
  locale: string;
  quality?: ReactNode;
  milo?: PromptAssistanceGenerationState;
  loading?: boolean;
  error?: string;
  retry?(): void;
}) {
  const hasPrice = Boolean(priceLabel && priceLabel !== '-');
  const text = audioCreationCopy(locale);
  const wait = !hasPrice && !loading && !error ? generationHint : undefined;
  return (
    <div className={`app-audio-generation-dock fixed bottom-0 left-0 right-0 z-30 border-t border-hairline bg-bg ${video.dock}`}>
      <div className={video.controls} data-composer-density="workspace">
        {quality}
        <div className={video.description}>
          {error ? <div role="alert">{error} <button type="button" onClick={retry}>{text.retry}</button></div> : null}
          {hasPrice ? <span>{generationHint}</span> : null}
          {durationLabel ? (<span aria-label={copy.pricing.durationEyebrow}>{durationLabel}</span>) : null}
        </div>
        <div className={`app-composer-submit ${styles.action}`}>
          <div className="app-generation-controls">
            <GenerationActionHelp hint={milo?.hint ?? null}>
              <button type="button" onClick={onGenerate} disabled={!canGenerate || !hasPrice}
                aria-disabled={milo?.blocked || undefined} className={`app-generation-action ${styles.generate}`}>
                <span className="app-generation-label">{text.generate}</span>
                <ComposerGenerationQuote workspace hasPrice={hasPrice} isPricing={Boolean(loading)} waitingLabel={wait}>
                  {hasPrice && <span className="app-generation-price">{priceLabel}</span>}
                </ComposerGenerationQuote>
              </button>
            </GenerationActionHelp>
          </div>
        </div>
      </div>
    </div>
  );
}
