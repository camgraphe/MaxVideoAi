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

test('moving on the first lane leaves a separate linked group and its locked audio intact', () => {
  const overlay: WorkspaceTimelineItem = {
    ...clip('overlay', 10, 60, 0), track: 'video-2', linkedGroupId: 'other-pair',
  };
  // The extracted track can carry independently measured source metadata.
  const sound: WorkspaceTimelineItem = {
    ...overlay, id: 'outside', track: 'audio-2', mediaKind: 'audio', sourceDurationSec: 12,
  };
  for (const locked of [false, true]) {
    const next = edit([...before, overlay, sound], move, 24, locked ? ['audio-2'] : []);
    assert.deepEqual(frames(next).map(x => x[0]), ['clock', 'impact', 'wide']);
    assert.deepEqual(next.find(x => x.id === 'outside'), sound);
    assert.deepEqual(next.find(x => x.id === 'overlay'), overlay);
  }
});

test('moving a linked pair into an occupied audio range leaves the edit unchanged', () => {
  const clock = {...before[2], linkedGroupId: 'pair'};
  const audio: WorkspaceTimelineItem = {...clock, id: 'peer', track: 'audio', mediaKind: 'audio'};
  const voice: WorkspaceTimelineItem = {...clip('voice', 0, 60, 0), track: 'audio', mediaKind: 'audio'};
  const input = [before[0], before[1], clock, audio, voice];
  assert.deepEqual(edit(input, move, 24, []), input);
});

test('inserting at an interior cut keeps a leading gap and survives a repeated command', () => {
  const row = [before[2], before[0], before[1]].map(item => ({...item, startSec: item.startSec + 2}));
  const middle = {...move, startFrame: 83};
  const next = edit(row, middle, 24, []);
  assert.deepEqual(frames(next), [['impact',48,35,85],['clock',83,48,193],['wide',131,48,145]]);
  assert.deepEqual(edit(next, middle, 24, []), next);
});

test('command trims keep touching clips attached after microsecond rounding, and leave a real gap alone', () => {
  for (const fps of [24, 25, 30, 60]) {
    const start = fps + 1;
    const length = 2 * fps + 1;
    const end = start + length;
    const packed = (frame: number) => Math.round(frame / fps * 1e6) / 1e6;
    const input = [
      { ...clip('first',start,length,0,fps), startSec:packed(start), durationSec:packed(length) },
      { ...clip('next',end,2*fps,0,fps), startSec:packed(end) },
      { ...clip('after-gap',end+2*fps+1,fps,0,fps), startSec:packed(end+2*fps+1) },
    ];
    const trimmed = edit(input, {kind:'trim',clipId:'first',edge:'end',durationFrames:fps}, fps, []);
    assert.deepEqual(frames(trimmed,fps),[
      ['first',start,fps,0],['next',start+fps,2*fps,0],['after-gap',end+2*fps+1,fps,0],
    ]);
  }
});

test('ripple trims leave the audio metadata of unrelated video tracks untouched', () => {
  const overlay: WorkspaceTimelineItem = { ...clip('overlay', 10, 60, 0), track:'video-2', linkedGroupId:'overlay' };
  const voice: WorkspaceTimelineItem = { ...overlay, id:'outside', track:'audio-2', mediaKind:'audio', sourceDurationSec:12 };
  const trimmed = edit([...before,overlay,voice], {kind:'trim',clipId:'impact',edge:'end',durationFrames:30}, 24, ['audio-2']);
  assert.deepEqual(frames(trimmed),[['impact',0,30,85],['wide',30,48,145],['clock',78,48,193]]);
  assert.deepEqual(trimmed.find(item=>item.id==='outside'), voice);
});

test('repeated cuts stay on the frame grid across all Studio rates', () => {
  for (const fps of [24, 25, 30, 60]) {
    const row = Array.from({length: 8}, (_, i) => clip(String(i), i * (2 * fps + 1), 2 * fps + 1, 0, fps));
    let current = row;
    for (let i = 0; i < row.length; i++) {
      const clipId = row[row.length - 1 - i].id;
      current = edit(current, {kind:'move', clipId, startFrame:0}, fps, []);
      current = edit(current, {kind:'trim', clipId, edge:'end', durationFrames:fps + i}, fps, []);
      const result = frames(current, fps);
      assert.deepEqual(result[0], [clipId,0,fps + i,0]);
      for (let j = 1; j < result.length; j++) {
        assert.equal(result[j][1], Number(result[j-1][1]) + Number(result[j-1][2]));
      }
    }
  }
});
