'use client';

import { RECAST_FRAMINGS, RECAST_RESOLUTIONS, type RecastFraming, type RecastResolution } from '@/lib/character-studio-recast-format';
import type { StudioCopy } from '../_lib/character-studio-copy';
import { recastMethodCopy } from '../_lib/recast-method-copy';

type RecastOutputFormatProps = {
  copy: StudioCopy;
  outputOpen: boolean;
  matched: boolean;
  resolution: RecastResolution;
  aspectRatio: RecastFraming;
  setResolution: (value: RecastResolution) => void;
  setAspectRatio: (value: RecastFraming) => void;
};

export function RecastOutputFormat({ copy, outputOpen, matched, resolution, aspectRatio, setResolution, setAspectRatio }: RecastOutputFormatProps) {
  const labels = recastMethodCopy(copy.recastLocale);
  return (
    <div id="recast-output-settings" className={`grid-cols-2 gap-2 lg:grid ${outputOpen ? 'grid' : 'hidden'}`}>
      <label className="text-xs">
        {copy.outputResolution}
        <select
          className="block w-full rounded-md border border-border bg-surface p-1"
          value={resolution}
          onChange={(e) => setResolution(e.target.value as RecastResolution)}
        >
          {RECAST_RESOLUTIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {matched ? (
        <div className="text-xs">{copy.outputFraming}<p className="mt-1 font-medium">{labels.sourceFrame}</p></div>
      ) : <label className="text-xs">
        {copy.outputFraming}
        <select
          className="block w-full rounded-md border border-border bg-surface p-1"
          value={aspectRatio}
          onChange={(e) => setAspectRatio(e.target.value as RecastFraming)}
        >
          {RECAST_FRAMINGS.map((r) => (
            <option key={r} value={r}>
              {r === 'auto' ? 'Auto' : r}
            </option>
          ))}
        </select>
      </label>}
    </div>
  );
}
