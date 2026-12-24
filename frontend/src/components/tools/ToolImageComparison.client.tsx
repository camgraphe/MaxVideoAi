'use client';

import { useState, type ReactNode } from 'react';
import { ChevronsLeftRight } from 'lucide-react';

type Props = {
  className: string;
  initial?: number;
  background?: string;
  label: string;
  valueText: string;
  before: ReactNode;
  after?: ReactNode;
  children?: ReactNode;
};

/** One continuous image on the right, a clipped layer on the left and an optional
 * fixed foreground. Keep the two image elements mounted while the handle moves. */
export function ToolImageComparison({ className, initial = 50, background, label, valueText, before, after, children }: Props) {
  const [split, setSplit] = useState(initial);
  return (
    <div className={`tool-image-comparison ${className}`} style={{ background }}
      data-side={split < 40 ? 'after' : split > 60 ? 'before' : 'both'}>
      {after}
      <div className="tool-image-before" aria-hidden="true" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
        {before}
      </div>
      {children}
      <input type="range" min={0} max={100} value={split} onChange={event => setSplit(event.target.valueAsNumber)}
        className="tool-image-range" aria-label={label} aria-valuetext={valueText.replace('{percent}', String(split))} />
      <div className="tool-image-divider" style={{ left: split + '%' }} aria-hidden="true">
        <span style={{ left: `clamp(calc(21px - ${split}cqw), 0px, calc(${100 - split}cqw - 21px))` }}>
          <ChevronsLeftRight size={22} />
        </span>
      </div>
    </div>
  );
}
