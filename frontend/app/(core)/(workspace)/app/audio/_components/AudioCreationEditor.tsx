'use client';
import { useRef } from 'react';
import { AudioLines } from 'lucide-react';
import { PromptAssistanceComposer, type PromptAssistanceGenerationState } from '@/components/composer/PromptAssistanceComposer.client';
import { audioAssistanceContext } from '@/lib/prompt-assistance/client-context';
import { PROMPT_ASSISTANCE_PREVIEW } from '@/lib/prompt-assistance/preview-state';
import { AudioVoicePicker } from './AudioVoicePicker.client';
import { findElevenVoice } from '@/lib/audio-eleven-voices';
import {
  AUDIO_AMBIENCE_DURATION_OPTIONS_SEC,
  AUDIO_LYRIA3_BPM_VALUES,
  AUDIO_LYRIA3_CLIP_DURATION_OPTIONS_SEC,
  AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC,
  acceptsVoiceSample, AUDIO_SOUND_ROUTES, AUDIO_VOICE_MODEL_LABELS, isElevenVoice,
  AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES,
  AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES,
  AUDIO_SFX_DURATION_OPTIONS_SEC,
  AUDIO_SFX_MAX_PROMPT_LENGTH,
} from '@/lib/audio-generation';
import type { AudioCreationDraft, AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioSourcePreview } from './AudioSourcePreview.client';
import { AudioVoicePreview } from './AudioVoicePreview.client';
import styles from './audio-creation.module.css';

type Props = { locale?:string; assistanceAccountId?: string | null; intent: AudioCreationIntent; draft: AudioCreationDraft; copy: AudioCreationCopy; onChange: (patch: Partial<AudioCreationDraft>) => void; onFile: (file: File) => void; uploading: boolean; onLibrary: () => void; onGenerationStateChange?: (state:PromptAssistanceGenerationState)=>void };
export function AudioCreationEditor({ locale='en', assistanceAccountId, intent, draft, copy, onChange, onFile, uploading, onLibrary, onGenerationStateChange }: Props) {
  const assistanceEnabled = PROMPT_ASSISTANCE_PREVIEW && assistanceAccountId !== undefined;
  const input = useRef<HTMLInputElement>(null);
  const focusImport = useRef(false);
  const eleven = isElevenVoice(draft.voiceModel);
  const qwen = draft.voiceModel === 'qwen3-1.7b';
  const supportsSample = acceptsVoiceSample(draft.voiceModel);
  const modernSong = intent === 'song' && draft.soundModel === 'minimax-music-3';
  const elevenVoice = findElevenVoice(draft.elevenVoiceId);
  const spoken = intent === 'voice';
  const song = intent === 'song';
  const key = spoken ? 'script' : 'prompt';
  const title = spoken ? copy.script : song || intent === 'music' ? copy.style : copy.prompt;
  const hint = spoken ? copy.scriptHint : song ? copy.styleHint : intent === 'sfx' ? copy.sfxPromptHint : copy.promptHint;
  const max = spoken ? 5000 : intent === 'sfx' ? AUDIO_SFX_MAX_PROMPT_LENGTH : 2000;
  const modelName = intent === 'voice'
    ? AUDIO_VOICE_MODEL_LABELS[draft.voiceModel]
    : intent === 'music' ? draft.musicModel === 'lyria-3.5' ? 'Google Lyria 3.5' : draft.musicModel === 'pro' ? copy.musicPro : copy.musicClip
    : draft.soundModel ? AUDIO_SOUND_ROUTES[draft.soundModel].label : intent === 'song' ? copy.models.song
      : intent === 'sfx' ? copy.models.sfx
        : copy.models.ambience;
  const alternative = song ? 'minimax-music-3' : 'stable-audio-3';
  const writing = (
<div className={styles.writing}>
      <div className={styles.fieldHeading}><label htmlFor="audio-creation-text">{title}</label><span>{draft[key].length}/{max}</span></div>
      <textarea id="audio-creation-text" aria-describedby="audio-text-hint" placeholder={hint} value={draft[key]} maxLength={max} rows={4} onChange={event => onChange({ [key]: event.target.value })} />
      <p id="audio-text-hint" className={intent === 'sfx' ? 'text-xs text-text-secondary' : 'sr-only'}>{hint}</p>
      {!draft[key] ? <div className={styles.ideas}>{copy.examplesByIntent[intent].map((example, index) => <button type="button" key={example} onClick={() => onChange({ [key]: example })}>{copy.examples}{copy.examplesByIntent[intent].length > 1 ? ` ${index + 1}` : ''}<span aria-hidden> ↗</span></button>)}</div> : null}
    </div>
  );
  return <div className={styles.editor}>
    <div className={styles.modelRow}>
      <strong>{copy.intents[intent][0]}</strong>
      {spoken && !supportsSample ? <button type="button" className={styles.useSample} onClick={() => {
        focusImport.current = true;
        onChange({ voiceModel: 'seed-1.5', ...(draft.outputFormat === 'pcm' ? { outputFormat: 'mp3' } : {}) });
      }}>
        <AudioLines size={17} aria-hidden />
        <span>{copy.sameVoice}<small>{AUDIO_VOICE_MODEL_LABELS['seed-1.5']}</small></span>
      </button> : intent === 'music' ? <div className={styles.quality} aria-label={copy.model}>
        <button type="button" aria-pressed={draft.musicModel === 'lyria-3.5'} onClick={() => onChange({ musicModel: 'lyria-3.5' })}>Lyria 3.5<span>{copy.musicProMeta}</span></button>
        <button type="button" aria-pressed={draft.musicModel === 'clip'} onClick={() => onChange({ musicModel: 'clip', durationSec: 30 })}>{copy.musicClip}<span>{copy.musicClipMeta}</span></button>
        <button type="button" aria-pressed={draft.musicModel === 'pro'} onClick={() => onChange({ musicModel: 'pro' })}>{copy.musicPro}<span>{copy.musicProMeta}</span></button>
      </div> : song || intent === 'ambience' ? <label><span>{copy.model}</span>
        <select value={draft.soundModel ?? ''} onChange={e => onChange({ soundModel: e.target.value ? alternative : undefined })}>
          <option value={alternative}>{AUDIO_SOUND_ROUTES[alternative].label}</option>
          <option value="">{song ? copy.models.song : copy.models.ambience}</option>
        </select></label> : <div className={styles.modelIdentity}><span>{copy.model}</span><strong>{modelName}</strong></div>}
    </div>
    {assistanceEnabled ? <PromptAssistanceComposer context={{accountKey: assistanceAccountId ?? 'anonymous', scopeKey: JSON.stringify([assistanceAccountId, 'audio', intent]), contextKey: JSON.stringify({...draft, [key]: undefined}), live: audioAssistanceContext(intent, draft)}}
      manageableReferenceFields={spoken&&draft.reference?['voice_sample']:[]}
      onGenerationStateChange={onGenerationStateChange}
      locale={locale} modelLabel={modelName} target={spoken ? 'script' : 'prompt'} draftText={draft[key]} maxLength={max} blocked={uploading} onApplyText={text => onChange({[key]: text})}
      renderReferences={spoken && supportsSample ? (insert,manager) => <div className={styles.assistanceReferences}>
        <button ref={node=>{if(manager)manager.current=node?()=>{node.focus();node.click();}:null;}} type="button" aria-label={copy.addReference} disabled={uploading} onClick={() => input.current?.click()}><span aria-hidden>＋</span> {copy.referenceButton}</button>
        {draft.reference ? <><button type="button" onClick={() => insert?.('@Audio1')} disabled={!insert}>Audio 1</button><button type="button" aria-label={`${copy.remove} Audio 1`} onClick={() => onChange({reference: null})}>×</button></> : null}
      </div> : undefined}>{writing}</PromptAssistanceComposer> : writing}
    {song ? <div className={styles.writing}>
      <div className={styles.fieldHeading}><label htmlFor="audio-creation-lyrics">{copy.lyrics}</label><span>{draft.lyrics.length}/3500</span></div>
      <textarea id="audio-creation-lyrics" placeholder={copy.lyricsHint} aria-describedby="audio-lyrics-hint" value={draft.lyrics} maxLength={3500} rows={4} onChange={event => onChange({ lyrics: event.target.value })} />
      <p id="audio-lyrics-hint" className="sr-only">{copy.lyricsHint}</p>
    </div> : null}
    <div className={spoken ? `${styles.settings} ${styles.voiceSettings}` : styles.settings}>
      {spoken ? <>
        <AudioVoicePicker value={draft} hasSample={Boolean(draft.reference)} copy={copy} onChange={patch => onChange({ ...patch, ...(patch.voiceModel === 'seed-1.5' && draft.outputFormat === 'pcm' ? {outputFormat: 'mp3'} : {}) })} />
        <label>{copy.language}<select value={draft.language} onChange={event => onChange({ language: event.target.value })}>
          <option value="auto">{copy.auto}</option><option value="english">English</option><option value="french">Français</option><option value="spanish">Español</option><option value="german">Deutsch</option>
        </select></label>
      </> : song && !modernSong ? <p className={styles.durationNote}>{copy.fullSong}</p> : <label>{modernSong ? copy.maximum : copy.duration}<select value={draft.durationSec} onChange={event => { const durationSec = Number(event.target.value); onChange({ durationSec, ...(intent === 'music' && draft.musicModel === 'clip' && durationSec > 30 ? { musicModel: 'pro' as const } : {}) }); }}>
        {(intent === 'sfx' ? AUDIO_SFX_DURATION_OPTIONS_SEC : modernSong ? AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC : intent === 'music' ? draft.musicModel === 'clip' ? AUDIO_LYRIA3_CLIP_DURATION_OPTIONS_SEC : AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC : AUDIO_AMBIENCE_DURATION_OPTIONS_SEC).map(value => <option key={value} value={value}>{value} s</option>)}
      </select></label>}
      {intent === 'music' ? <label>{copy.tempo}<select value={draft.bpm} onChange={event => onChange({ bpm: Number(event.target.value) })}>{AUDIO_LYRIA3_BPM_VALUES.map(bpm => <option key={bpm} value={bpm}>{bpm} BPM</option>)}</select></label> : null}
    </div>
    {spoken && eleven && elevenVoice ? <div className={styles.voicePreview}>
      <AudioVoicePreview key={elevenVoice.id} voiceId={elevenVoice.id} name={elevenVoice.name} copy={copy} />
    </div> : null}
    {spoken && draft.voiceModel === 'seed' && draft.voice !== 'default' && !draft.reference ? <div className={styles.voicePreview}><span>{copy.preview}</span><audio key={draft.voice} controls preload="none" src={`/assets/audio/seed-audio/${draft.voice}.mp3`} /></div> : null}
    {spoken ? <>
      {!qwen ? <details className={styles.advanced}><summary>{copy.options}<span aria-hidden>＋</span></summary><div className={styles.settings}>
        {eleven ? <>
          <label>{copy.stability}<input type="number" min="0" max="1" step="0.01" value={draft.elevenStability} onChange={event => onChange({ elevenStability: Number(event.target.value) })} /></label>
          <label>{copy.similarity}<input type="number" min="0" max="1" step="0.01" value={draft.elevenSimilarityBoost} onChange={event => onChange({ elevenSimilarityBoost: Number(event.target.value) })} /></label>
        </> : <>
        <label>{copy.speed}<input type="number" min="0.5" max="2" step="0.01" value={draft.speed} onChange={event => onChange({ speed: Number(event.target.value) })} /></label>
        <label>{copy.volume}<input type="number" min="0.5" max="2" step="0.1" value={draft.volume} onChange={event => onChange({ volume: Number(event.target.value) })} /></label>
        <label>{copy.pitch}<input type="number" min="-12" max="12" step="1" value={draft.pitch} onChange={event => onChange({ pitch: Number(event.target.value) })} /></label>
        {supportsSample ? <>
          <label>{copy.format}<select value={draft.outputFormat} onChange={event => onChange({ outputFormat: event.target.value, ...(event.target.value === 'ogg_opus' ? {sampleRate:48000} : {}) })}>{AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES.filter(value => draft.voiceModel !== 'seed-1.5' || value !== 'pcm').map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label>
          <label>{copy.sampleRate}<select value={draft.sampleRate} disabled={draft.outputFormat === 'ogg_opus'} onChange={event => onChange({ sampleRate: Number(event.target.value) })}>{AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES.map(value => <option key={value} value={value}>{value / 1000} kHz</option>)}</select></label>
          {([{ field: 'voiceDelivery', label: copy.delivery, options: copy.deliveryLabels }, { field: 'voiceProfile', label: copy.voiceProfile, options: copy.profileLabels }, { field: 'voiceGender', label: copy.voiceGender, options: copy.genderLabels }] as const).map(({ field, label, options }) => <label key={field}>{label}<select value={draft[field]} onChange={event => onChange({ [field]: event.target.value })}>{Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>)}
        </> : null}
        </>}
      </div></details> : null}
      {supportsSample ? <div className={styles.reference}>
        <input ref={input} type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" hidden tabIndex={-1} onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; }} />
        {draft.reference ? <><div><span>{copy.reference}</span><strong>{assistanceEnabled ? 'Audio 1' : draft.reference.name}</strong></div><button type="button" onClick={() => onChange({ reference: null })}>{copy.remove}</button><AudioSourcePreview source={draft.reference} kind="audio" label={copy.reference} errorLabel={copy.previewUnavailable} retryLabel={copy.retry} /></> : <div className={styles.referenceSources}><span>{copy.reference}</span><button type="button" ref={button => {
          if (button && focusImport.current) { focusImport.current = false; button.focus(); }
        }} disabled={uploading} onClick={() => input.current?.click()}>{uploading ? copy.loading : copy.import}</button><button type="button" onClick={onLibrary}>{copy.library}</button></div>}
        <p>{draft.voiceModel === 'seed' ? copy.referenceHint : copy.sampleHint} {qwen ? copy.encoding : null}</p>
      </div> : null}
    </> : intent === 'ambience' ? <p className={styles.note}>{copy.ambienceHint}</p> : null}
  </div>;
}
