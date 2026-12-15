import assert from 'node:assert/strict';
import test from 'node:test';
import { maxWaveformBytes, waveformBytes, waveformPeaks } from '../frontend/lib/admin/audio-waveform';

test('waveform uses real samples from both channels and handles silence and short audio',()=>{
  const left=Float32Array.from([0,0,.25,.25,0,-1,.1,.1]);
  const right=Float32Array.from([0,0,-.25,-.25,0,1,-1,.1]);
  assert.deepEqual(waveformPeaks([left,right],4),[0,50,100,100]);
  assert.deepEqual(waveformPeaks([new Float32Array(2)],4),[0,0,0,0]);
  assert.deepEqual(waveformPeaks([]),[]);
  assert.deepEqual(waveformPeaks([left],Number.POSITIVE_INFINITY),[]);
});

test('size limits apply before decoding even for chunked audio without declared length',async()=>{
  const signal=new AbortController().signal;
  assert.deepEqual(new Uint8Array(await waveformBytes(new Response(Uint8Array.of(0,1,2)),signal)),Uint8Array.of(0,1,2));
  await assert.rejects(waveformBytes(new Response('access denied',{status:403}),signal));
  await assert.rejects(waveformBytes(new Response('',{headers:{'content-length':String(maxWaveformBytes+1)}}),signal));
  let cancelled=false;
  const stream=new ReadableStream({
    pull(controller){controller.enqueue(new Uint8Array(1024*1024));},
    cancel(){cancelled=true;},
  });
  await assert.rejects(waveformBytes(new Response(stream),signal));
  assert.equal(cancelled,true);
  const controller=new AbortController();controller.abort();
  await assert.rejects(waveformBytes(new Response('stale audio'),controller.signal));
});
