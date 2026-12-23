'use client';

import { useRef } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { AudioCreationDraft, AudioCreationIntent } from '@/lib/audio-creation';
import {
  AUDIO_SMALL_SFX_MAX_DURATION_SEC, AUDIO_SOUND_ROUTES, DEFAULT_MP3_SPEECH_KBPS,
  voiceMp3Rates, type AudioMusicModel,
} from '@/lib/audio-generation';
import { audioQualityOptions } from '@/lib/audio-quality-options';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { AudioVoicePicker } from './AudioVoicePicker.client';
import styles from './audio-creation.module.css';

export type AudioPricePair = { price?: string | null; comparison?: string | null; comparisonHigher?: boolean };

type Props = AudioPricePair & {
  lyria4Enabled?: boolean;
  draft: AudioCreationDraft; intent: AudioCreationIntent; locale: string; copy: AudioCreationCopy;
  onChange(patch: Partial<AudioCreationDraft>): void;
};

function ExpertPicker({ intent, draft, copy, onChange, lyria4Enabled }: Props) {
  if (intent === 'voice') return <AudioVoicePicker part="model" value={draft}
    hasSample={Boolean(draft.reference || draft.referenceRequired)} copy={copy} onChange={onChange} />;
  if (intent === 'music') return <label><span className="sr-only">{copy.model}</span>
    <select aria-label={copy.model} value={draft.musicModel} onChange={event => {
      const musicModel = event.target.value as AudioMusicModel;
      onChange({ musicModel,
        ...(musicModel === 'lyria-3.5' || musicModel === 'lyria-4' ? { qualityMusicModel:musicModel } : {}),
        ...(musicModel === 'clip' ? { durationSec: 30 } : {}) });
    }}>
      {(lyria4Enabled || draft.musicModel === 'lyria-4') && <option value="lyria-4" disabled={!lyria4Enabled}>Lyria 4</option>}
      <option value="lyria-3.5">Lyria 3.5</option>
      <option value="clip">{copy.musicClip} · {copy.musicClipMeta}</option>
      <option value="pro">{copy.musicPro}</option>
    </select>
  </label>;
  const options = intent === 'song' ? ['minimax-music-3','ace-step'] as const : ['stable-audio-3','stable-audio-3-small-sfx'] as const;
  return <label><span className="sr-only">{copy.model}</span>
    <select aria-label={copy.model} value={draft.soundModel ?? ''}
      onChange={event => onChange({ soundModel: options.find(item => item === event.target.value) })}>
      {options.map(item => <option key={item} value={item}
        disabled={item === 'stable-audio-3-small-sfx' && draft.durationSec > AUDIO_SMALL_SFX_MAX_DURATION_SEC}>
        {AUDIO_SOUND_ROUTES[item].label}
      </option>)}
      <option value="">{copy.models[intent]}</option>
    </select>
  </label>;
}

export function AudioQualityControl(props: Props) {
  const { draft, intent, locale, onChange, price, comparison, comparisonHigher } = props;
  const text = audioConsoleCopy(locale);
  const plan = audioQualityOptions(intent, draft);
  const details = useRef<HTMLDetailsElement>(null);
  const dismiss = () => {
    if (!details.current?.open) return;
    details.current.open = false;
    details.current.querySelector('summary')?.focus({ preventScroll: true });
  };
  const change = (patch: Partial<AudioCreationDraft>) => {
    dismiss();
    onChange({
      ...patch,
      ...(patch.voiceModel === 'seed-1.5' && draft.outputFormat === 'pcm' ? { outputFormat: 'mp3' } : {}),
      ...(patch.voiceModel && voiceMp3Rates(patch.voiceModel).length > 0 && !voiceMp3Rates(patch.voiceModel).includes(draft.voiceBitrateKbps)
        ? { voiceBitrateKbps: DEFAULT_MP3_SPEECH_KBPS } : {}),
    });
  };
  return <div className={styles.quality}>
    {plan ? <AudioQualityButtons locale={locale} price={price} comparison={comparison} comparisonHigher={comparisonHigher}
      quality={plan.choice === 'quality'} ecoAvailable={Boolean(plan.eco)}
      onChoose={quality => { const patch = quality ? plan.quality : plan.eco; if (patch) change(patch); }} />
      : <span className={styles.legacy}>{text.original}</span>}
    <details className={styles.expert} ref={details}
      onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}>
      <summary title={text.technical} aria-label={text.technical}><SlidersHorizontal size={17} aria-hidden /></summary>
      <div><span>{props.copy.model}</span><ExpertPicker {...props} onChange={change} /></div>
    </details>
  </div>;
}

export function AudioQualityButtons({ quality, onChoose, locale, price, comparison, comparisonHigher,
  ecoAvailable = true, titles }: AudioPricePair & {
    quality: boolean; onChoose(value: boolean): void; locale: string; ecoAvailable?: boolean;
    titles?: {quality: string; eco: string};
  }) {
  const text = audioConsoleCopy(locale);
  const reverse = price && comparison && price !== comparison && comparisonHigher === quality;
  return <div role="group" aria-label={text.rate} className={styles.choices}>
      {(['quality','eco'] as const).map(tier => {
        const active = (tier === 'quality') === quality;
        const supported = tier === 'quality' || ecoAvailable;
        const unavailable = !supported || (!active && comparison === null);
        const value = active ? price : comparison;
        const detail = !supported ? text.limit : unavailable ? text.unavailable : comparison === price ? null : value;
        return <button type="button" className={styles.choice} key={tier} title={titles?.[tier]} aria-pressed={active} disabled={unavailable}
          onClick={() => { if (!active && supported) onChoose(tier === 'quality'); }}>
          <span>{tier === 'eco' && reverse ? text.other : text[tier]}</span>
          {detail && <small>{detail}</small>}
        </button>;
      })}
      {price && price === comparison && <small className={styles.equal}>{text.samePrice}</small>}
    </div>;
}
