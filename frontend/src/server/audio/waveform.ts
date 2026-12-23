import { execFile } from 'node:child_process';
import { ensureExecutableFfmpegPath } from '@/server/ffmpeg-runtime';

const BINS = 240;
const RATE = 8000;
const SECONDS = 300;

/** Downsampled peaks from both channels. A silent interval stays flat even on a quiet take. */
export function stereoPeaks(pcm: Buffer): number[] | undefined {
  const count = pcm.length / 4;
  if (!Number.isInteger(count) || count < BINS || count > RATE * SECONDS) return;
  const bins: number[] = Array(BINS).fill(0);
  for (let frame = 0; frame < count; frame++) {
    const bin = Math.floor(frame * BINS / count);
    bins[bin] = Math.max(bins[bin], Math.abs(pcm.readInt16LE(frame * 4)), Math.abs(pcm.readInt16LE(frame * 4 + 2)));
  }
  const ceiling = Math.max(1, ...bins);
  return bins.map(peak => Math.round(100 * Math.sqrt(peak / ceiling)));
}

/** A visual aid only. No network, no second read from storage and no effect on persistence or billing. */
export async function audioWaveform(bytes: Buffer, binary: string | null, seconds?: number | null): Promise<number[] | undefined> {
  if (!binary || !bytes.length || bytes.length > 24 * 1024 * 1024 || (seconds && seconds > SECONDS)) return;
  try {
    const command = await ensureExecutableFfmpegPath(binary);
    return await new Promise(resolve => {
      const proc = execFile(command, [
        '-v', 'error', '-nostdin', '-protocol_whitelist', 'pipe', '-threads', '1', '-i', 'pipe:0',
        '-map', '0:a:0', '-vn', '-t', String(SECONDS + 1), '-ac', '2', '-ar', String(RATE), '-f', 's16le', 'pipe:1',
      ], { encoding: 'buffer', timeout: 3500, killSignal: 'SIGKILL', maxBuffer: RATE * 4 * (SECONDS + 2) },
      (error, pcm) => resolve(error ? undefined : stereoPeaks(pcm)));
      proc.stdin?.on('error', () => resolve(undefined));
      proc.stdin?.end(bytes);
    });
  } catch { return undefined; }
}
