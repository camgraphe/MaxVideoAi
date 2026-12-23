'use client';
import {
  AUDIO_AMBIENCE_DURATION_OPTIONS_SEC, AUDIO_INTENSITY_VALUES, AUDIO_LYRIA3_BPM_VALUES,
  AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC, AUDIO_MOOD_VALUES, AUDIO_SFX_DURATION_OPTIONS_SEC,
  AUDIO_SFX_MAX_PROMPT_LENGTH, AUDIO_SMALL_SFX_MAX_DURATION_SEC,
} from '@/lib/audio-generation';
import type { AudioCreationDraft, AudioCreationIntent } from '@/lib/audio-creation';
import { applyAudioDuration } from '@/lib/audio-quality-options';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioCreationGuide } from '../_lib/audio-creation-guide';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { audioSoundGuide, changeDirection, selectedDirection } from '../_lib/audio-sound-guide';
import { AudioDial } from './AudioDial.client';
import styles from './audio-creation.module.css';

type Props = {
  locale: string;
  intent: Exclude<AudioCreationIntent, 'voice'>;
  draft: AudioCreationDraft;
  copy: AudioCreationCopy;
  onChange(patch: Partial<AudioCreationDraft>): void;
  onArrangement?(target: 'music' | 'song'): void;
};

export function AudioSoundControls({ locale, intent, draft, copy, onChange, onArrangement }: Props) {
  const song = intent === 'song';
  const music = intent === 'music';
  const lengths = intent === 'sfx' ? AUDIO_SFX_DURATION_OPTIONS_SEC
    : intent === 'ambience' ? AUDIO_AMBIENCE_DURATION_OPTIONS_SEC.filter(
      sec => draft.soundModel !== 'stable-audio-3-small-sfx' || sec <= AUDIO_SMALL_SFX_MAX_DURATION_SEC,
    ) : AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC;
  const { moods } = audioCreationGuide(locale);
  const text = audioConsoleCopy(locale);
  const guide = audioSoundGuide(locale);
  const limit = intent === 'sfx' ? AUDIO_SFX_MAX_PROMPT_LENGTH : 2000;
  const variable = !song || Boolean(draft.soundModel);
  const durationLabel = song && draft.soundModel === 'minimax-music-3' ? copy.maximum : copy.duration;

  return <div className={styles.guidance}>
    {(music || song) && <div className={styles.arrangement}>
      {onArrangement && <div role="group" aria-label={guide.arrangement}>
        <button type="button" aria-pressed={music} onClick={() => onArrangement('music')}>{guide.instrumental}</button>
        <button type="button" aria-pressed={song} onClick={() => onArrangement('song')}>{guide.withVocals}</button>
      </div>}
      {music && <label className={styles.language}>
        <span>{copy.mood}</span>
        <select value={draft.mood} aria-label={copy.mood} onChange={event => onChange({ mood: event.target.value })}>
          {AUDIO_MOOD_VALUES.map(mood => <option key={mood} value={mood}>{moods[mood]}</option>)}
        </select>
      </label>}
    </div>}
    <div className={styles.soundTools}>
      {variable ? <div className={styles.soundDeck}>
        <AudioDial compact={!music} value={draft.durationSec} values={lengths} label={durationLabel}
          hint={intent === 'ambience' ? copy.ambienceHint : text.timer}
          format={v => v + ' s'} onChange={sec => onChange(applyAudioDuration(intent, draft, sec))} />
        {music && <AudioDial value={draft.bpm} values={AUDIO_LYRIA3_BPM_VALUES} label={copy.tempo} hint={text.beat}
          format={v => v + ' BPM'} onChange={bpm => onChange({ bpm })} />}
      </div> : <p className={styles.note}>{copy.fullSong}</p>}
      <div className={styles.directions}>
        {guide.options[intent].map(group => {
          const selected = selectedDirection(draft.prompt, group);
          return <div role="group" aria-label={group.label} key={group.label}>
            <span>{group.label}</span>
            <div>{group.values.map(value => {
              const next = changeDirection(draft.prompt, group, value);
              return <button type="button" key={value.id} aria-pressed={selected === value.id} title={value.text}
                disabled={next.length > limit} onClick={() => onChange({ prompt: next })}>{value.label}</button>;
            })}</div>
          </div>;
        })}
        {music && <div role="group" aria-label={guide.energy}>
          <span>{guide.energy}</span>
          <div>{AUDIO_INTENSITY_VALUES.map(value =>
            <button type="button" key={value} aria-pressed={value === draft.intensity}
              onClick={() => onChange({ intensity: value })}>{guide.levels[value]}</button>)}</div>
        </div>}
      </div>
    </div>
  </div>;
}
