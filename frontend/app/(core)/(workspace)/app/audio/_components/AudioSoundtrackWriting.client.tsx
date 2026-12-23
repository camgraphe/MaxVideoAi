'use client';
import type { SeedScriptBudget } from '@/lib/audio-seed-prompt';
import { ComposerPromptHeader } from '@/components/composer/ComposerPromptHeader.client';
import composerStyles from '@/components/composer/prompt-assistance.module.css';
import { PromptAssistanceComposer, type PromptAssistanceGenerationState } from '@/components/composer/PromptAssistanceComposer.client';
import { soundtrackAssistanceContext } from '@/lib/prompt-assistance/client-context';
import { PROMPT_ASSISTANCE_PREVIEW } from '@/lib/prompt-assistance/preview-state';
import { AUDIO_PROMPT_MAX_LENGTH, AUDIO_SCRIPT_MAX_LENGTH } from '@/lib/audio-generation';
import { audioNarrationWarning } from '@/lib/audio-narration-timing';
import { audioCreationGuide } from '../_lib/audio-creation-guide';
import { audioSoundtrackCopy } from '../_lib/audio-soundtrack-copy';
import styles from './audio-creation.module.css';

type Props = {
  seedBudget?: SeedScriptBudget | null;
  accountId: string;
  locale: string;
  layers: Parameters<typeof soundtrackAssistanceContext>[0];
  busy: boolean;
  onGenerationStateChange(value: PromptAssistanceGenerationState): void;
  script: string;
  prompt: string;
  setPrompt(text: string): void;
  setScript(text: string): void;
};

export function AudioSoundtrackWriting({seedBudget, accountId, locale, layers, busy, onGenerationStateChange,
  script, prompt, setPrompt, setScript}: Props) {
  const copy = audioSoundtrackCopy(locale);
  const contextual = audioCreationGuide(locale).actions;
  const spoken = layers.voice;
  const warning = spoken && !seedBudget?.tooLong ? audioNarrationWarning(script, layers.durationSec, locale) : null;
  const live = soundtrackAssistanceContext(layers);
  const limit = spoken ? seedBudget?.limit ?? AUDIO_SCRIPT_MAX_LENGTH : AUDIO_PROMPT_MAX_LENGTH;
  const actions = spoken ? (script.trim() ? [{ label: copy.timing, message: copy.fit }, contextual.voice[1]] : contextual.newVoice)
    : [{ label: copy.write, message: copy.ask }, contextual.sfx[0]];
  const field = (speech: boolean) => {
    const id = speech ? 'soundtrack-script' : 'soundtrack-effects';
    const value = speech ? script : prompt;
    const change = speech ? setScript : setPrompt;
    const label = speech ? copy.voice : spoken ? copy.optional : copy.prompt;
    const budget = speech ? seedBudget : null;
    const max = speech ? AUDIO_SCRIPT_MAX_LENGTH : AUDIO_PROMPT_MAX_LENGTH;
    return <>
      <div className="app-prompt-heading">
        <ComposerPromptHeader promptId={id} promptLabel={label} prompt={value}
          onPromptChange={change} promptMaxChars={budget?.limit ?? max}
          promptCharCount={budget?.length} promptTooLong={budget?.tooLong ?? value.length > max}
          multiPromptEnabled={false} locale={locale} />
      </div>
      <textarea data-workspace-prompt data-assistance-draft={speech === spoken || undefined}
        aria-describedby={speech && warning ? 'soundtrack-timing' : undefined}
        id={id} value={value} aria-invalid={budget?.tooLong || undefined} rows={3} maxLength={max} placeholder={speech ? copy.scriptHint : copy.promptHint}
        onChange={event => change(event.target.value)} />
      {speech && warning && <p id="soundtrack-timing" className={styles.timing}>{warning}</p>}
    </>;
  };
  const editor = <div className={`app-prompt-surface ${styles.writing}`} data-song={spoken || undefined}>
    {field(spoken)}
    {spoken && <div className={styles.lyrics}>{field(false)}</div>}
  </div>;
  return <div className={`${styles.scriptLane} ${PROMPT_ASSISTANCE_PREVIEW ? composerStyles.composer : ''}`}>
    {PROMPT_ASSISTANCE_PREVIEW ? <PromptAssistanceComposer
      context={{accountKey:accountId, scopeKey:JSON.stringify([accountId, 'audio', live.workflow]),
        contextKey:JSON.stringify(live.settings), live}}
      locale={locale} modelLabel={spoken ? copy.voice : copy.effects} target={spoken ? 'script' : 'prompt'}
      draftText={spoken ? script : prompt} onApplyText={spoken ? setScript : setPrompt} maxLength={limit}
      blocked={busy} onGenerationStateChange={onGenerationStateChange} writingActions={actions}>
      {editor}
    </PromptAssistanceComposer> : editor}
  </div>;
}
