import { publicExampleGenerationMode } from '@/lib/example-recreation';

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Undefined preserves the workspace path. Null drops a malformed alternate record.
 * The display projection carries no reference URLs, ownership bindings or execution metadata. */
export function recordedVideoSettings(raw: unknown, engineId: unknown, prompt: unknown) {
  if (!isRecord(raw) || 'inputMode' in raw || 'core' in raw || 'refs' in raw) return undefined;
  if (raw.source === 'p0-launch-production-import') {
    if (raw.surface !== 'video' || raw.modelId !== engineId || typeof engineId !== 'string' ||
      typeof raw.launchAssetId !== 'string' || !raw.launchAssetId || !Array.isArray(raw.sourceAssetIds) ||
      !raw.sourceAssetIds.every(id => typeof id === 'string' && id.length > 0)) return null;
    if (raw.mode === 'i2v' && raw.sourceKind === 'image' && raw.sourceAssetIds.length > 0)
      return { surface: 'video', engineId, inputMode: 'i2v' as const };
    if (raw.mode === 't2v' && !raw.sourceAssetIds.length)
      return { surface: 'video', engineId, inputMode: 't2v' as const };
    return null;
  }
  if (!('references' in raw) && !('settings' in raw && 'mode' in raw)) return undefined;
  const inputMode = publicExampleGenerationMode(raw.mode);
  const settings = raw.settings;
  if (raw.schemaVersion !== 1 || raw.surface !== 'video' || raw.engineId !== engineId ||
    typeof engineId !== 'string' || typeof prompt !== 'string' || raw.prompt !== prompt ||
    !inputMode || inputMode === 't2i' || inputMode === 'i2i' || !isRecord(settings) ||
    !Array.isArray(raw.references) || raw.outputCount !== 1) return null;
  const { durationSec, resolution, aspectRatio, fps, audio } = settings;
  const core: Fields = {};
  if (positive(durationSec)) core.durationSec = durationSec;
  if (typeof resolution === 'string' && /^(?:\d{3,4}p|[1248]k)$/i.test(resolution)) core.resolution = resolution;
  if (typeof aspectRatio === 'string' && /^(?:\d{1,3}:\d{1,3}|auto)$/.test(aspectRatio)) core.aspectRatio = aspectRatio;
  if (positive(fps)) core.fps = fps;
  if (typeof audio === 'boolean') core.audio = audio;
  return { schemaVersion: 1, surface: 'video', engineId, inputMode, prompt, core };
}
