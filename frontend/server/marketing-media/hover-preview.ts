import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { GALLERY_HOVER_PROFILE as profile } from '@/lib/gallery-hover-preview';
import { ensureExecutableFfmpegPath } from '@/server/ffmpeg-runtime';

const exec = promisify(execFile);
const requireForRuntime = createRequire(import.meta.url);
const MAX_SOURCE_BYTES = 80 * 1024 ** 2;
const INPUT_FLAGS = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,matroska,webm'];
export const HOVER_PREVIEW_PREPARATION_MS = 15_000;

type VideoStream = {
  width?: number;
  height?: number;
  sample_aspect_ratio?: string;
  color_transfer?: string;
  avg_frame_rate?: string;
};

/** Prepare at most one bounded display clip from media already downloaded for a public copy. */
export async function encodeGalleryHoverPreview(
  data: Buffer,
  signal: AbortSignal,
  ffmpegPath = process.env.PUBLIC_VIDEO_FFMPEG_PATH || requireForRuntime('@ffmpeg-installer/ffmpeg').path as string,
): Promise<Buffer | null> {
  if (!data.length || data.length > MAX_SOURCE_BYTES || !ffprobe.path || !ffmpegPath) return null;
  const dir = await mkdtemp(join(tmpdir(), 'mv-gallery-hover-'));
  const input = join(dir, 'original');
  const output = join(dir, 'hover.mp4');
  const options = { signal, timeout: HOVER_PREVIEW_PREPARATION_MS, maxBuffer: 128 * 1024 };
  try {
    await writeFile(input, data, { signal });
    const { stdout } = await exec(ffprobe.path, [
      '-v', 'error', ...INPUT_FLAGS, '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,sample_aspect_ratio,color_transfer,avg_frame_rate',
      '-of', 'json', input,
    ], options);
    const { width = 0, height = 0, sample_aspect_ratio: sar, color_transfer: transfer, avg_frame_rate: rate } =
      (JSON.parse(stdout) as { streams?: VideoStream[] }).streams?.[0] ?? {};
    if (Math.min(width, height) < 144 || Math.max(width, height) < 480 || Math.max(width, height) > 4096 ||
        (sar && sar !== '1:1' && sar !== 'N/A') || transfer === 'smpte2084' || transfer === 'arib-std-b67') return null;

    const [frames, seconds] = (rate ?? '').split('/').map(Number);
    const sourceFps = frames / seconds;
    if (!Number.isFinite(sourceFps) || sourceFps < 8 || sourceFps > 120) return null;
    const wideRate = Math.min(profile.maxFps, sourceFps);
    const ffmpeg = await ensureExecutableFfmpegPath(ffmpegPath);
    const passes = [
      { edge: profile.maxEdge, fps: wideRate, rateControl: ['-crf', '30'] },
      { edge: profile.maxEdge, fps: wideRate, rateControl: ['-crf', '34'] },
      { edge: 640, fps: Math.min(20, sourceFps), rateControl: ['-crf', '32'] },
      { edge: 640, fps: Math.min(18, sourceFps), rateControl: ['-b:v', '380k', '-maxrate', '420k', '-bufsize', '150k'] },
    ];
    // Fine-grained or fast-moving shots can trade some resolution/cadence
    // for a usable, five-second clip within the same transfer budget.
    for (const { edge, fps, rateControl } of passes) {
      const scale = `scale=w='min(iw,${edge})':h='min(ih,${edge})':force_original_aspect_ratio=decrease:flags=lanczos`;
      const filter = `${scale},scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,fps=${fps}`;
      await exec(ffmpeg, [
        '-v', 'error', '-nostdin', '-y', ...INPUT_FLAGS, '-threads', '2', '-i', input,
        '-map', '0:v:0', '-map_metadata', '-1', '-map_chapters', '-1', '-an', '-sn', '-dn',
        '-t', String(profile.durationSec), '-vf', filter, '-filter_threads', '1',
        '-c:v', 'libx264', '-preset', 'slow', '-threads', '2', ...rateControl,
        '-g', String(Math.round(fps * 2)), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output,
      ], options);
      const { size } = await stat(output);
      if (size > 0 && size <= profile.maxBytes) return await readFile(output, { signal });
    }
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
