import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { factsFromProbe, type VideoProbeResult } from '@/lib/generated-video-media-facts';
import { isHappyWanVideoFrameRate } from '@/server/video-generation/happywan-owned-media';

const exec = promisify(execFile);
const happyWanSourceFormats = 'mov,matroska,webm,mpeg,mpegts,avi,ogg,flv,mxf,asf';
type Probe = Omit<VideoProbeResult, 'streams'> & {
  streams?: Array<NonNullable<VideoProbeResult['streams']>[number] & {
    width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string;
  }>;
};

async function probeBytes(bytes: Buffer, entries: string, formats?: string): Promise<Probe> {
  const directory = await mkdtemp(join(tmpdir(), 'external-fal-import-'));
  try {
    const file = join(directory, 'original.media');
    await writeFile(file, bytes, { mode: 0o600 });
    const { stdout } = await exec('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file,pipe',
      ...(formats ? ['-format_whitelist', formats] : []),
      '-show_entries', entries, '-of', 'json', file], { timeout: 30_000, maxBuffer: 1024 * 1024 });
    return JSON.parse(stdout) as Probe;
  } finally { await rm(directory, { recursive: true, force: true }); }
}

function frameRate(value?: string) {
  const [numerator, denominator = '1'] = (value ?? '').split('/');
  const result = Number(numerator) / Number(denominator);
  return Number.isFinite(result) && result > 0 ? result : null;
}

/** Operator CLI probe, using installed ffprobe. Local bytes only; never follow network inputs. */
export async function probeExternalImportVideo(bytes: Buffer, original: { url: string; sha256: string; sizeBytes: number },
  happyWan?: 'source' | 'output') {
  const probe = await probeBytes(bytes, 'stream=codec_type,duration,width,height,avg_frame_rate,r_frame_rate:stream_disposition=attached_pic:format=duration',
    happyWan === 'source' ? happyWanSourceFormats : happyWan === 'output' ? 'mov' : undefined);
  const stream = probe.streams?.find(item => item.codec_type === 'video' && item.disposition?.attached_pic !== 1);
  const mediaFacts = factsFromProbe(probe, original);
  if (!mediaFacts || !stream?.width || !Number.isSafeInteger(stream.width) || stream.width <= 0
    || !stream.height || !Number.isSafeInteger(stream.height) || stream.height <= 0) throw new Error('IMPORT_VIDEO_PROBE_REQUIRED');
  const facts = { width: stream.width, height: stream.height,
    hasAudio: probe.streams?.some(item => item.codec_type === 'audio') ?? false, mediaFacts };
  if (happyWan !== 'source') return facts;
  const fps = frameRate(stream.avg_frame_rate) ?? frameRate(stream.r_frame_rate);
  if (!isHappyWanVideoFrameRate(fps)) throw new Error('IMPORT_HAPPYWAN_SOURCE_VIDEO_FPS');
  return { ...facts, fps };
}

/** Match the native HappyWan input policy. The duration belongs to the audio stream when available. */
export async function probeExternalImportHappyWanAudio(bytes: Buffer): Promise<number> {
  const probe = await probeBytes(bytes, 'stream=codec_type,duration:format=duration', 'wav,mp3');
  const audio = probe.streams?.find(stream => stream.codec_type === 'audio');
  if (!audio) throw new Error('IMPORT_HAPPYWAN_AUDIO_PROBE_REQUIRED');
  const streamDuration = Number(audio.duration);
  return streamDuration > 0 && Number.isFinite(streamDuration) ? streamDuration : Number(probe.format?.duration);
}
