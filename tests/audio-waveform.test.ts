import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { audioWaveform, stereoPeaks } from '../frontend/src/server/audio/waveform';
import { ensureExecutableFfmpegPath } from '../frontend/server/ffmpeg-runtime';
import { audioTestSignal } from './helpers/audio-test-signal';

test('waveform draws silence faithfully and measures both independent channels', () => {
  const pcm = Buffer.alloc(4 * 240);
  assert.deepEqual(stereoPeaks(pcm), Array(240).fill(0));
  pcm.writeInt16LE(-32768, 0);
  pcm.writeInt16LE(8192, pcm.length - 2);
  assert.deepEqual(stereoPeaks(pcm), [100, ...Array(238).fill(0), 50]);
  assert.equal(stereoPeaks(pcm.subarray(1)), undefined);
  assert.equal(stereoPeaks(pcm.subarray(4)), undefined);
  assert.equal(stereoPeaks(Buffer.alloc(8000 * 4 * 300 + 4)), undefined);
});

test('measurement is optional and bounded, even with missing binaries or invalid audio', async () => {
  const wave = audioTestSignal();
  const ffmpeg = createRequire(join(process.cwd(),'frontend/package.json'))('@ffmpeg-installer/ffmpeg').path;
  assert.equal(await audioWaveform(wave, null), undefined);
  assert.equal(await audioWaveform(wave, '/does-not-exist/ffmpeg'), undefined);
  assert.equal(await audioWaveform(Buffer.alloc(0), ffmpeg), undefined);
  assert.equal(await audioWaveform(wave, ffmpeg, 301), undefined);
  assert.equal(await audioWaveform(Buffer.alloc(24 * 1024 * 1024 + 1), ffmpeg), undefined);
  assert.equal(await audioWaveform(Buffer.from('not an audio stream'), ffmpeg), undefined);
});

test('local waveform extraction preserves the original WAV, MP3 and AAC mix and never fabricates silent frames', async () => {
  const ffmpeg = await ensureExecutableFfmpegPath(createRequire(join(process.cwd(),'frontend/package.json'))('@ffmpeg-installer/ffmpeg').path);
  const wav = audioTestSignal();
  const compress = (...args: string[]) => execFileSync(ffmpeg, ['-loglevel','error','-i','pipe:0', ...args,'pipe:1'], {input:wav});
  for (const source of [wav, compress('-f','mp3'), compress('-f','mp4','-c:a','aac','-movflags','frag_keyframe+empty_moov')]) {
    const original = Buffer.from(source);
    const measurements = await audioWaveform(source, ffmpeg, 2);
    assert.deepEqual(source, original);
    assert.equal(measurements?.length, 240);
    assert.ok(measurements!.every(point => Number.isInteger(point) && point >= 0 && point <= 100));
    assert.equal(Math.max(...measurements!.slice(0,32)), 0);
    assert.equal(Math.max(...measurements!.slice(210)), 0);
    assert.ok(Math.max(...measurements!.slice(95,150)) >= 90);
  }
});
