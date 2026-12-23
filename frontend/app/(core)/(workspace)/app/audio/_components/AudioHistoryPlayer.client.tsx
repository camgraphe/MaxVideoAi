'use client';

import type { Job } from '@/types/jobs';
import { audioJobMediaUrl } from '@/lib/audio-job-media';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import { AudioTakePlayer } from './AudioTakePlayer.client';

/** Duration in the feed can be a requested length. Only show a measurement before first play. */
export function AudioHistoryPlayer({ job, label, locale }: { job: Job; label: string; locale: string }) {
  const saved = job.settingsSnapshot;
  const seconds = saved && typeof saved === 'object' && 'measuredDurationSec' in saved
    && typeof saved.measuredDurationSec === 'number' ? saved.measuredDurationSec : undefined;
  return <AudioTakePlayer compact label={label} copy={audioCreationCopy(locale)} locale={locale}
    seconds={seconds} source={audioJobMediaUrl(job.jobId, 'audio')} />;
}
