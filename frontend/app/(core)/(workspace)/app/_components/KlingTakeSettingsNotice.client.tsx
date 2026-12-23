'use client';

import { klingTakeCopy } from '../_lib/workspace-kling-v45';

/** Changes the next quoted request only. Finishing an existing take belongs to its result card. */
export function KlingTakeSettingsNotice({ locale, resolution, onChange }: {
  locale: string;
  resolution: string;
  onChange: (resolution: '480p' | '1080p') => void;
}) {
  const copy = klingTakeCopy(locale);
  const draft = resolution === '480p';
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] leading-5 text-text-secondary">
    <p className="min-w-[14rem] flex-1" role="status">{draft ? copy.draft : copy.direct}</p>
    <button type="button" className="py-1 font-medium text-text-primary underline underline-offset-4"
      onClick={() => onChange(draft ? '1080p' : '480p')}>
      {draft ? copy.useDirect : copy.tryDraft}
    </button>
  </div>;
}
