'use client';

import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { appendConfirmedWalletRefund } from '@/lib/seedance-failure-messages';
import { getVideoFailureCodeFromSettingsSnapshot } from '@/lib/video-failure-codes';
import { audioJobMediaUrl } from '@/lib/audio-job-media';
import { reusableSpeakerName } from '../_lib/audio-creation-reuse';
import { AUDIO_VOICE_MODEL_LABELS, isAudioVoiceModel } from '@/lib/audio-generation';
import { findElevenVoice } from '@/lib/audio-eleven-voices';
import { AudioResultDestinations } from './AudioResultDestinations.client';
import type { ReactNode } from 'react';
import { Download, RotateCcw, Info, Plus } from 'lucide-react';
import type { AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioJobDetail } from '../_lib/audio-workspace-types';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioTakePlayer } from './AudioTakePlayer.client';
import { audioConsoleCopy } from '../_lib/audio-console-copy';
import styles from './audio-creation.module.css';
type ResultsProps = {
  userId: string | null; locale: string; lipSyncEnabled: boolean; intent: AudioCreationIntent; copy: AudioCreationCopy;
  result: AudioJobDetail | null; pending: number; onReuse(): void; onNewLine?(): void; children?: ReactNode;
};
export function AudioCreationResults({ userId, locale, lipSyncEnabled, intent, copy, result, pending, onReuse, onNewLine, children }: ResultsProps) {
  const words = audioConsoleCopy(locale);
  const snapshot = result?.settingsSnapshot;
  const speaker = snapshot?.pack === 'voice_only' && result?.voiceSampleAccess !== null && onNewLine ? reusableSpeakerName(snapshot, copy.reference) : null;
  const voiceLabel = speaker && isAudioVoiceModel(snapshot?.voiceModel)
    ? `${AUDIO_VOICE_MODEL_LABELS[snapshot.voiceModel]} · ${speaker}` : null;
  const duration = result?.mediaFacts?.durationSec ?? snapshot?.measuredDurationSec;
  const text = snapshot?.script || snapshot?.prompt;
  const failure = result?.status === 'failed' ? getKnownGenerationFailureMessage({
    failureCode: result.failureCode ?? getVideoFailureCodeFromSettingsSnapshot(snapshot), locale,
  }) : null;
  const available = result && !['pending','running','failed'].includes(result.status ?? '');
  return <aside className={styles.results} aria-label={copy.listen}>
    {pending > 0 ? <div className={styles.status} role="status">{copy.generating}{pending > 1 ? ` (${pending})` : ''}<small>{copy.generatingHint}</small></div> : null}
    {available && (result.audioUrl || result.videoUrl) ? <article className={styles.player}>
      {result.videoUrl ? <video key={result.videoUrl} controls preload="none" src={audioJobMediaUrl(result.jobId, 'video')} poster={result.thumbUrl ?? undefined} /> : null}
      {result.audioUrl ? <AudioTakePlayer key={result.jobId} source={audioJobMediaUrl(result.jobId, 'audio')}
        seconds={duration} label={voiceLabel ? speaker! : snapshot?.pack === 'music_only' ? copy.intents.music[0] : snapshot?.pack === 'song' ? copy.intents.song[0] : snapshot?.pack === 'sfx_only' ? copy.intents.sfx[0] : snapshot?.pack === 'ambience_only' ? copy.intents.ambience[0] : copy.output} line={text} copy={copy} locale={locale}
        peaks={snapshot?.waveformPeaks} /> : null}
      <div className={styles.playerActions}>
        {voiceLabel && intent === 'voice' ? <button type="button" className={styles.newLine} aria-label={copy.newLine} title={copy.newLine} onClick={onNewLine}><Plus size={16} aria-hidden />{words.newLine}</button> : null}
        {snapshot ? <button type="button" onClick={onReuse} aria-label={copy.reuse} title={copy.reuse}><RotateCcw size={17} aria-hidden /></button> : null}
        <a href={audioJobMediaUrl(result.jobId, result.audioUrl ? 'audio' : 'video')} target="_blank" rel="noreferrer" download aria-label={copy.download} title={copy.download}><Download size={17} aria-hidden /></a>
        <details className={styles.metadata}><summary title={copy.details} aria-label={copy.details}><Info size={17} aria-hidden /></summary><dl>
        {voiceLabel ? <><dt>{copy.model}</dt><dd>{voiceLabel}</dd></> : null}
        {result.settingsSnapshot?.elevenVoiceId ? <><dt>{copy.voice}</dt><dd>{findElevenVoice(result.settingsSnapshot.elevenVoiceId)?.name ?? result.settingsSnapshot.elevenVoiceId}</dd></> : null}
        <dt>Job</dt><dd>{result.jobId}</dd>
        {Object.entries(result.settingsSnapshot?.providers ?? {}).flatMap(([role, value]) => value && typeof value === 'object' && 'model' in value && typeof value.model === 'string' ? [<div key={role} className={styles.providerDetail}><dt>{copy.model}</dt><dd>{value.model}</dd></div>] : [])}
        {result.settingsSnapshot?.measuredDurationSec ? <><dt>{copy.measured}</dt><dd>{result.settingsSnapshot.measuredDurationSec.toFixed(2)} s</dd></> : null}
        {result.settingsSnapshot?.requestedDurationSec ? <><dt>{copy.requested}</dt><dd>{result.settingsSnapshot.requestedDurationSec} s</dd></> : null}
      </dl></details>
        {userId && result.audioUrl ? <AudioResultDestinations key={JSON.stringify([userId, result.jobId, result.audioUrl])}
          userId={userId} locale={locale} copy={copy} jobId={result.jobId} url={result.audioUrl}
          lipSync={lipSyncEnabled && snapshot?.pack === 'voice_only'} /> : null}
      </div>

    </article> : result?.status === 'failed' ? <div className={styles.status} role="alert">{appendConfirmedWalletRefund(failure ?? copy.failed, { paymentStatus: result.paymentStatus, locale })}</div> : result?.status === 'running' || result?.status === 'pending' ? <div className={styles.status} role="status">{copy.generating}</div> : null}
    {children}
  </aside>;
}
