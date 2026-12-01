import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { ensureExecutableFfmpegPath } from './ffmpeg-runtime';
import { getStorageObjectBuffer } from './storage';

const run = promisify(execFile);

// The source is always an ownership-checked storage key. No URL is passed to the decoder.
export async function decodeLastVideoFrame(bytes: Buffer, signal: AbortSignal): Promise<Buffer> {
  const directory = await mkdtemp(path.join(tmpdir(), 'mv-final-frame-'));
  const input = path.join(directory, 'original.mp4');
  const output = path.join(directory, 'last.jpg');
  try {
    await writeFile(input, bytes, {signal});
    const binary = await ensureExecutableFfmpegPath(ffmpeg.path);
    // When audio outlasts video the final second can contain no video packets.
    for (const seek of [['-sseof', '-1'], []]) {
      await run(binary, [
        '-nostdin', '-loglevel', 'error', '-y', '-protocol_whitelist', 'file,pipe',
        '-f', 'mov', '-threads', '1', ...seek, '-i', input, '-map', '0:v:0',
        '-an', '-vsync', '0', '-threads', '1', '-q:v', '2', '-update', '1', output,
      ], {signal, timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024});
      const frame = await readFile(output).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (frame?.length) return frame;
    }
    throw new Error('No decodable video frame');
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
}

export async function readOwnedLastFrameBytes(key: string, requestSignal: AbortSignal) {
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(30_000)]);
  const source = await getStorageObjectBuffer(key, {signal, maxBytes: 120 * 1024 * 1024});
  return decodeLastVideoFrame(source, signal);
}
