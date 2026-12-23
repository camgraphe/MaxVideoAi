'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

export function useStoryboardRecentOutputs(captureAccountRequest: CaptureStoryboardAccountRequest) {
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
        setOutputs(previous => previous.some(row => row.id === match.id) ? previous : [...previous, match]);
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
    void refresh();
    return () => { sequence.current += 1; };
  }, [refresh]);

  return {
    outputs,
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
