// These values are safe to repeat across the MCP boundary. They do not prove
// model compatibility. Keep raw setting strings, prompts and media IDs out.
function known(value: unknown, values: readonly string[]): string | null {
  return typeof value === 'string' && values.includes(value) ? value : null;
}

export function recognizedComparisonSettings(settings: Record<string, unknown>) {
  return {
    durationSec: typeof settings.durationSec === 'number' && Number.isInteger(settings.durationSec)
      && settings.durationSec >= 1 && settings.durationSec <= 86400 ? settings.durationSec : null,
    resolution: known(settings.resolution, ['480p', '540p', '720p', '1080p', '1440p', '2160p', '4k', '4K', 'auto']),
    aspectRatio: known(settings.aspectRatio, ['1:1', '16:9', '9:16', '21:9', '9:21', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4']),
    audio: typeof settings.audio === 'boolean' ? settings.audio : null,
  };
}
