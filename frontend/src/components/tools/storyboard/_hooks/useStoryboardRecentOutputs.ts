'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { missingFilmParent } from '../_lib/storyboard-lineage';
import type { StoryboardSequence } from '@/lib/storyboard-sequence';
import { replaceStoryboardJob } from '../_lib/storyboard-target';
import { authFetch } from '@/lib/authFetch';
import type { CaptureStoryboardAccountRequest } from './useStoryboardAccountScope';
import type { StoryboardGeneratorHandoffDraft } from '@/lib/storyboard-generator-handoff';
import type { ToolAssetRef } from '@/lib/toolbox/contract';

export type StoryboardRecentOutput = {
  ref?: ToolAssetRef;
  id: string;
  jobId: string | null;
  url: string;
  thumbUrl: string | null;
  previewUrl: string | null;
  width: number | null;
  height: number | null;
  mime: string | null;
  createdAt: string | null;
  isSaved: boolean;
  storyboard?: StoryboardGeneratorHandoffDraft | null;
  klingFirstFrame?: {
    id: string;
    jobId: string | null;
    url: string;
    thumbUrl: string | null;
    previewUrl: string | null;
    width: number | null;
    height: number | null;
    mime: string | null;
    createdAt: string | null;
  } | null;
};

type StoryboardRecentOutputsResponse = {
  ok?: boolean;
  outputs?: StoryboardRecentOutput[];
  nextCursor?: string | null;
  error?: string;
};

const STORYBOARD_RECENT_OUTPUTS_URL = '/api/media-library/recent-outputs?limit=18&kind=image&surface=storyboard';

type InitialSelection = {
  activeJobId?: string | null;
  activeSequence?: StoryboardSequence;
  jobId?: string;
  onOpen: (output: StoryboardRecentOutput) => void;
  onMissing: () => void;
};

export function useStoryboardRecentOutputs(captureAccountRequest: CaptureStoryboardAccountRequest, initial?: InitialSelection) {
  const selection = useRef(initial);
  const requested = initial?.jobId;
  const [opening, setOpening] = useState(Boolean(requested));
  useEffect(() => { selection.current = initial; }, [initial]);
  const [outputs, setOutputs] = useState<StoryboardRecentOutput[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const [cursor, setCursor] = useState<string | null>(null);

  const read = useCallback(async (page?: { cursor: string } | { jobId: string }) => {
    const attempt = ++sequence.current;
    const request = captureAccountRequest();
    if (!request) {
      setOutputs([]);
      setError(null);
      return [];
    }
    const isCurrent = () => request.isCurrent() && attempt === sequence.current;

    setLoading(true);
    setError(null);
    try {
      const url = page ? STORYBOARD_RECENT_OUTPUTS_URL + '&' + new URLSearchParams(page).toString() : STORYBOARD_RECENT_OUTPUTS_URL;
      const response = await authFetch(url, {
        headers: { Authorization: `Bearer ${request.accessToken}` }, signal: request.signal,
      });
      const payload = (await response.json().catch(() => null)) as StoryboardRecentOutputsResponse | null;
      if (!isCurrent()) return [];
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error ?? 'recent_outputs_failed');
      }
      const nextOutputs = Array.isArray(payload.outputs) ? payload.outputs.filter((output) => Boolean(output.url)) : [];
      if (page && 'jobId' in page) {
        const match = nextOutputs.find(output => output.jobId === page.jobId);
        if (!match) throw new Error('board_unavailable');
        setOutputs(previous => [...previous.filter(row => row.id !== match.id), match]);
        return [match];
      }
      setCursor(payload.nextCursor ?? null);
      setOutputs(previous => page ? [...previous, ...nextOutputs.filter(row => !previous.some(old => old.id === row.id))] : nextOutputs);
      return nextOutputs;
    } catch (loadError) {
      if (!isCurrent()) return [];
      setError(loadError instanceof Error ? loadError.message : 'recent_outputs_failed');
      return [];
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [captureAccountRequest]);

  const refresh = useCallback(() => read(), [read]);
  useEffect(() => {
    let active = true;
    async function initialize() {
      const first = await refresh();
      if (!requested || !active) return;
      const match = first.find(row => row.jobId === requested) ?? (await read({ jobId: requested }))[0];
      if (!active) return;
      if (captureAccountRequest()?.isCurrent()) {
        // Consume once so a refresh, a new board or an account switch cannot
        // select a prior version again. The reader always verifies ownership.
        if (match) selection.current?.onOpen(match);
        else selection.current?.onMissing();
        replaceStoryboardJob(null);
      }
      setOpening(false);
    }
    void initialize();
    return () => { active = false; sequence.current += 1; };
  }, [refresh, read, requested, captureAccountRequest]);

  // The most recent page can omit the first two boards of an older film.
  // Read each by its exact, owner-verified id. Stop on a gap or error. Do
  // not move the selection, consume the pagination cursor or retry in a loop.
  const parent = missingFilmParent(initial?.activeJobId ?? null, initial?.activeSequence, outputs);
  useEffect(() => {
    if (parent && !opening && !loading && !error) void read({ jobId: parent });
  }, [parent, opening, loading, error, read]);

  return {
    outputs,
    opening,
    loading,
    error,
    refresh,
    older: cursor ? () => { void read({ cursor }); } : undefined,
    locate: async (jobId: string, select: (output: StoryboardRecentOutput) => void) => {
      const match = outputs.find(row => row.jobId === jobId) ?? (await read({ jobId }))[0];
      if (match && captureAccountRequest()?.isCurrent()) select(match);
    },
  };
}
