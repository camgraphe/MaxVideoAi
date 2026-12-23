'use client';

import type { SeedScriptBudget } from '@/lib/audio-seed-prompt';
import type { PromptAssistanceGenerationState } from '@/components/composer/PromptAssistanceComposer.client';
import type { AudioVoiceModel } from '@/lib/audio-generation';
import { audioSoundtrackCopy } from '../_lib/audio-soundtrack-copy';
import { AudioQualityButtons, type AudioPricePair } from './AudioQualityControl';
import { AudioSoundtrackPicker, type SoundtrackVoiceControls } from './AudioSoundtrackPicker.client';
import { AudioSoundtrackSpeaker } from './AudioSoundtrackSpeaker.client';
import { AudioSoundtrackConsole } from './AudioSoundtrackConsole.client';
import { AudioSoundtrackWriting } from './AudioSoundtrackWriting.client';
import styles from './audio-creation.module.css';
import video from './audio-soundtrack.module.css';
import type { RefObject } from 'react';
import { Textarea } from '@/components/ui/Input';
import {
  type AudioIntensity,
  type AudioLyria3Bpm,
  type AudioLyria3Model,
  type AudioMood,
  type AudioPackId,
  type AudioSeedAudioOutputFormat,
  type AudioSeedAudioSampleRate,
  type AudioSeedAudioVoice,
} from '@/lib/audio-generation';
import AudioLatestRendersRail from '../AudioLatestRendersRail';
import type { AudioWorkspaceCopy } from '../copy';
import type { SourceVideoState } from '../_lib/audio-workspace-types';
import { AudioWorkspacePreview, type AudioWorkspacePreviewProps } from './audio-workspace-preview';
import { AudioGenerationDock } from './audio-generation-dock';
import { AudioOptionsSection } from './audio-options-section';
import { AudioSourceVideoSection } from './audio-source-video-section';
import { AudioVoiceSection } from './audio-voice-section';
import { AudioModePicker } from './audio-workspace-controls';

type AudioOption = {
  value: string | number | boolean;
  label: string;
  disabled?: boolean;
};

interface AudioWorkspaceComposerSurfaceProps {
  navigation?: React.ReactNode;
  mix: {
    seedBudget?: SeedScriptBudget | null;
    accountId: string; locale: string; script: string; prompt: string;
    stereo: boolean; setStereo(stereo: boolean): void; voiceModel: AudioVoiceModel; language: string;
    milo: PromptAssistanceGenerationState; onMiloState(state: PromptAssistanceGenerationState): void;
    loading: boolean; quoteError?: string; retry(): void; comparison?: string | null; priceRelation?: AudioPricePair['priceRelation'];
  };
  voiceControls: SoundtrackVoiceControls;
  quotedProviders?: unknown;
  allowFormat: boolean;
  allowSpeed: boolean;
  activeJobId: string | null;
  previewJob?: AudioWorkspacePreviewProps['activeJob'];
  previewResult?: AudioWorkspacePreviewProps['result'];
  canGenerate: boolean;
  composerIsScript: boolean;
  composerLabel: string;
  composerMaxLength: number;
  composerPlaceholder: string;
  composerValue: string;
  copy: AudioWorkspaceCopy;
  dockDurationLabel: string | null;
  dockPriceLabel: string;
  durationOptions: AudioOption[];
  exportAudioFile: boolean;
  generationHint: string;
  handleGenerate: () => void;
  handlePackChange: (nextPack: AudioPackId) => void;
  handleSelectLatestJob: (jobId: string) => void;
  intensity: AudioIntensity;
  intensityOptions: AudioOption[];
  inProgressMessage: string | null;
  isUploadingSource: boolean;
  isUploadingVoice: boolean;
  manualDurationSec: number;
  modeOptions: Array<{ id: AudioPackId; label: string; description: string }>;
  mood: AudioMood;
  moodOptions: AudioOption[];
  musicBpm: AudioLyria3Bpm;
  musicBpmOptions: AudioOption[];
  musicEnabled: boolean;
  musicModel: AudioLyria3Model;
  musicModelOptions: AudioOption[];
  notice: string | null;
  onClearSourceVideo: () => void;
  onOpenGeneratedPicker: () => void;
  onSourceFileSelect: (fileList: FileList | null) => void | Promise<void>;
  onVoiceFileSelect: (fileList: FileList | null) => void | Promise<void>;
  pack: AudioPackId;
  resultJobId: string | null;
  setExportAudioFile: (value: boolean) => void;
  setIntensity: (value: AudioIntensity) => void;
  setManualDurationSec: (value: number) => void;
  setMusicBpm: (value: AudioLyria3Bpm) => void;
  setMusicModel: (value: AudioLyria3Model) => void;
  setMood: (value: AudioMood) => void;
  setMusicEnabled: (value: boolean) => void;
  setPrompt: (value: string) => void;
  setScript: (value: string) => void;
  setSeedAudioOutputFormat: (value: AudioSeedAudioOutputFormat) => void;
  setSeedAudioPitch: (value: number) => void;
  setSeedAudioSampleRate: (value: AudioSeedAudioSampleRate) => void;
  setSeedAudioSpeed: (value: number) => void;
  setSeedAudioVoice: (value: AudioSeedAudioVoice) => void;
  setSeedAudioVolume: (value: number) => void;
  onClearVoiceSample: () => void;
  showExportToggle: boolean;
  showIntensity: boolean;
  showManualDuration: boolean;
  showMood: boolean;
  showMusicBpm: boolean;
  showMusicModel: boolean;
  showMusicToggle: boolean;
  showSeedAudioVoice: boolean;
  showVoiceFields: boolean;
  sourceInputRef: RefObject<HTMLInputElement | null>;
  sourceVideo: SourceVideoState | null;
  sourceVideoRequired: boolean;
  voiceInputRef: RefObject<HTMLInputElement | null>;
  seedAudioOutputFormat: AudioSeedAudioOutputFormat;
  seedAudioOutputFormatOptions: AudioOption[];
  seedAudioPitch: number;
  seedAudioPitchOptions: AudioOption[];
  seedAudioSampleRate: AudioSeedAudioSampleRate;
  seedAudioSampleRateOptions: AudioOption[];
  seedAudioSpeed: number;
  seedAudioSpeedOptions: AudioOption[];
  seedAudioVoice: AudioSeedAudioVoice;
  seedAudioVoiceOptions: AudioOption[];
  seedAudioVolume: number;
  seedAudioVolumeOptions: AudioOption[];
  voiceSample: { url: string; name: string } | null;
}

export function AudioWorkspaceComposerSurface({
  mix, navigation, voiceControls, allowFormat, allowSpeed, quotedProviders,
  activeJobId,
  previewJob,
  previewResult,
  canGenerate,
  composerIsScript,
  composerLabel,
  composerMaxLength,
  composerPlaceholder,
  composerValue,
  copy,
  dockDurationLabel,
  dockPriceLabel,
  durationOptions,
  exportAudioFile,
  generationHint,
  handleGenerate,
  handlePackChange,
  handleSelectLatestJob,
  intensity,
  intensityOptions,
  inProgressMessage,
  isUploadingSource,
  isUploadingVoice,
  manualDurationSec,
  modeOptions,
  mood,
  moodOptions,
  musicBpm,
  musicBpmOptions,
  musicEnabled,
  musicModel,
  musicModelOptions,
  notice,
  onClearSourceVideo,
  onOpenGeneratedPicker,
  onSourceFileSelect,
  onVoiceFileSelect,
  pack,
  resultJobId,
  setExportAudioFile,
  setIntensity,
  setManualDurationSec,
  setMusicBpm,
  setMusicModel,
  setMood,
  setMusicEnabled,
  setPrompt,
  setScript,
  setSeedAudioOutputFormat,
  setSeedAudioPitch,
  setSeedAudioSampleRate,
  setSeedAudioSpeed,
  setSeedAudioVoice,
  setSeedAudioVolume,
  onClearVoiceSample,
  showExportToggle,
  showIntensity,
  showManualDuration,
  showMood,
  showMusicBpm,
  showMusicModel,
  showMusicToggle,
  showSeedAudioVoice,
  showVoiceFields,
  sourceInputRef,
  sourceVideo,
  sourceVideoRequired,
  voiceInputRef,
  seedAudioOutputFormat,
  seedAudioOutputFormatOptions,
  seedAudioPitch,
  seedAudioPitchOptions,
  seedAudioSampleRate,
  seedAudioSampleRateOptions,
  seedAudioSpeed,
  seedAudioSpeedOptions,
  seedAudioVoice,
  seedAudioVoiceOptions,
  seedAudioVolume,
  seedAudioVolumeOptions,
  voiceSample,
}: AudioWorkspaceComposerSurfaceProps) {
  const source = (
    <AudioSourceVideoSection
      copy={copy} locale={mix.locale}
      inputRef={sourceInputRef}
      isUploading={isUploadingSource}
      onClear={onClearSourceVideo}
      onFileSelect={onSourceFileSelect}
      onOpenGeneratedPicker={onOpenGeneratedPicker}
      required={sourceVideoRequired}
      sourceVideo={sourceVideo}
    />
  );
  const options = (
    <section className="grid gap-4 lg:grid-cols-2">
      {showVoiceFields && <AudioSoundtrackPicker {...voiceControls} locale={mix.locale} hasSample={Boolean(voiceSample || voiceControls.selection.referenceRequired)} busy={isUploadingVoice} />}
      <AudioOptionsSection inline={sourceVideoRequired} quotedProviders={quotedProviders} allowFormat={allowFormat} allowSpeed={allowSpeed}
        copy={copy}
        durationOptions={durationOptions}
        exportAudioFile={exportAudioFile}
        intensity={intensity}
        intensityOptions={intensityOptions}
        manualDurationSec={manualDurationSec}
        mood={mood}
        moodOptions={moodOptions}
        musicBpm={musicBpm}
        musicBpmOptions={musicBpmOptions}
        musicEnabled={musicEnabled}
        musicModel={musicModel}
        musicModelOptions={musicModelOptions}
        onExportAudioFileChange={setExportAudioFile}
        onIntensityChange={setIntensity}
        onManualDurationChange={setManualDurationSec}
        onMusicBpmChange={setMusicBpm}
        onMoodChange={setMood}
        onMusicModelChange={setMusicModel}
        onMusicEnabledChange={setMusicEnabled}
        onSeedAudioOutputFormatChange={setSeedAudioOutputFormat}
        onSeedAudioPitchChange={setSeedAudioPitch}
        onSeedAudioSampleRateChange={setSeedAudioSampleRate}
        onSeedAudioSpeedChange={setSeedAudioSpeed}
        onSeedAudioVoiceChange={setSeedAudioVoice}
        onSeedAudioVolumeChange={setSeedAudioVolume}
        pack={pack}
        seedAudioOutputFormat={seedAudioOutputFormat}
        seedAudioOutputFormatOptions={seedAudioOutputFormatOptions}
        seedAudioPitch={seedAudioPitch}
        seedAudioPitchOptions={seedAudioPitchOptions}
        seedAudioSampleRate={seedAudioSampleRate}
        seedAudioSampleRateOptions={seedAudioSampleRateOptions}
        seedAudioSpeed={seedAudioSpeed}
        seedAudioSpeedOptions={seedAudioSpeedOptions}
        seedAudioVoice={seedAudioVoice}
        seedAudioVoiceOptions={seedAudioVoiceOptions}
        seedAudioVolume={seedAudioVolume}
        seedAudioVolumeOptions={seedAudioVolumeOptions}
        showExportToggle={!sourceVideoRequired && showExportToggle}
        showIntensity={!sourceVideoRequired && showIntensity}
        showManualDuration={showManualDuration}
        showMood={showMood}
        showMusicBpm={showMusicBpm}
        showMusicModel={showMusicModel}
        showMusicToggle={!sourceVideoRequired && showMusicToggle}
        showSeedAudioVoice={showSeedAudioVoice}
        showVoiceFields={showVoiceFields}
      />

      {showVoiceFields ? (
        <AudioVoiceSection
          copy={copy} locale={mix.locale} legacy={mix.voiceModel === 'seed'}
          inputRef={voiceInputRef}
          isUploading={isUploadingVoice}
          onClear={onClearVoiceSample}
          onFileSelect={onVoiceFileSelect}
          voiceSample={voiceSample}
        />
      ) : null}
    </section>
  );
  return (
    <main className={`app-audio-workbench min-h-0 flex-1 overflow-y-auto ${styles.root} ${video.workspace}`}>
      <div className={`mx-auto flex w-full flex-col ${video.body}`}>
        {inProgressMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-[10px] border border-success-border bg-success-bg px-4 py-2 text-sm font-semibold text-success shadow-card"
          >
            {inProgressMessage}
          </div>
        ) : null}

        {notice ? (
          <div role="status" aria-live="polite" className="rounded-[10px] border border-warning-border bg-warning-bg px-4 py-2 text-sm text-warning shadow-card">
            {notice}
          </div>
        ) : null}

        <div className={video.intro}>
          <h1 className="sr-only">{copy.hero.title}</h1>
          {navigation}
          {sourceVideoRequired ? (
            <AudioSoundtrackConsole locale={mix.locale} source={source}
              speaker={showVoiceFields && <AudioSoundtrackSpeaker {...voiceControls} locale={mix.locale}
                selection={{...voiceControls.selection, voice:seedAudioVoice}} sample={voiceSample} busy={isUploadingVoice}
                onRemove={onClearVoiceSample} onImport={() => voiceInputRef.current?.click()} />}
              music={musicEnabled} onMusic={setMusicEnabled} separate={exportAudioFile} onSeparate={setExportAudioFile}
              voice={showVoiceFields} onVoice={enabled => handlePackChange(enabled ? 'cinematic_voice' : 'cinematic')}
              intensity={intensity} onIntensity={setIntensity} />
          ) : (
            <>
              <section className="app-audio-mode-section" aria-label={copy.controls.chooseType}>
                <AudioModePicker value={pack} options={modeOptions} onChange={handlePackChange} />
                <p className="mt-2 text-xs text-text-muted">{modeOptions.find((entry) => entry.id === pack)?.description}</p>
              </section>

              {sourceVideo ? source : null}
            </>
          )}
        </div>

        {sourceVideoRequired ? (
          <AudioSoundtrackWriting seedBudget={mix.seedBudget} accountId={mix.accountId} locale={mix.locale} busy={isUploadingVoice || isUploadingSource}
            layers={{ voice: showVoiceFields, voiceModel:mix.voiceModel, stereo:mix.stereo, musicEnabled, musicModel,
              durationSec:sourceVideo?.durationSec, language:mix.language, mood, intensity, musicBpm,
              voiceGender:voiceControls.voiceGender, voiceProfile:voiceControls.voiceProfile, voiceDelivery:voiceControls.voiceDelivery,
              elevenVoiceId:voiceControls.selection.elevenVoiceId, hasVoiceSample:Boolean(voiceSample),
              awaitingVoiceSample: Boolean(voiceControls.selection.referenceRequired && !voiceSample) }}
            onGenerationStateChange={mix.onMiloState} prompt={mix.prompt} script={mix.script}
            setPrompt={setPrompt} setScript={setScript} />
        ) : (
          <section className="rounded-[12px] border border-hairline bg-surface shadow-card">
            <label className="block p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-base font-semibold text-text-primary">{composerLabel}</span>
                <span className="shrink-0 text-xs text-text-muted">{composerValue.length} / {composerMaxLength}</span>
              </div>
              <Textarea
                rows={3}
                value={composerValue}
                onChange={(event) => {
                  if (composerIsScript) {
                    setScript(event.target.value);
                  } else {
                    setPrompt(event.target.value);
                  }
                }}
                placeholder={composerPlaceholder}
                className="min-h-[96px] resize-y bg-bg pr-4 text-base leading-6"
                maxLength={composerMaxLength}
              />
            </label>
          </section>
        )}
        {sourceVideoRequired ? (
          <details className={video.settings}>
            <summary>{audioSoundtrackCopy(mix.locale).settings}
              {showVoiceFields && <span> · {audioSoundtrackCopy(mix.locale).voice}</span>}
            </summary>
            {options}
          </details>
        ) : options}
        {(!sourceVideoRequired || previewJob || previewResult || activeJobId || inProgressMessage || resultJobId) ? (
          <AudioWorkspacePreview activeJob={previewJob} result={previewResult} awaitingJob={Boolean(inProgressMessage) || Boolean((activeJobId || resultJobId) && !previewJob && !previewResult)} copy={copy} />
        ) : null}
        <div className="xl:hidden">
          <AudioLatestRendersRail activeJobId={activeJobId ?? resultJobId} onSelectJob={handleSelectLatestJob} variant="mobile" />
        </div>
      </div>

      <AudioGenerationDock
        locale={mix.locale} milo={sourceVideoRequired ? mix.milo : undefined} loading={mix.loading}
        error={mix.quoteError} retry={mix.retry}
        quality={sourceVideoRequired ? <AudioQualityButtons locale={mix.locale} quality={mix.stereo}
          titles={{quality:'Mirelo SFX 2.1 Stereo', eco:'Mirelo SFX 2.0'}} onChoose={mix.setStereo}
          price={dockPriceLabel === '-' ? null : dockPriceLabel} comparison={mix.comparison} priceRelation={mix.priceRelation} /> : null}
        canGenerate={canGenerate}
        copy={copy}
        durationLabel={dockDurationLabel}
        generationHint={generationHint}
        onGenerate={handleGenerate}
        priceLabel={dockPriceLabel}
      />
    </main>
  );
}
