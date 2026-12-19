import assert from 'node:assert/strict';
import test from 'node:test';
import {timelineExportAudioSettings} from '../frontend/src/server/timeline-exports/audio-timing';

const settings = timelineExportAudioSettings({durationInFrames:720,fps:24});
const args = ['-i','image.mp4','-i','mix.aac','-c:a','copy','-c:v','copy','-f','mp4','out.mp4'];

test('timeline export accounts for priming once on the final AAC mix', () => {
  const change = settings.ffmpegOverride;
  const before = [...args];
  const mux = change({type:'stitcher',args});
  assert.equal(settings.audioCodec, 'aac');
  assert.equal(settings.sampleRate, 48000);
  assert.deepEqual(args,before);
  assert.deepEqual(mux.slice(0,10),['-i','image.mp4','-itsoffset','-0.042666667','-t','30.000000000','-i','mix.aac','-c:a','copy']);
  assert.ok(mux[mux.indexOf('-bsf:a')+1].includes('30.000000000/TB'));
  assert.deepEqual(mux.slice(-5),args.slice(-5));
  assert.ok(!mux.includes('-shortest'));
  assert.deepEqual(change({type:'stitcher',args:mux}),mux);
});

test('the audio limit follows the exact picture length instead of rounded milliseconds', () => {
  for (const fps of [24,25,30,60]) {
    const {ffmpegOverride} = timelineExportAudioSettings({durationInFrames:721,fps});
    const mux = ffmpegOverride({type:'stitcher',args});
    assert.ok(Math.abs(Number(mux[mux.indexOf('-t')+1])-721/fps)<1e-8);
  }
});

test('silent output, source files, other containers and pre-encoding stay untouched', () => {
  const change = settings.ffmpegOverride;
  assert.deepEqual(change({type:'pre-stitcher',args}),args);
  for (const original of [
    ['-i','image.mp4','-an','out.mp4'],
    ['-i','mix.m4a','-c:a','copy','out.mp4'],
    ['-i','voice.aac','-c:a','aac','out.mp4'],
    ['-i','image.mp4','-itsoffset','-0.01','-i','mix.aac','-c:a','copy','out.mp4'],
  ]) assert.deepEqual(change({type:'stitcher',args:original}),original);
});
