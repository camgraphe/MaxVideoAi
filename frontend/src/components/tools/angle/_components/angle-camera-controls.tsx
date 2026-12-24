'use client';

import { CINEMA_SAFE_TILT_LIMIT, CINEMA_SAFE_ZOOM_MAX } from '@/lib/tools-angle';
import type { AngleToolNumericParams } from '@/types/tools-angle';
import type { AngleCopy } from '../_lib/angle-workspace-copy';
import { sanitizeParams } from '../_lib/angle-workspace-helpers';

interface AngleCameraControlsProps {
  copy: AngleCopy;
  onParamsChange: (next: AngleToolNumericParams) => void;
  params: AngleToolNumericParams;
  safeMode: boolean;
  multiple: boolean;
}

export function AngleCameraControls({ copy, onParamsChange, params, safeMode, multiple }: AngleCameraControlsProps) {
  const maxTilt = safeMode ? CINEMA_SAFE_TILT_LIMIT : 30;
  const maxZoom = safeMode ? CINEMA_SAFE_ZOOM_MAX : 10;
  const settings = [
    { field: 'rotation', name: copy.rotationShort, min: 0, max: 359, step: 1 },
    { field: 'tilt', name: copy.tiltShort, min: -maxTilt, max: maxTilt, step: 1 },
    { field: 'zoom', name: copy.zoomShort, min: 0, max: maxZoom, step: 0.1 },
  ] as const;
  return (
    <fieldset className="min-w-0 border-t border-border pt-4">
      <legend className="sr-only">{copy.cameraControls}</legend>
      <p className="mb-2 text-base font-semibold tracking-tight text-text-primary">{copy.cameraControls}</p>
      {settings.map(({ field, name, min, max, step }) => {
        const value = Math.max(min, Math.min(max, params[field]));
        return (
          <label className="flex h-11 items-center gap-3 text-sm" key={field}>
            <span className="w-20 shrink-0">{name}</span>
            <input disabled={multiple && field === 'tilt'} type="range" min={min} max={max} step={step} value={value}
              aria-label={name}
              onChange={event => onParamsChange(sanitizeParams({ ...params, [field]: Number(event.target.value) }))}
              className="h-6 min-w-0 flex-1 cursor-pointer accent-brand" />
            <span className="min-w-14 rounded-md border border-border bg-bg px-1.5 py-1 text-center text-sm tabular-nums">
              {field === 'zoom' ? value.toFixed(1) : Math.round(value) + '°'}
            </span>
          </label>
        );
      })}
      {multiple && <p className="text-xs text-text-secondary">{copy.multiTilt}</p>}
    </fieldset>
  );
}
