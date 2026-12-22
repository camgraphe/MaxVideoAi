'use client';

import { audioJobMediaUrl } from '@/lib/audio-job-media';
import { reusableSpeakerName } from '../_lib/audio-creation-reuse';
import { AUDIO_VOICE_MODEL_LABELS, isAudioVoiceModel } from '@/lib/audio-generation';
import { findElevenVoice } from '@/lib/audio-eleven-voices';
import type { ReactNode } from 'react';
import { AudioLines, Download, RotateCcw } from 'lucide-react';
import type { AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioJobDetail } from '../_lib/audio-workspace-types';
import type { AudioCreationCopy } from '../_lib/audio-creation-copy';
import styles from './audio-creation.module.css';
export function AudioCreationResults({ intent, copy, result, pending, onReuse, onNewLine, children }: { intent: AudioCreationIntent; copy: AudioCreationCopy; result: AudioJobDetail | null; pending: number; onReuse: () => void; onNewLine?: () => void; children?: ReactNode }) {
  const snapshot = result?.settingsSnapshot;
  const speaker = intent === 'voice' && onNewLine ? reusableSpeakerName(snapshot, copy.reference) : null;
  const voiceLabel = speaker && isAudioVoiceModel(snapshot?.voiceModel)
    ? `${AUDIO_VOICE_MODEL_LABELS[snapshot.voiceModel]} · ${speaker}` : null;
  return <aside className={styles.results} aria-label={copy.listen}>
    <h2>{copy.listen}</h2>
    {pending > 0 ? <div className={styles.status} role="status">{copy.generating}{pending > 1 ? ` (${pending})` : ''}<small>{copy.generatingHint}</small></div> : null}
    {result?.audioUrl || result?.videoUrl ? <article className={styles.player}>
      <strong>{voiceLabel ?? result.engineLabel ?? copy.output}</strong>
      {result.videoUrl ? <video key={result.videoUrl} controls preload="none" src={audioJobMediaUrl(result.jobId, 'video')} poster={result.thumbUrl ?? undefined} /> : null}
      {result.audioUrl ? <audio key={result.audioUrl} controls preload="none" src={audioJobMediaUrl(result.jobId, 'audio')} aria-label={copy.output} /> : null}
      <div className={styles.playerActions}>
        {voiceLabel ? <button type="button" className={styles.newLine} onClick={onNewLine}><AudioLines size={17} aria-hidden />{copy.newLine}</button> : null}
        <a href={audioJobMediaUrl(result.jobId, result.audioUrl ? 'audio' : 'video')} target="_blank" rel="noreferrer" download aria-label={copy.download} title={copy.download}><Download size={18} aria-hidden /></a>
        {snapshot ? <button type="button" onClick={onReuse} aria-label={copy.reuse} title={copy.reuse}><RotateCcw size={18} aria-hidden /></button> : null}
      </div>
      <details className={styles.metadata}><summary>{copy.details}</summary><dl>
        {result.settingsSnapshot?.elevenVoiceId ? <><dt>{copy.voice}</dt><dd>{findElevenVoice(result.settingsSnapshot.elevenVoiceId)?.name ?? result.settingsSnapshot.elevenVoiceId}</dd></> : null}
        <dt>Job</dt><dd>{result.jobId}</dd>
        {Object.entries(result.settingsSnapshot?.providers ?? {}).flatMap(([role, value]) => value && typeof value === 'object' && 'model' in value && typeof value.model === 'string' ? [<div key={role} className={styles.providerDetail}><dt>{copy.model}</dt><dd>{value.model}</dd></div>] : [])}
        {result.settingsSnapshot?.measuredDurationSec ? <><dt>{copy.measured}</dt><dd>{result.settingsSnapshot.measuredDurationSec.toFixed(2)} s</dd></> : null}
        {result.settingsSnapshot?.requestedDurationSec ? <><dt>{copy.requested}</dt><dd>{result.settingsSnapshot.requestedDurationSec} s</dd></> : null}
      </dl></details>
    </article> : result?.status === 'failed' ? <div className={styles.status} role="alert">{copy.failed}</div> : result?.status === 'running' || result?.status === 'pending' ? <div className={styles.status} role="status">{copy.generating}</div> : <div className={styles.empty}><div className={styles.monitor} aria-hidden><span /></div></div>}
    {children}
  </aside>;
}
