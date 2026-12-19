import type { FfmpegOverrideFn } from '@remotion/renderer';

// Remotion 4.0.522 encodes the final mix as stereo AAC-LC (libfdk_aac) in ADTS.
// ADTS loses the negative timestamps for the two priming packets. Recover them
// only at the MP4 mux, never on a source clip, a video frame or a timeline edit.
const SAMPLE_RATE = 48_000;
const PRIMING_SAMPLES = 2 * 1_024;

export function timelineExportAudioSettings(composition: { durationInFrames: number; fps: number }) {
  const end = (composition.durationInFrames / composition.fps).toFixed(9);
  const ffmpegOverride: FfmpegOverrideFn = ({type, args}) => {
    if (type !== 'stitcher' || args.includes('-itsoffset')) return args;
    const i = args.findIndex((value, index) =>
      value === '-i' && args[index + 1]?.endsWith('.aac') &&
      args[index + 2] === '-c:a' && args[index + 3] === 'copy'
    );
    if (i < 0) return args;

    // Limit only the audio input. A short audio track must never cut the picture.
    // The final AAC packet can straddle the last frame. Keep its samples and
    // declare just its playable duration using the packet time base (TB).
    return [
      ...args.slice(0, i),
      '-itsoffset', (-PRIMING_SAMPLES / SAMPLE_RATE).toFixed(9), '-t', end,
      ...args.slice(i, i + 4),
      '-bsf:a', `setts=duration='min(DURATION,max(1,round(${end}/TB)-PTS))'`,
      ...args.slice(i + 4),
    ];
  };
  return { audioCodec: 'aac', sampleRate: SAMPLE_RATE, ffmpegOverride } as const;
}
