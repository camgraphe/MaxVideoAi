import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { decodeLastVideoFrame } from '../frontend/server/exact-video-last-frame';

const ffmpeg: string = createRequire(path.resolve('frontend/package.json'))('@ffmpeg-installer/ffmpeg').path;
for (const audioSeconds of [0.8, 3]) {
  test('extracts the last displayed frame of an eight-frame MP4 with ' + audioSeconds + 's of audio', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'mv-frame-test-'));
    try {
      const file = path.join(dir, 'clip.mp4'), exact = path.join(dir, 'exact.jpg');
      execFileSync(ffmpeg, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=128x80:r=10:d=0.8',
        '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', String(audioSeconds), '-c:v', 'libx264', '-c:a', 'aac', file]);
      execFileSync(ffmpeg, ['-loglevel', 'error', '-i', file, '-map', '0:v:0', '-vf', 'select=eq(n\\,7)',
        '-an', '-vsync', '0', '-threads', '1', '-frames:v', '1', '-q:v', '2', exact]);
      const frame = await decodeLastVideoFrame(await readFile(file), new AbortController().signal);
      assert.deepEqual(frame, await readFile(exact));
    } finally { await rm(dir, {recursive: true, force: true}); }
  });
}
