'use client';
import type { SeedScriptBudget } from '@/lib/audio-seed-prompt';
import { useRef, useState, type ReactNode } from 'react';
import { ComposerPromptHeader } from '@/components/composer/ComposerPromptHeader.client';
import composerStyles from '@/components/composer/prompt-assistance.module.css';
import { PromptAssistanceComposer, type PromptAssistanceGenerationState } from '@/components/composer/PromptAssistanceComposer.client';
import { audioAssistanceContext } from '@/lib/prompt-assistance/client-context';
import { PROMPT_ASSISTANCE_PREVIEW } from '@/lib/prompt-assistance/preview-state';
import {
  acceptsVoiceSample, coerceAudioVoiceGender, AUDIO_LANGUAGE_VALUES, isElevenVoice, AUDIO_VOICE_GENDER_VALUES, AUDIO_SFX_MAX_PROMPT_LENGTH, AUDIO_PROMPT_MAX_LENGTH, AUDIO_LYRICS_MAX_LENGTH,
  AUDIO_SCRIPT_MAX_LENGTH, estimateVoiceScriptDurationSec,
} from '@/lib/audio-generation';
import { directedVoiceSelection, portraitVoiceSelection, serializeAudioReference, type AudioCreationDraft, type AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import { audioCreationGuide } from '../_lib/audio-creation-guide';
import { AudioVoiceControls } from './AudioVoiceControls.client';
import { AudioSoundControls } from './AudioSoundControls';
import { findElevenVoice } from '@/lib/audio-eleven-voices';
import { AudioVoicePreview, useVoiceAudition } from './AudioVoicePreview.client';
import { AudioVoicePortrait } from './AudioVoicePortrait';
import { AudioVoicePicker } from './AudioVoicePicker.client';
import { ArrowLeft, ChevronDown, Pause, Play, Plus } from 'lucide-react';
import { applyAudioDuration } from '@/lib/audio-quality-options';
import { AudioVoiceTypes, type VoiceFilter } from './AudioVoiceTypes.client';
import { AudioVoiceCatalog } from './AudioVoiceCatalog.client';
import { voiceCue } from '../_lib/audio-voice-cues';
import { AudioQualityControl, type AudioPricePair } from './AudioQualityControl';
import styles from './audio-creation.module.css';

const sceneImage = {voice:0,music:1,song:2,sfx:3,ambience:4};

type Props = AudioPricePair & {
  lyria4Enabled?: boolean;
  onArrangement?(target:'music' | 'song'): void; navigation?:ReactNode; result?:ReactNode; history?:ReactNode;
  seedBudget?: SeedScriptBudget | null;
  action?: ReactNode; locale?: string; assistanceAccountId?: string | null; intent: AudioCreationIntent; draft: AudioCreationDraft;
  copy: AudioCreationCopy; onChange(patch: Partial<AudioCreationDraft>): void; onFile(file: File): void;
  uploading: boolean; onLibrary(): void; onGenerationStateChange?(state: PromptAssistanceGenerationState): void;
};
export function AudioCreationEditor({ seedBudget, lyria4Enabled, onArrangement, navigation, history, result, price, comparison, priceRelation, action, locale = 'en', assistanceAccountId, intent, draft: source, copy, onChange,
  onFile, uploading, onLibrary, onGenerationStateChange }: Props) {
  // A legacy reference takes priority over an old preset, just as in buildAudioCreationRequest.
  const draft = source.reference && !acceptsVoiceSample(source.voiceModel) ? { ...source, voiceModel: 'seed' as const } : source;
  const assistanceEnabled = PROMPT_ASSISTANCE_PREVIEW && assistanceAccountId !== undefined;
  const focusImport = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const text = audioConsoleCopy(locale);
  const guide = audioCreationGuide(locale);
  const spoken = intent === 'voice';
  const song = intent === 'song';
  const legacySample = draft.reference?.readAccessRef?.type === 'legacy';
  const character = spoken && isElevenVoice(draft.voiceModel) ? findElevenVoice(draft.elevenVoiceId) : null;
  const [comparing, setComparing] = useState<VoiceFilter | null>(null);
  const audition = useVoiceAudition(character?.id);
  const openVoices = (filter: VoiceFilter = '') => { audition.stop(); setComparing(filter); };
  const auditioning = Boolean(character && audition.playing === character.id);
  const PreviewIcon = auditioning ? Pause : Play;
  const usingSample = Boolean(uploading || draft.reference || draft.referenceRequired);
  const importButton = spoken && !usingSample ? (
    <button type="button" className={styles.useSample} id="audio-voice-reference" title={copy.sameVoice} onClick={() => {
      focusImport.current = true;
      const voiceModel = acceptsVoiceSample(draft.voiceModel) ? draft.voiceModel : 'seed-1.5';
      onChange({ catalogVoiceModel: draft.voiceModel, voiceModel, referenceRequired: true });
    }}><Plus size={16} aria-hidden />{text.imported}</button>
  ) : null;
  const key = spoken ? 'script' : 'prompt';
  const title = spoken ? copy.script : song || intent === 'music' ? copy.style : copy.prompt;
  const hint = guide.hints[intent];
  const max = spoken ? AUDIO_SCRIPT_MAX_LENGTH : intent === 'sfx' ? AUDIO_SFX_MAX_PROMPT_LENGTH : AUDIO_PROMPT_MAX_LENGTH;
  const [songFocus, setSongFocus] = useState<{ owner: typeof assistanceAccountId; target: 'lyrics' | 'prompt' } | null>(null);
  const focusSong = (target: 'lyrics' | 'prompt') => setSongFocus({ owner:assistanceAccountId, target });
  const writingLyrics = song && (songFocus && songFocus.owner === assistanceAccountId
    ? songFocus.target === 'lyrics' : !draft.lyrics.trim());
  const target = writingLyrics ? 'lyrics' : key;
  const workflow = writingLyrics ? 'song-lyrics' : intent;
  const chooseExample = (example: typeof guide.examples[typeof intent][number]) => {
    onChange({ [key]: example.text,
      ...(example.lyrics && !draft.lyrics.trim() ? { lyrics: example.lyrics } : {}),
      ...(example.bpm ? { bpm: example.bpm, mood: example.mood, intensity: example.intensity } : {}),
      ...(example.durationSec ? applyAudioDuration(intent, draft, example.durationSec) : {}),
    });
    textField.current?.focus();
  };
  const presets = !spoken && !draft[key] && <select className={styles.examples} aria-label={copy.ideas} value=""
    onChange={event => {
      const example = guide.examples[intent][Number(event.target.value)];
      if (example && event.target.value) chooseExample(example);
    }}>
    <option value="" disabled>{copy.ideas}</option>
    {guide.examples[intent].map((example,index) => <option key={example.label} value={index}>{example.label}</option>)}
  </select>;
  const writing = (
    <div className={`app-prompt-surface ${styles.writing}`} data-song={song || undefined}>
      <div className="app-prompt-heading">
        <ComposerPromptHeader key={intent} promptId="audio-creation-text" promptLabel={title} prompt={draft[key]}
          onPromptChange={value => onChange({ [key]: value })} promptMaxChars={seedBudget?.limit ?? max}
          promptCharCount={seedBudget?.length} promptTooLong={seedBudget?.tooLong ?? draft[key].length > max}
          multiPromptEnabled={false} locale={locale}
          multiPromptAction={spoken && draft.script.trim() ? <span className={styles.counter} title={copy.speechEstimate}>
            <span className="sr-only">{copy.speechEstimate}</span>≈ {estimateVoiceScriptDurationSec(draft.script)} s</span> : !assistanceEnabled ? presets : null} />
      </div>
      <textarea data-workspace-prompt data-assistance-draft={!writingLyrics || undefined} onFocus={() => { if (song) focusSong('prompt'); }} ref={textField} id="audio-creation-text" aria-describedby="audio-text-hint"
        placeholder={hint} value={draft[key]} aria-invalid={seedBudget?.tooLong || undefined} maxLength={max} rows={3}
        onChange={event => onChange({ [key]: event.target.value })} />
      <p id="audio-text-hint" className="sr-only">{hint}</p>
      {spoken && !draft[key] && <div className={styles.ideas} role="group" aria-label={copy.ideas}>
        <span>{copy.ideas}</span>
        {guide.examples[intent].map(example => <button type="button" key={example.label}
          onClick={() => chooseExample(example)}>{example.label}</button>)}
      </div>}
      {song && <div className={styles.lyrics}>
        <div className="app-prompt-heading">
          <ComposerPromptHeader promptId="audio-creation-lyrics" promptLabel={copy.lyrics} prompt={draft.lyrics}
            onPromptChange={lyrics => onChange({ lyrics })} promptMaxChars={AUDIO_LYRICS_MAX_LENGTH}
            promptTooLong={draft.lyrics.length > AUDIO_LYRICS_MAX_LENGTH} multiPromptEnabled={false} locale={locale} />
        </div>
        <textarea data-workspace-prompt data-assistance-draft={writingLyrics || undefined}
          id="audio-creation-lyrics" placeholder={copy.lyricsHint} aria-describedby="audio-lyrics-hint"
          value={draft.lyrics} maxLength={AUDIO_LYRICS_MAX_LENGTH} rows={3} onFocus={() => focusSong('lyrics')}
          onChange={event => onChange({ lyrics: event.target.value })} />
        <p id="audio-lyrics-hint" className="sr-only">{copy.lyricsHint}</p>
      </div>}
    </div>
  );
  return <div className={styles.editor} data-rail={Boolean(character || history) || undefined}>
    <div className={styles.desk}>
      {navigation}
      {audition.element}
      <div className={styles.scene} data-voice={character?.name} data-intent={intent} data-directed={spoken && !usingSample && draft.voiceModel === 'seed-1.5' || undefined}>
        <div className={styles.sceneImage} aria-hidden>
          {character ? <AudioVoicePortrait name={character.name} backdrop /> :
            <span className={styles.artwork} style={{ backgroundPositionX: `${sceneImage[intent] * 25}%` }} />}
        </div>
        {spoken ? <>
          <div className={styles.sceneHeading}>
            <div className={styles.speakerLine}>
              {character ? <>
                <button className={styles.sample} type="button" aria-pressed={auditioning}
                  title={`${text.freeListen} · ${character.name}`} aria-label={`${auditioning ? copy.stop : text.freeListen} · ${character.name}`}
                  onClick={() => void audition.audition(character.id)}><PreviewIcon size={18} fill="currentColor" aria-hidden /></button>
                <div className={styles.currentVoice}>
                  <button type="button" className={styles.voiceIdentity} aria-haspopup="dialog" aria-label={`${copy.voice} · ${character.name}`}
                    aria-describedby="audio-current-voice" title={copy.compare} onClick={() => openVoices()}>
                    <span className={styles.speakerName}>{character.name}<ChevronDown size={18} aria-hidden /></span>
                    <small id="audio-current-voice"><span>{copy.genderLabels[character.gender]} · </span>{voiceCue(character.name,locale,true)}</small>
                  </button>
                  <div className={styles.voiceShortcuts} role="group" aria-label={copy.compare}>
                    {AUDIO_VOICE_GENDER_VALUES.map(gender => <button key={gender} type="button" aria-haspopup="dialog"
                      aria-current={gender === character.gender || undefined} onClick={() => openVoices(gender)}>
                      {copy.genderLabels[gender]}
                    </button>)}
                  </div>
                </div>
              </> : usingSample ? <>
                {!draft.reference && <button className={styles.backToVoices} type="button" aria-label={copy.backToVoices} title={copy.backToVoices}
                  onClick={() => onChange({ voiceModel: draft.catalogVoiceModel ?? 'eleven-v4', referenceRequired: false })}>
                  <ArrowLeft size={18} aria-hidden />
                </button>}
                <strong className={styles.sampleName}>{draft.reference ? copy.reference : text.imported}</strong>
              </> : draft.voiceModel === 'seed-1.5' ? (
                <AudioVoiceTypes copy={copy} value={draft.voiceGender} onChange={voiceGender => onChange({ voiceGender })} />
              ) : <AudioVoicePicker part="voice" value={draft} hasSample={false} copy={copy} onChange={onChange} />}
            </div>
            <div className={styles.sourceRow}>
              <label className={styles.language}><span className="sr-only">{copy.language}</span>
                <select aria-label={copy.language} title={copy.pronunciationHint} value={draft.language}
                  onChange={event => onChange({ language: event.target.value })}>
                  {AUDIO_LANGUAGE_VALUES.map(id => <option value={id} key={id}>{copy.languageLabels[id]}</option>)}
                </select>
              </label>
              {importButton}
              {!character && !usingSample && <button type="button" aria-label={copy.chooseVoice} className={styles.useSample}
                aria-haspopup="dialog" onClick={() => openVoices()}>{text.libraryLabel}<ChevronDown size={14} aria-hidden /></button>}
            </div>
          </div>
          <AudioVoiceControls focusImport={focusImport} draft={draft} locale={locale} copy={copy} input={input} onChange={onChange}
            onFile={onFile} uploading={uploading} onLibrary={onLibrary} assistanceEnabled={assistanceEnabled} />
        </> : <AudioSoundControls onArrangement={onArrangement} locale={locale} intent={intent} draft={draft} copy={copy} onChange={onChange} />}
      </div>
      {audition.failed && <p role="status">{copy.previewUnavailable}</p>}
      <div data-composer-density="workspace">
      <div className={`${styles.scriptLane} ${assistanceEnabled ? composerStyles.composer : ''}`}>
    {assistanceEnabled ? <PromptAssistanceComposer
      context={{ accountKey: assistanceAccountId ?? 'anonymous', scopeKey: JSON.stringify([assistanceAccountId, 'audio', workflow]),
        contextKey: JSON.stringify({ ...draft, reference: serializeAudioReference(draft.reference), [target]: undefined }), live: audioAssistanceContext(intent, draft, target) }}
      modeControl={<>{presets}{song && <select className={styles.songTarget} aria-label={guide.miloTarget}
        value={target} onChange={event => focusSong(event.target.value === 'lyrics' ? 'lyrics' : 'prompt')}>
        <option value="prompt">{guide.songStyle}</option>
        <option value="lyrics">{copy.lyrics}</option>
      </select>}</>}
      writingActions={guide.actions[writingLyrics ? 'lyrics' : spoken && !draft.script.trim() ? 'newVoice' : intent]}
      manageableReferenceFields={spoken && draft.reference && !legacySample ? ['voice_sample'] : []}
      onGenerationStateChange={onGenerationStateChange}
      locale={locale} modelLabel={writingLyrics ? copy.lyrics : copy.intents[intent][0]} target={target}
      draftText={draft[target]} maxLength={writingLyrics ? AUDIO_LYRICS_MAX_LENGTH : seedBudget?.limit ?? max} blocked={uploading}
      onApplyText={text => {
        if (song) focusSong(writingLyrics ? 'lyrics' : 'prompt');
        onChange({ [target]: text });
      }}
      renderReferences={spoken && acceptsVoiceSample(draft.voiceModel) ? (insert, manager) => !manager && !draft.reference ? null : <div className={styles.assistanceReferences}>
        {manager && <button ref={node => { if (manager) manager.current = node ? () => { node.focus(); node.click(); } : null; }}
          type="button" aria-label={copy.addReference} disabled={uploading} onClick={() => input.current?.click()}>
          <span aria-hidden>＋</span> {copy.referenceButton}
        </button>}
        {draft.reference ? <>
          {legacySample ? <span>{copy.reference}</span> : <button type="button" onClick={() => insert?.('@Audio1')} disabled={!insert}>Audio 1</button>}
          <button type="button" aria-label={`${copy.remove} ${legacySample ? copy.reference : 'Audio 1'}`} onClick={() => onChange({ reference: null, referenceRequired: false })}>×</button>
        </> : null}
      </div> : undefined}>{writing}</PromptAssistanceComposer> : writing}
    </div>
    <div className={`app-composer-toolbar ${styles.rack}`}>
      <AudioQualityControl lyria4Enabled={lyria4Enabled} intent={intent} draft={draft} locale={locale} onChange={onChange}
        copy={copy} price={price} comparison={comparison} priceRelation={priceRelation} />
    {action}
    </div>
    </div>
    {result}
    </div>
    <AudioVoicePreview key={intent} history={history} copy={copy} locale={locale} voiceId={character?.id}
      audition={audition} onSelect={elevenVoiceId => onChange({elevenVoiceId})} onCompare={openVoices} />
    {spoken && !usingSample && comparing !== null && <AudioVoiceCatalog initialFilter={comparing} copy={copy} locale={locale} voiceId={character?.id ?? ''}
      onDirect={draft.voiceModel === 'seed-1.5' ? undefined : filter => onChange(directedVoiceSelection(draft,
        filter || character?.gender || coerceAudioVoiceGender(draft.voiceGender) || 'neutral'))}
      onSelect={id => onChange(portraitVoiceSelection(draft, id))} onClose={() => setComparing(null)} />}
  </div>;
}
