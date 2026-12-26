import { isWorkspaceTimelineVideoTrack } from '../workspace-timeline-tracks';
import type { WorkspaceTimelineItem, WorkspaceTimelineTrack } from '../workspace-types';
import {
  MIN_CLIP_DURATION_SEC,
  TIMELINE_SECOND_PRECISION,
  clampTimelineValue,
  snapTimelineValue,
  workspaceTimelineItemEndSec as itemEndSec,
} from './timeline-frames';
import { primaryTimelineItemFor, syncLinkedAudioWithVideo } from './timeline-linked-audio';
import { commitTimelineItemsWithoutOverlap } from './timeline-collisions';
import {
  clampSourceStartForDuration,
  maxResizeDurationForTimelineItem,
  resolveResizeTarget,
  sourceRightRoomForTimelineItem,
  sourceStartForTimelineItem,
  type WorkspaceTimelineTrimEdge,
} from './timeline-trim';

export type WorkspaceTimelineTrimMode = 'trim' | 'ripple' | 'roll';

function updateGroupItems(
  items: WorkspaceTimelineItem[],
  groupItems: WorkspaceTimelineItem[],
  updater: (item: WorkspaceTimelineItem) => WorkspaceTimelineItem
): WorkspaceTimelineItem[] {
  const groupIds = new Set(groupItems.map((groupItem) => groupItem.id));
  return items.map((item) => (groupIds.has(item.id) ? updater(item) : item));
}

function primaryTrackItems(items: WorkspaceTimelineItem[], track: WorkspaceTimelineTrack): WorkspaceTimelineItem[] {
  return items
    .filter((item) => item.track === track)
    .sort((left, right) => left.startSec - right.startSec);
}

// Imported cuts use frames / fps. A command can also read a saved start
// and duration that were each rounded to a microsecond. Recover an exact
// frame boundary only within that rounding error. Keep genuine gaps.
function rippleTime(seconds: number, fps?: number): number {
  if (fps) {
    const frameTime = Math.round(seconds * fps) / fps;
    if (Math.abs(frameTime - seconds) <= 2 / TIMELINE_SECOND_PRECISION) return frameTime;
  }
  return snapTimelineValue(seconds);
}

function contiguousTrackItemIdsAfter(
  items: WorkspaceTimelineItem[],
  track: WorkspaceTimelineTrack,
  afterSec: number,
  ignoredIds: Set<string>,
  fps?: number
): Set<string> {
  const attachedIds = new Set<string>();
  let nextStartSec = rippleTime(afterSec, fps);
  primaryTrackItems(items, track).forEach((item) => {
    if (ignoredIds.has(item.id)) return;
    if (rippleTime(item.startSec, fps) !== nextStartSec) return;
    attachedIds.add(item.id);
    nextStartSec = rippleTime(itemEndSec(item), fps);
  });
  return attachedIds;
}

function shiftAttachedTrackItemsAfter(
  items: WorkspaceTimelineItem[],
  track: WorkspaceTimelineTrack,
  afterSec: number,
  deltaSec: number,
  ignoredIds: Set<string>,
  fps?: number
): WorkspaceTimelineItem[] {
  if (deltaSec === 0) return items;
  const attachedIds = contiguousTrackItemIdsAfter(items, track, afterSec, ignoredIds, fps);
  if (!attachedIds.size) return items;
  return syncLinkedAudioWithVideo(items.map((item) => {
    if (!attachedIds.has(item.id)) return item;
    return {
      ...item,
      startSec: rippleTime(Math.max(0, item.startSec + deltaSec), fps),
    };
  }), fps ? attachedIds : undefined);
}

function nearestTrackItemAfter(items: WorkspaceTimelineItem[], item: WorkspaceTimelineItem): WorkspaceTimelineItem | null {
  return primaryTrackItems(items, item.track).find((candidate) => candidate.id !== item.id && candidate.startSec >= itemEndSec(item) - 0.25) ?? null;
}

function nearestTrackItemBefore(items: WorkspaceTimelineItem[], item: WorkspaceTimelineItem): WorkspaceTimelineItem | null {
  return primaryTrackItems(items, item.track)
    .filter((candidate) => candidate.id !== item.id && itemEndSec(candidate) <= item.startSec + 0.25)
    .at(-1) ?? null;
}

function maxRippleExpansionDurationBeforeBlocker(
  items: WorkspaceTimelineItem[],
  groupItems: WorkspaceTimelineItem[],
  primaryItem: WorkspaceTimelineItem,
  fps?: number
): number | null {
  const ignoredIds = new Set(groupItems.map((groupItem) => groupItem.id));
  return groupItems.reduce<number | null>((maxDurationSec, groupItem) => {
    const attachedIds = contiguousTrackItemIdsAfter(items, groupItem.track, itemEndSec(groupItem), ignoredIds, fps);
    const chainEndSec = items.reduce((endSec, candidate) => attachedIds.has(candidate.id) ? Math.max(endSec, itemEndSec(candidate)) : endSec, itemEndSec(groupItem));
    const blocker = primaryTrackItems(items, groupItem.track).find(
      (candidate) => !ignoredIds.has(candidate.id) && !attachedIds.has(candidate.id) && candidate.startSec >= chainEndSec
    );
    if (!blocker) return maxDurationSec;
    const blockerDurationSec = snapTimelineValue(primaryItem.durationSec + blocker.startSec - chainEndSec);
    return maxDurationSec === null ? blockerDurationSec : Math.min(maxDurationSec, blockerDurationSec);
  }, null);
}

function constrainTrimResizeToGroupTrackGaps(params: {
  edge: WorkspaceTimelineTrimEdge;
  groupItems: WorkspaceTimelineItem[];
  items: WorkspaceTimelineItem[];
  primaryItem: WorkspaceTimelineItem;
  safeDurationSec: number;
  safeStartSec: number;
}): { safeDurationSec: number; safeStartSec: number; sourceDeltaSec: number } {
  const groupIds = new Set(params.groupItems.map((groupItem) => groupItem.id));

  if (params.edge === 'start') {
    const previousEndSec = params.groupItems.reduce((maxTrackEndSec, groupItem) => {
      const trackEndSec = primaryTrackItems(params.items, groupItem.track)
        .filter((candidate) => !groupIds.has(candidate.id) && itemEndSec(candidate) <= groupItem.startSec)
        .reduce((maxEndSec, candidate) => Math.max(maxEndSec, itemEndSec(candidate)), 0);
      return Math.max(maxTrackEndSec, trackEndSec);
    }, 0);
    const primaryEndSec = itemEndSec(params.primaryItem);
    const safeStartSec = snapTimelineValue(Math.max(params.safeStartSec, previousEndSec));
    return {
      safeStartSec,
      safeDurationSec: snapTimelineValue(primaryEndSec - safeStartSec),
      sourceDeltaSec: snapTimelineValue(safeStartSec - params.primaryItem.startSec),
    };
  }

  const requestedEndSec = snapTimelineValue(params.safeStartSec + params.safeDurationSec);
  const nextStartSec = params.groupItems.reduce((minTrackStartSec, groupItem) => {
    const groupItemEndSec = itemEndSec(groupItem);
    const trackStartSec = primaryTrackItems(params.items, groupItem.track)
      .filter((candidate) => !groupIds.has(candidate.id) && candidate.startSec >= groupItemEndSec)
      .reduce((minStartSec, candidate) => Math.min(minStartSec, candidate.startSec), Number.POSITIVE_INFINITY);
    return Math.min(minTrackStartSec, trackStartSec);
  }, Number.POSITIVE_INFINITY);
  const safeEndSec = Number.isFinite(nextStartSec) ? Math.min(requestedEndSec, nextStartSec) : requestedEndSec;
  return {
    safeStartSec: params.safeStartSec,
    safeDurationSec: snapTimelineValue(Math.max(MIN_CLIP_DURATION_SEC, safeEndSec - params.safeStartSec)),
    sourceDeltaSec: 0,
  };
}

export function resizeWorkspaceTimelineItem(params: {
  items: WorkspaceTimelineItem[];
  itemId: string;
  edge: WorkspaceTimelineTrimEdge;
  nextStartSec: number;
  nextDurationSec: number;
  mode?: WorkspaceTimelineTrimMode;
  rippleFps?: number;
}): WorkspaceTimelineItem[] {
  const item = params.items.find((candidate) => candidate.id === params.itemId);
  if (!item) return params.items;
  const primaryItem = primaryTimelineItemFor(params.items, item);
  const groupId = primaryItem.linkedGroupId ?? null;
  const groupItems = groupId ? params.items.filter((candidate) => candidate.linkedGroupId === groupId) : [primaryItem];
  let { safeDurationSec, safeStartSec, sourceDeltaSec } = resolveResizeTarget({
    item: primaryItem,
    edge: params.edge,
    nextDurationSec: params.nextDurationSec,
  });
  const trimMode = params.mode ?? 'trim';

  if (trimMode === 'trim') {
    ({ safeDurationSec, safeStartSec, sourceDeltaSec } = constrainTrimResizeToGroupTrackGaps({
      edge: params.edge,
      groupItems,
      items: params.items,
      primaryItem,
      safeDurationSec,
      safeStartSec,
    }));
  }

  if (trimMode === 'ripple') {
    // A ripple keeps the clip on the sequence line. Its source in-point can
    // expand backwards even at timeline zero; the normal trim boundary cannot.
    safeDurationSec = snapTimelineValue(clampTimelineValue(params.nextDurationSec, MIN_CLIP_DURATION_SEC, maxResizeDurationForTimelineItem(primaryItem, params.edge)));
    sourceDeltaSec = params.edge === 'start' ? primaryItem.durationSec - safeDurationSec : 0;
    let nextDurationSec = safeDurationSec;
    let durationDeltaSec = snapTimelineValue(nextDurationSec - primaryItem.durationSec);
    if (durationDeltaSec >= 0) {
      const blockerDurationSec = maxRippleExpansionDurationBeforeBlocker(params.items, groupItems, primaryItem, params.rippleFps);
      if (blockerDurationSec !== null && nextDurationSec > blockerDurationSec) {
        if (blockerDurationSec <= primaryItem.durationSec) return params.items;
        safeDurationSec = blockerDurationSec;
        sourceDeltaSec = params.edge === 'start' ? primaryItem.durationSec - safeDurationSec : 0;
        nextDurationSec = safeDurationSec;
        durationDeltaSec = snapTimelineValue(nextDurationSec - primaryItem.durationSec);
      }
    }
    const resizedItems = updateGroupItems(params.items, groupItems, (candidate) => ({
      ...candidate,
      startSec: primaryItem.startSec,
      durationSec: nextDurationSec,
      sourceStartSec:
        params.edge === 'start'
          ? clampSourceStartForDuration(candidate, sourceStartForTimelineItem(candidate) + sourceDeltaSec, nextDurationSec)
          : candidate.sourceStartSec,
    }));
    const ignoredIds = new Set(groupItems.map((groupItem) => groupItem.id));
    const tracks = new Set(groupItems.map(candidate => candidate.track));
    const candidateItems = Array.from(tracks).reduce(
      (current, track) => shiftAttachedTrackItemsAfter(
        current, track, itemEndSec(primaryItem), durationDeltaSec, ignoredIds, params.rippleFps
      ),
      resizedItems
    );
    return commitTimelineItemsWithoutOverlap(params.items, candidateItems);
  }

  if (trimMode === 'roll') {
    const trackItems = primaryTrackItems(params.items, primaryItem.track);
    const neighborItem = params.edge === 'end'
      ? nearestTrackItemAfter(trackItems, primaryItem)
      : nearestTrackItemBefore(trackItems, primaryItem);
    if (!neighborItem) return params.items;

    const neighborGroupItems = neighborItem.linkedGroupId
      ? params.items.filter((candidate) => candidate.linkedGroupId === neighborItem.linkedGroupId)
      : [neighborItem];
    const rawDeltaSec = params.edge === 'end'
      ? safeDurationSec - primaryItem.durationSec
      : safeStartSec - primaryItem.startSec;
    const deltaMinSec = params.edge === 'end'
      ? Math.max(MIN_CLIP_DURATION_SEC - primaryItem.durationSec, -sourceStartForTimelineItem(neighborItem))
      : Math.max(MIN_CLIP_DURATION_SEC - neighborItem.durationSec, -sourceStartForTimelineItem(primaryItem));
    const deltaMaxSec = params.edge === 'end'
      ? Math.min(neighborItem.durationSec - MIN_CLIP_DURATION_SEC, sourceRightRoomForTimelineItem(primaryItem))
      : Math.min(primaryItem.durationSec - MIN_CLIP_DURATION_SEC, sourceRightRoomForTimelineItem(neighborItem));
    const deltaSec = snapTimelineValue(clampTimelineValue(rawDeltaSec, deltaMinSec, deltaMaxSec));
    if (deltaSec === 0) return params.items;

    const primaryGroupIds = new Set(groupItems.map((groupItem) => groupItem.id));
    const neighborGroupIds = new Set(neighborGroupItems.map((groupItem) => groupItem.id));
    const candidateItems = syncLinkedAudioWithVideo(params.items.map((candidate) => {
      if (primaryGroupIds.has(candidate.id)) {
        if (params.edge === 'end') {
          return {
            ...candidate,
            durationSec: snapTimelineValue(candidate.durationSec + deltaSec),
          };
        }
        return {
          ...candidate,
          startSec: snapTimelineValue(candidate.startSec + deltaSec),
          durationSec: snapTimelineValue(candidate.durationSec - deltaSec),
          sourceStartSec: clampSourceStartForDuration(candidate, sourceStartForTimelineItem(candidate) + deltaSec, snapTimelineValue(candidate.durationSec - deltaSec)),
        };
      }

      if (neighborGroupIds.has(candidate.id)) {
        if (params.edge === 'end') {
          return {
            ...candidate,
            startSec: snapTimelineValue(candidate.startSec + deltaSec),
            durationSec: snapTimelineValue(candidate.durationSec - deltaSec),
            sourceStartSec: clampSourceStartForDuration(candidate, sourceStartForTimelineItem(candidate) + deltaSec, snapTimelineValue(candidate.durationSec - deltaSec)),
          };
        }
        return {
          ...candidate,
          durationSec: snapTimelineValue(candidate.durationSec + deltaSec),
        };
      }

      return candidate;
    }));
    return commitTimelineItemsWithoutOverlap(params.items, candidateItems);
  }

  const candidateItems = params.items.map((candidate) => {
    if (!groupItems.some((groupItem) => groupItem.id === candidate.id)) return candidate;
    return {
      ...candidate,
      startSec: params.edge === 'start' ? safeStartSec : candidate.startSec,
      durationSec: safeDurationSec,
      sourceStartSec:
        params.edge === 'start'
          ? clampSourceStartForDuration(candidate, sourceStartForTimelineItem(candidate) + sourceDeltaSec, safeDurationSec)
          : candidate.sourceStartSec,
    };
  });
  return commitTimelineItemsWithoutOverlap(params.items, candidateItems);
}

export function toggleWorkspaceTimelineCrossfade(
  items: WorkspaceTimelineItem[],
  itemId: string,
  durationSec = 1
): WorkspaceTimelineItem[] {
  const item = items.find((candidate) => candidate.id === itemId);
  if (!item) return items;
  const primaryItem = primaryTimelineItemFor(items, item);
  if (!isWorkspaceTimelineVideoTrack(primaryItem.track)) return items;
  const nextItem = nearestTrackItemAfter(items, primaryItem);
  if (!nextItem) return items;
  const safeDurationSec = snapTimelineValue(Math.max(0.25, Math.min(durationSec, primaryItem.durationSec / 2, nextItem.durationSec / 2)));
  const hasSameTransition = primaryItem.transitionOut?.type === 'crossfade' && primaryItem.transitionOut.durationSec === safeDurationSec;
  return items.map((candidate) => {
    if (candidate.id !== primaryItem.id) return candidate;
    return {
      ...candidate,
      transitionOut: hasSameTransition ? null : { type: 'crossfade', durationSec: safeDurationSec },
    };
  });
}
