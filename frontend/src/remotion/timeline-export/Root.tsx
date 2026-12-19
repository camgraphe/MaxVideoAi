import React from 'react';
import { Composition } from 'remotion';
import { secondsToFrames } from './frame-range';
import { TimelineComposition } from './TimelineComposition';
import type { TimelineExportRenderProps } from './types';

const defaultProps: TimelineExportRenderProps = {
  manifest: {
    version: 1,
    source: 'maxvideoai-editor',
    projectName: 'Timeline Export',
    sequenceId: 'sequence-main',
    sequenceName: 'Main sequence',
    createdAt: new Date(0).toISOString(),
    status: 'ready',
    durationSec: 1,
    exportRange: { mode: 'sequence', startSec: 0, endSec: 1, durationSec: 1 },
    tracks: [],
    issues: [],
  },
  width: 1920,
  height: 1080,
  fps: 30,
  includeAudio: true,
  mediaTrust: 'untrusted',
};

export function RemotionTimelineExportRoot() {
  return (
    <Composition
      id="MaxVideoAITimelineExport"
      component={TimelineComposition}
      durationInFrames={30}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={defaultProps}
      calculateMetadata={({ props }) => ({
        // The manifest stores milliseconds. Match the clips' rounding so 49 frames
        // at 24 fps (2.042 s) cannot acquire a 50th, empty frame.
        durationInFrames: Math.max(1, secondsToFrames(props.manifest.durationSec, props.fps)),
        fps: props.fps,
        width: props.width,
        height: props.height,
      })}
    />
  );
}

export default RemotionTimelineExportRoot;
