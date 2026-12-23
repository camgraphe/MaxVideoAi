'use client';
import { RotateCcw } from 'lucide-react';
import {
  acceptsVoiceSample, AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES, AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES,
  DEFAULT_MP3_SPEECH_KBPS, isElevenVoice, voiceMp3Rates,
} from '@/lib/audio-generation';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { AudioDial } from './AudioDial.client';
import styles from './audio-creation.module.css';

export function AudioVoiceSettings({ draft, locale, copy, onChange }: {
  draft: AudioCreationDraft; locale: string; copy: AudioCreationCopy; onChange(patch: Partial<AudioCreationDraft>): void;
}) {
  const eleven = isElevenVoice(draft.voiceModel);
  const usesSeed = acceptsVoiceSample(draft.voiceModel);
  const text = audioConsoleCopy(locale);
  const rates = voiceMp3Rates(draft.voiceModel);
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const rate = rates.length > 0 && <AudioDial value={draft.voiceBitrateKbps ?? DEFAULT_MP3_SPEECH_KBPS}
    values={rates} label={text.bitrate} hint={text.rateHint} format={v => v + ' kb/s'} onChange={voiceBitrateKbps => onChange({ voiceBitrateKbps })} />;
  if (draft.voiceModel === 'qwen3-1.7b') return null;
  const reset = () => onChange({
    ...(eleven ? { elevenStability: .5, elevenSimilarityBoost: .75 } : { speed: 1, volume: 1, pitch: 0 }),
    ...(rates.length ? { voiceBitrateKbps: DEFAULT_MP3_SPEECH_KBPS } : {}),
  });
  return <>
    {(!draft.referenceRequired || draft.reference) && <div className={styles.dials} role="group" aria-label={copy.options}>
      {eleven ? <>
        <AudioDial label={copy.stability} hint={text.stability} value={draft.elevenStability} format={percent}
          onChange={elevenStability => onChange({ elevenStability })} />
        <AudioDial label={text.similarity} hint={text.likeness} value={draft.elevenSimilarityBoost} format={percent}
          onChange={elevenSimilarityBoost => onChange({ elevenSimilarityBoost })} />
        {rate}
      </> : <>
        <AudioDial label={copy.speed} hint={text.speed} value={draft.speed} min={.5} max={2} format={v => v.toLocaleString(locale) + '×'}
          onChange={speed => onChange({ speed })} />
        <AudioDial label={copy.volume} hint={text.level} value={draft.volume} min={.5} max={2} format={percent}
          onChange={volume => onChange({ volume })} />
        <AudioDial label={copy.pitch} hint={text.pitch} value={draft.pitch} min={-12} max={12} step={1} format={v => (v > 0 ? '+' : '') + v}
          onChange={pitch => onChange({ pitch })} />
      </>}
      <button type="button" className={styles.reset} title={text.reset} aria-label={text.reset} onClick={reset}><RotateCcw size={15} aria-hidden /></button>
    </div>}
    {usesSeed ? <div className={styles.directionRow}>
      {([{ field: 'voiceDelivery', label: copy.delivery, options: copy.deliveryLabels },
        { field: 'voiceProfile', label: copy.voiceProfile, options: copy.profileLabels }] as const).map(({ field, label, options }) => (
        <label key={field}>{label}
          <select aria-label={label} value={draft[field]} onChange={event => onChange({ [field]: event.target.value })}>
            {Object.entries(options).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
      ))}
      <details className={styles.advanced}>
        <summary>{copy.format}</summary>
        <div className={styles.settings}>
          <label>{copy.format}
            <select value={draft.outputFormat} onChange={event => onChange({ outputFormat: event.target.value,
              ...(event.target.value === 'ogg_opus' ? { sampleRate:48000 } : {}) })}>
              {AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES.filter(value => draft.voiceModel !== 'seed-1.5' || value !== 'pcm')
                .map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}
            </select>
          </label>
          <label>{copy.sampleRate}
            <select value={draft.sampleRate} disabled={draft.outputFormat === 'ogg_opus'}
              onChange={event => onChange({ sampleRate: Number(event.target.value) })}>
              {AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES.map(value => <option key={value} value={value}>{value / 1000} kHz</option>)}
            </select>
          </label>
        </div>
      </details>
    </div> : !eleven && <details className={styles.advanced}><summary>{text.output}</summary>{rate}</details>}
  </>;
}
