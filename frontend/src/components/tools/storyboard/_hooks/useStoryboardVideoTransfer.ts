'use client';
import { useRouter } from 'next/navigation';
import { authFetch } from '@/lib/authFetch';
import { storyboardOpeningCrop } from '@/lib/storyboard-opening';
import { getStoryboardDestination, STORYBOARD_OPENING_DESTINATION, type StoryboardDestinationId, type StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import { STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY, buildStoryboardGeneratorHandoff, buildStoryboardGeneratorHandoffUrl } from '@/lib/storyboard-generator-handoff';
import { storyboardSampleSheet } from '@/lib/storyboard-sample-sheet';
import { isGridCount, type GridCount } from '@/lib/storyboard-grid';
import { storyboardImageRef } from '@/lib/storyboard-reference-identity';
import type { KlingFirstFrameState, StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import { buildKlingFirstFrameFromRecentOutput } from '../_lib/storyboard-kling-first-frame-storage';
import { replaceStoryboardJob } from '../_lib/storyboard-target';
import type { storyboardSnapshot } from '../_lib/storyboard-revision';
import type { StoryboardRecentOutput } from './useStoryboardRecentOutputs';
import type { CaptureStoryboardAccountRequest } from './useStoryboardAccountScope';

type Props = {
  owner?: string;
  captureAccountRequest: CaptureStoryboardAccountRequest;
  selectedBoard: ReturnType<typeof storyboardSnapshot>;
  selectedImage: StoryboardGeneratedImage | null;
  selectedImageJobId: string | null;
  selectedRecentOutput: StoryboardRecentOutput | null;
  recentOutputs: StoryboardRecentOutput[];
  selectedKlingFirstFrame: KlingFirstFrameState | null;
  destination: StoryboardDestinationId;
  onFailure: () => void;
};

export function useStoryboardVideoTransfer({
  owner, captureAccountRequest, selectedBoard, selectedImage, selectedImageJobId, selectedRecentOutput,
  recentOutputs, selectedKlingFirstFrame, destination, onFailure,
}: Props) {
  const router = useRouter();
  const current = selectedRecentOutput ?? (selectedImageJobId ? recentOutputs.find(row => row.jobId === selectedImageJobId) : undefined);
  const boardRef = storyboardImageRef(current?.ref, selectedImageJobId);
  const persisted = current && buildKlingFirstFrameFromRecentOutput(current);
  const openingRef = selectedKlingFirstFrame ? storyboardImageRef(selectedKlingFirstFrame.ref ??
    (persisted && selectedKlingFirstFrame.jobId && persisted.jobId === selectedKlingFirstFrame.jobId ? persisted.ref : undefined),
  selectedKlingFirstFrame.jobId) : undefined;

  async function applySelectedImageToGenerator(useOpening = true, openingOnly = false, videoPrompt?: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution) {
    const request = captureAccountRequest();
    if (!selectedImage?.url || !owner || !request) return false;
    const opening = useOpening && (openingOnly || getStoryboardDestination(destination)?.opening) ? selectedKlingFirstFrame : null;
    try {
      let start = opening?.image;
      let startRef = opening ? openingRef : undefined;
      if (openingOnly && !opening) {
        const { frameCount, orientation, layout } = selectedBoard;
        const geometry = layout === 'visual' && isGridCount(frameCount)
          ? storyboardOpeningCrop(selectedImage, frameCount, orientation === 'portrait') : undefined;
        if (!geometry || !selectedImageJobId) return false;
        const response = await authFetch('/api/tools/storyboard/frame', {
          method: 'POST', headers: { Authorization: 'Bearer ' + request.accessToken, 'Content-Type': 'application/json' },
          signal: request.signal, body: JSON.stringify({ jobId: selectedImageJobId }),
        }, request.isCurrent, owner);
        if (!request.isCurrent() || !response.ok) return false;
        const { frame } = await response.json();
        startRef = storyboardImageRef(frame?.ref);
        if (!request.isCurrent() || startRef?.type !== 'asset' || typeof frame?.url !== 'string' ||
            frame.width !== geometry.output.width || frame.height !== geometry.output.height) return false;
        start = frame;
      }
      const handoff = buildStoryboardGeneratorHandoff({
        ...selectedBoard, videoPrompt, generateAudio, resolution,
        targetModel: openingOnly ? STORYBOARD_OPENING_DESTINATION.id : destination,
        imageUrl: selectedImage.url,
        thumbUrl: selectedImage.thumbUrl ?? null,
        jobId: selectedImageJobId,
        imageRef: boardRef,
        startFrameImageUrl: start?.url,
        startFrameThumbUrl: start?.thumbUrl,
        startFrameJobId: opening?.jobId,
        startFrameRef: startRef,
        startFrameWidth: start?.width,
        startFrameHeight: start?.height,
        width: selectedImage.width ?? null,
        height: selectedImage.height ?? null,
      });
      window.sessionStorage.setItem(`${STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY}:${owner}`, JSON.stringify(handoff));
      if (selectedImageJobId) replaceStoryboardJob(selectedImageJobId);
      router.push(buildStoryboardGeneratorHandoffUrl(handoff));
      return true;
    } catch {
      if (request.isCurrent()) onFailure();
      return false;
    }
  }

  function applyExampleToGenerator(count: GridCount, portrait: boolean, videoPrompt: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution, rescue = false) {
    if (selectedImage || (owner && !captureAccountRequest())) return false;
    try {
      const sample = storyboardSampleSheet(count, portrait, rescue);
      const handoff = buildStoryboardGeneratorHandoff({
        frameCount: count, durationSec: ({ 4: 6, 6: 10, 8: 15 })[count],
        orientation: portrait ? 'portrait' : 'landscape', videoPrompt, generateAudio, resolution, targetModel: destination,
        imageUrl: window.location.origin + sample.src, width: sample.width, height: sample.height,
      });
      window.sessionStorage.setItem(`${STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY}:${owner ?? 'anon'}`, JSON.stringify(handoff));
      router.push(buildStoryboardGeneratorHandoffUrl(handoff));
      return true;
    } catch { onFailure(); return false; }
  }

  return { applySelectedImageToGenerator, applyExampleToGenerator, boardRef, openingRef };
}
