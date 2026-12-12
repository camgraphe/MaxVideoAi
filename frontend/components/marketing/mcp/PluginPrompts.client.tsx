'use client';

import Image from 'next/image';
import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

type Props = { ideas: string[]; mark: string; copy: string; copied: string; manual: string };

export function PluginPrompts({ mark, ideas, copy, copied, manual }: Props) {
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (active < 0) return;
    const timeout = setTimeout(() => setActive(-1), 2200);
    return () => clearTimeout(timeout);
  }, [active]);
  return (
    <div className="mv-gpt-listing-prompts">
      {ideas.map((idea, index) => (
        <button key={idea} type="button" aria-label={copy + ' · ' + idea} title={copy}
          onClick={async event => {
            const button = event.currentTarget;
            try {
              await navigator.clipboard.writeText('@MaxVideoAI ' + idea);
              setActive(index);
            } catch {
              const prompt = button.querySelector('.mv-gpt-listing-text');
              const selection = window.getSelection();
              if (prompt && selection) selection.selectAllChildren(prompt);
              setActive(-2);
            }
          }}>
          <Image loading="lazy" src={mark} width={17} height={17} alt="" aria-hidden="true" />
          <span className="mv-gpt-listing-mention" aria-hidden="true">MaxVideoAI</span>
          <span className="mv-gpt-listing-text">{idea}</span>
          <span className="mv-gpt-listing-copy" aria-hidden="true">
            {active === index ? <Check size={16}/> : <Copy size={15}/>}
          </span>
        </button>
      ))}
      <span role="status" className={active === -2 ? 'mv-gpt-listing-manual' : 'sr-only'}>
        {active === -2 ? manual : active >= 0 ? copied : ''}
      </span>
    </div>
  );
}
