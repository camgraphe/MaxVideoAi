'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { AudioGenerateResponse } from '@/lib/audio-generation';
import { clearAudioSubmissionId, getAudioSubmissionId } from '../_lib/audio-submission-identity';
import type { AudioJobDetail } from '../_lib/audio-workspace-types';

type Attempt = { owner: string; inputKey: string; id: string };
type Observation = Pick<AudioJobDetail, 'jobId' | 'status'>;

/** A replay can find an existing job before the initial request finishes. Only a
 * terminal result for that job lets the next click buy a fresh take. */
export function useAudioSubmission(owner: string | null, inputKey: string | undefined, observed: Observation | null) {
  const memory = useRef(new Map<string, string>());
  const [unresolved, setUnresolved] = useState(() => new Map<string, Attempt>());
  const jobId = observed?.jobId;
  const status = observed?.status;
  const attempt = jobId ? unresolved.get(jobId) : undefined;
  const watching = Boolean(attempt && attempt.owner === owner && attempt.inputKey === inputKey &&
    (status === 'pending' || status === 'running'));

  function start(userId: string, key: string): Attempt {
    return { owner: userId, inputKey: key, id: getAudioSubmissionId(userId, key, memory.current) };
  }

  function finish(submitted: Attempt, id: string) {
    clearAudioSubmissionId(submitted.owner, submitted.inputKey, memory.current, submitted.id);
    setUnresolved(previous => {
      if (previous.get(id)?.id !== submitted.id) return previous;
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
  }

  function receive(submitted: Attempt, response: Pick<AudioGenerateResponse, 'jobId' | 'status'>) {
    if (response.status === 'completed' || response.status === 'failed') {
      finish(submitted, response.jobId);
    } else {
      setUnresolved(previous => new Map(previous).set(response.jobId, submitted));
    }
  }

  useLayoutEffect(() => {
    if (jobId && attempt && attempt.owner === owner && (status === 'completed' || status === 'failed')) {
      finish(attempt, jobId);
    }
  }, [attempt, jobId, owner, status]);

  return { start, receive, watching };
}
