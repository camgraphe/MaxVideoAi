import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { factsFromProbe, firstVideoStream, readGeneratedVideoFacts, type GeneratedVideoFacts, type VideoProbeResult } from '@/lib/generated-video-media-facts';
import type { VideoDimensions } from './detect-has-audio';

export type GeneratedVideoFactsCallback = (facts: GeneratedVideoFacts, dimensions?: VideoDimensions) => void;

const execute = promisify(execFile);
const MAX_BUFFER_BYTES = 80 * 1024 * 1024;
export const GENERATED_VIDEO_PROBE_TIMEOUT_MS = 12_000;

export async function probeGeneratedVideoFile(filePath: string, format?: 'mp4'): Promise<VideoProbeResult | null> {
  try {
    // Local generated temporary files only. Prevent ffprobe from following network references.
    const privateMp4 = format === 'mp4';
    const streamFields = 'codec_type,duration,width,height' + (privateMp4 ? ',nb_read_packets' : '');
    const { stdout, stderr } = await execute(ffprobe.path, ['-v', 'error', '-protocol_whitelist', 'file,pipe',
      ...(privateMp4 ? ['-format_whitelist', 'mov', '-count_packets'] : []),
      '-show_entries', `stream=${streamFields}:stream_disposition=attached_pic:format=duration`,
      '-of', 'json', filePath], { timeout: GENERATED_VIDEO_PROBE_TIMEOUT_MS, maxBuffer: 1024 * 1024,
        ...(format === 'mp4' ? { killSignal: 'SIGKILL' as const } : {}) });
    // FFprobe may exit successfully and count some packets after reporting a corrupt or truncated input.
    if (privateMp4 && stderr.trim()) return null;
    return JSON.parse(stdout) as VideoProbeResult;
  } catch { return null; }
}
export function publishVideoFacts(probe: VideoProbeResult | null, original: GeneratedVideoFacts['original'],
  callback?: GeneratedVideoFactsCallback): void {
  try {
    if (!probe || !callback) return;
    const facts = factsFromProbe(probe, original);
    if (!facts) return;
    const { width, height } = firstVideoStream(probe) ?? {};
    if (typeof width === 'number' && Number.isSafeInteger(width) && width > 0
      && typeof height === 'number' && Number.isSafeInteger(height) && height > 0) {
      callback(facts, { width, height });
    } else {
      callback(facts);
    }
  } catch { /* Optional measurements cannot invalidate a successful copy. */ }
}
export async function measureGeneratedVideoBuffer(buffer: Buffer, url: string,
  previous?: GeneratedVideoFacts | null, probe = probeGeneratedVideoFile): Promise<GeneratedVideoFacts | null> {
  if (!buffer.length) return null;
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const original = { url, sha256, sizeBytes: buffer.length };
  if (previous && readGeneratedVideoFacts(previous, previous.original.url)
    && previous.original.sha256 === sha256 && previous.original.sizeBytes === buffer.length) {
    return { ...previous, original }; // Verified byte-for-byte copy; avoid probing twice.
  }
  if (buffer.length > MAX_BUFFER_BYTES) return null;
  let directory: string | null = null;
  try {
    directory = await mkdtemp(join(tmpdir(), 'generated-video-facts-'));
    const file = join(directory, 'original.mp4');
    await writeFile(file, buffer);
    const result = await probe(file);
    return result ? factsFromProbe(result, original) : null;
  } catch { return null; }
  finally { if (directory) await rm(directory, { recursive: true, force: true }).catch(() => undefined); }
}
