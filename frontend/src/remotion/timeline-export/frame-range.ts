import type { WorkspaceTimelineRenderClip } from '../../../app/(core)/(workspace)/app/studio/_shared/_lib/workspace-timeline-render';

export function secondsToFrames(seconds: number, fps: number): number {
  return Math.max(0, Math.round(seconds * fps));
}

// Each cut has one frame number, shared by the outgoing and incoming clips.
// Rounding the length separately can drop or double a frame on each side.
export function clipFrameRange(
  clip: Pick<WorkspaceTimelineRenderClip, 'startSec' | 'endSec' | 'sourceStartSec'>,
  fps: number
) {
  const from = secondsToFrames(clip.startSec, fps);
  const durationInFrames = secondsToFrames(clip.endSec, fps) - from;
  if (durationInFrames <= 0) return null;
  const trimBefore = secondsToFrames(clip.sourceStartSec, fps);
  return { from, durationInFrames, trimBefore, trimAfter: trimBefore + durationInFrames };
}
