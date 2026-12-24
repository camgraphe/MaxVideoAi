'use client';
import { useRouter } from 'next/navigation';
import { authFetch } from '@/lib/authFetch';
import { storyboardOpeningCrop } from '@/lib/storyboard-opening';
import { getStoryboardDestination, STORYBOARD_OPENING_DESTINATION, type StoryboardPreset, type StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import { STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY, buildStoryboardGeneratorHandoff, buildStoryboardGeneratorHandoffUrl } from '@/lib/storyboard-generator-handoff';
import { storyboardSampleSheet, sampleFromHandoff } from '@/lib/storyboard-sample-sheet';
import type { HappyWanEngineId } from '@/lib/happywan';
import type { StoryboardFilmPreview } from '../_lib/storyboard-film-preview';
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
  destination: StoryboardPreset;
  onFailure: () => void;
};

export function useStoryboardVideoTransfer({
  owner, captureAccountRequest, selectedBoard, selectedImage, selectedImageJobId, selectedRecentOutput,
  recentOutputs, selectedKlingFirstFrame, destination, onFailure,
}: Props) {
  const router = useRouter();
  // Going back can restore a local snapshot taken before the library replied.
  const listed = selectedImageJobId ? recentOutputs.find(row => row.jobId === selectedImageJobId) : undefined;
  const current = selectedRecentOutput ?? listed;
  const boardRef = storyboardImageRef(selectedRecentOutput?.ref ?? listed?.ref, selectedImageJobId);
  const persisted = current && buildKlingFirstFrameFromRecentOutput(current);
  const openingRef = selectedKlingFirstFrame ? storyboardImageRef(selectedKlingFirstFrame.ref ??
    (persisted && selectedKlingFirstFrame.jobId && persisted.jobId === selectedKlingFirstFrame.jobId ? persisted.ref : undefined),
  selectedKlingFirstFrame.jobId) : undefined;

  async function applySelectedImageToGenerator(useOpening = false, openingOnly = false, videoPrompt?: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution) {
    const request = captureAccountRequest();
    if (!selectedImage?.url || !owner || !request || (destination === 'universal' && !openingOnly)) return false;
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
        targetModel: openingOnly || destination === 'universal' ? STORYBOARD_OPENING_DESTINATION.id : destination,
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

  function applyExampleToGenerator(count: GridCount, portrait: boolean, videoPrompt: string, generateAudio?: boolean, resolution?: StoryboardVideoResolution, rescue = false, durationSec = 10, part?: 'key' | 'gate') {
    if (selectedImage || destination === 'universal' || (owner && !captureAccountRequest())) return false;
    try {
      const sample = storyboardSampleSheet(count, portrait, rescue, part);
      const handoff = buildStoryboardGeneratorHandoff({
        frameCount: count, durationSec,
        orientation: portrait ? 'portrait' : 'landscape', videoPrompt, generateAudio, resolution, targetModel: destination,
        imageUrl: window.location.origin + sample.src, width: sample.width, height: sample.height,
      });
      window.sessionStorage.setItem(`${STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY}:${owner ?? 'anon'}`, JSON.stringify(handoff));
      router.push(buildStoryboardGeneratorHandoffUrl(handoff));
      return true;
    } catch { onFailure(); return false; }
  }

  function applyFilmToGenerator(film: StoryboardFilmPreview, targetModel: HappyWanEngineId,
    resolution: StoryboardVideoResolution, generateAudio: boolean) {
    const request = owner && captureAccountRequest();
    if (!film.prompt || film.issue || (owner && !request) ||
      (!film.example && (!owner || !selectedImageJobId || film.sheets.at(-1)?.jobId !== selectedImageJobId))) return false;
    try {
      const [first, ...following] = film.sheets.map(sheet => film.example
        ? { ...sheet, imageUrl: window.location.origin + sheet.imageUrl } : sheet);
      const handoff = buildStoryboardGeneratorHandoff({
        ...first, targetModel, resolution, generateAudio, videoPrompt: film.prompt,
        durationSec: film.cuts.at(-1)!, orientation: first.aspectRatio === '9:16' ? 'portrait' : 'landscape',
        film: { firstDurationSec: first.durationSec, following },
      });
      if ((request && !request.isCurrent()) || (film.example && !sampleFromHandoff(handoff, window.location.origin))) return false;
      window.sessionStorage.setItem(`${STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY}:${owner ?? 'anon'}`, JSON.stringify(handoff));
      if (selectedImageJobId) replaceStoryboardJob(selectedImageJobId);
      router.push(buildStoryboardGeneratorHandoffUrl(handoff));
      return true;
    } catch { onFailure(); return false; }
  }

  return { applySelectedImageToGenerator, applyExampleToGenerator, applyFilmToGenerator, boardRef, openingRef };
}
