import type { WorkspaceTimelineItem, WorkspaceTimelineTrack } from '../workspace-types';
import { TIMELINE_SECOND_PRECISION, workspaceTimelineItemEndSec } from './timeline-frames';

export function timelineRangeOverlapsItem(
  item: WorkspaceTimelineItem,
  rangeStartSec: number,
  rangeEndSec: number
): boolean {
  // Montage imports use frames / fps. Ripple edits round to microseconds.
  // Two representations of the very same cut can differ by one rounding unit.
  const tolerance = 1 / TIMELINE_SECOND_PRECISION;
  return workspaceTimelineItemEndSec(item) - rangeStartSec > tolerance &&
    rangeEndSec - item.startSec > tolerance;
}

export function timelineItemsOverlapOnSameTrack(
  left: WorkspaceTimelineItem,
  right: WorkspaceTimelineItem
): boolean {
  return left.track === right.track && timelineRangeOverlapsItem(left, right.startSec, workspaceTimelineItemEndSec(right));
}

export function timelineTrackHasOverlap(
  items: WorkspaceTimelineItem[],
  track?: WorkspaceTimelineTrack
): boolean {
  const trackItems = items
    .filter((item) => !track || item.track === track)
    .sort((left, right) => left.track.localeCompare(right.track) || left.startSec - right.startSec);

  return trackItems.some((item, index) => {
    const nextItem = trackItems[index + 1];
    return Boolean(nextItem && timelineItemsOverlapOnSameTrack(item, nextItem));
  });
}

export function commitTimelineItemsWithoutOverlap(
  originalItems: WorkspaceTimelineItem[],
  candidateItems: WorkspaceTimelineItem[]
): WorkspaceTimelineItem[] {
  return timelineTrackHasOverlap(candidateItems) ? originalItems : candidateItems;
}
