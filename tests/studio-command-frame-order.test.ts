import assert from 'node:assert/strict';
import test from 'node:test';
import type {WorkspaceTimelineItem} from '../frontend/app/(core)/(workspace)/app/studio/_shared/_lib/workspace-types';
import {applyConversationTimelineEdit as edit} from '../frontend/lib/studio/conversation-timeline-editing';
import {timelineTrackHasOverlap} from '../frontend/app/(core)/(workspace)/app/studio/_shared/_lib/timeline/timeline-collisions';

function clip(id:string, start:number, duration:number, source:number, fps=24): WorkspaceTimelineItem {
  return {
    id, outputNodeId: 'source-' + id, title:id, track:'video', mediaKind:'video',
    startSec: start / fps, durationSec: duration / fps, sourceStartSec:source / fps,
    sourceDurationSec: 241 / fps, status:'completed', mediaUrl:'https://example.test/clip.mp4',
  };
}

function frames(items: WorkspaceTimelineItem[], fps=24) {
  return items.filter(x=>x.track === 'video').sort((a,b)=>a.startSec-b.startSec)
    .map(x=>[x.id,Math.round(x.startSec*fps),Math.round(x.durationSec*fps),Math.round((x.sourceStartSec??0)*fps)]);
}

const before = [clip('impact',0,35,85),clip('wide',35,48,145),clip('clock',83,48,193)];
const move = {kind:'move', clipId:'clock', startFrame:0} as const;
const cut = {kind:'trim', clipId:'clock', edge:'end', durationFrames:37} as const;

test('a command to open on the last shot is exact, regardless of the relative widths', () => {
  const reordered = edit(before,move,24,[]);
  assert.deepEqual(frames(reordered),[['clock',0,48,193],['impact',48,35,85],['wide',83,48,145]]);
  const fiveSeconds = edit(reordered,cut,24,[]);
  assert.deepEqual(frames(fiveSeconds),[['clock',0,37,193],['impact',37,35,85],['wide',72,48,145]]);
  assert.equal(timelineTrackHasOverlap(fiveSeconds),false);
  assert.deepEqual(frames(before),[['impact',0,35,85],['wide',35,48,145],['clock',83,48,193]]);
});

test('a 37-frame ripple trim after 35 whole frames must survive the collision check', () => {
  const middle = [before[0],clip('clock',35,48,193),clip('wide',83,48,145)];
  assert.deepEqual(frames(edit(middle,cut,24,[])),[['impact',0,35,85],['clock',35,37,193],['wide',72,48,145]]);
});

test('a move to zero on equal clips also prepends and changes no unrelated track', () => {
  const other: WorkspaceTimelineItem = {...clip('voice',15,66,2),track:'audio',mediaKind:'audio'};
  const r = edit([clip('impact',0,48,85),clip('clock',48,48,193),other],move,24,['audio']);
  assert.deepEqual(frames(r),[['clock',0,48,193],['impact',48,48,85]]);
  assert.deepEqual(r.find(x=>x.id==='voice'),other);
});

test('moving an extracted audio pair respects locked tracks and preserves the source', () => {
  const linked = {...before[2],linkedGroupId:'pair'};
  const audio: WorkspaceTimelineItem = {...linked,id:'peer',track:'audio',mediaKind:'audio'};
  const input = [before[0],before[1],linked,audio];
  assert.throws(()=>edit(input,move,24,['audio']),/locked/i);
  const r=edit(input,move,24,[]);
  assert.equal(r.find(x=>x.id==='peer')?.startSec,0);
  assert.equal(r.find(x=>x.id==='peer')?.sourceStartSec,linked.sourceStartSec);
});

test('a genuine overlap of one frame is still rejected at the supported frame rates', () => {
  for (const fps of [24,25,30,60]) {
    const row = [clip('left',0,75,0,fps),clip('right',74,63,0,fps)];
    assert.equal(timelineTrackHasOverlap(row), true);
  }
});
