import Image from 'next/image';
import { EngineIcon } from '@/components/ui/EngineIcon';
import type { HubPair } from '@/lib/compare-hub/data';

export function ComparisonPreview({ pair, covers, compact }: { pair: HubPair; compact?: boolean; covers: Record<string, string | undefined> }) {
  return (
    <span className="hub-preview" aria-hidden="true">
      {[pair.leftSlug, pair.rightSlug].map((slug, index) => {
        const src = covers[slug];
        return (
          <span key={slug}>
            {src ? <Image alt="" aria-hidden="true" src={src} fill sizes={compact ? '76px' : '(max-width: 639px) 46vw, (max-width: 1023px) 24vw, 224px'}
                quality={52} loading="lazy" fetchPriority="low" />
              : <EngineIcon engine={{ id: slug, label: index ? pair.rightName : pair.leftName }} size={42} />}
          </span>
        );
      })}
      <b>VS</b>
    </span>
  );
}
