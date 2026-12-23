'use client';

import { Upload } from 'lucide-react';
import type { StudioCopy } from '../_lib/character-studio-copy';
import { CharacterStudioRecastPassage } from './CharacterStudioRecastPassage.client';
import type { RecastTrackControl } from './useRecastTrack';
import { RECAST_METHODS, type RecastMethod as Method } from '@/lib/character-studio-recast-format';
import { recastMethodCopy } from '../_lib/recast-method-copy';

export function RecastMethod({ locale, method, onChange }: { locale: string; method: Method; onChange: (value: Method) => void }) {
  const text = recastMethodCopy(locale);
  return (
    <div role="group" aria-label={text.method} data-recast-method>
      <h3 className="mb-1.5 text-xs font-medium">{text.method}</h3>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
        {RECAST_METHODS.map((value) => (
          <button type="button" key={value} aria-pressed={method === value} onClick={() => onChange(value)}
            className={`min-h-9 rounded-md px-2 text-xs font-medium transition ${method === value ? 'bg-text-primary text-bg shadow-sm' : 'text-text-secondary hover:bg-surface'}`}>
            {text[value]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-4 text-text-secondary">{method === 'match' ? text.matchHint : text.directHint}</p>
    </div>
  );
}

export function RecastVideoInput({ copy, control, method, explicit, onSelect, onChange }: {
  copy: StudioCopy; control: RecastTrackControl; method: Method; explicit: boolean;
  onSelect: () => void; onChange: (value: Method) => void;
}) {
  const labels = recastMethodCopy(copy.recastLocale);
  return <>
    <section>
      <h3 className="mb-2 text-xs font-medium text-text-secondary">
        01 · {copy.sourceVideo}{method === 'direct' || !explicit ? ` · ${copy.optional}` : null}
      </h3>
      {control.track ? (
        <CharacterStudioRecastPassage kind="video" control={control} copy={copy} label={copy.sourceVideo} />
      ) : (
        <button
          type="button"
          onClick={onSelect} data-recast-import-video
          aria-label={copy.addVideo}
          className="flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-bg px-3 py-2 text-sm hover:border-brand"
        >
          <span className="flex items-center gap-2 font-semibold"><Upload size={17} />{copy.addVideo}</span>
          <span className="text-xs leading-4 text-text-secondary" data-recast-import-method>
            {explicit ? `MP4, MOV · 100 ${copy.recastLocale === 'fr' ? 'Mo' : 'MB'}` : method === 'match' ? labels.matchHint : labels.directHint}
          </span>
        </button>
      )}
    </section>
    {(control.track || explicit) && <RecastMethod locale={copy.recastLocale} method={method} onChange={onChange} />}
  </>;
}
