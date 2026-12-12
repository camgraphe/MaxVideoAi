'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import type { toolProof } from './tool-proof';

export function ToolProof({ proof }: { proof: ReturnType<typeof toolProof> }) {
  const [selected, setSelected] = useState(0);
  const pair = proof.pairs[selected];
  if (!pair) return null;

  return (
    <figure className="tools-proof">
      <div className="tools-proof-picker" role="group" aria-label={proof.label}>
        {proof.pairs.map(({ id, title }, index) => (
          <button type="button" key={id} onClick={() => setSelected(index)} aria-pressed={selected === index}>
            {title}
          </button>
        ))}
      </div>
      <div className="tools-proof-frames" key={pair.id}>
        {(['before', 'after'] as const).map((side) => {
          const priority = selected === 0 && side === 'after';
          return (
            <div key={side}>
              <Image
                src={pair[side]}
                alt={side === 'before' ? pair.altBefore : pair.altAfter}
                fill
                sizes="(max-width: 700px) 46vw, (min-width: 1348px) 350px, 26vw"
                priority={priority}
                loading={priority ? undefined : 'eager'}
              />
              <span>{proof[side]}</span>
            </div>
          );
        })}
      </div>
      <figcaption aria-live="polite">
        <a
          href={pair.href}
          data-analytics-event="tool_cta_click"
          data-analytics-tool-name={pair.id}
          data-analytics-tool-surface="public"
          data-analytics-cta-location="tools_hub_result"
        >
          {pair.action}
          <ArrowUpRight size={17} aria-hidden />
        </a>
      </figcaption>
    </figure>
  );
}
