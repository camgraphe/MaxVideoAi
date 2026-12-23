import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getRuntimeModelByCanonicalSlug, isRuntimeModelPublicCurrent } from '@/config/model-runtime';
import type { HubPair } from '@/lib/compare-hub/data';
import { versionChoices } from '@/lib/compare-hub/version-choices';
import { HubRail, type RailLabels } from './HubRail.client';

// Full-size stills for pairings where the picker uses a compact thumbnail.
const featureStills: Record<string, string> = {
  'kling-v4': '/hero/showcase-kling-v4-meter-running-18s.webp',
  'minimax-h3-max': '/hero/showcase-minimax-h3-max-8s.webp',
};

export function VersionChoices({ locale, entries, title, covers, controls }: {
  locale: AppLocale;
  entries: Pick<HubPair, 'slug' | 'label'>[];
  title: string;
  covers: Record<string, string | undefined>;
  controls: RailLabels;
}) {
  const pairs = versionChoices.flatMap(choice => {
    const pair = entries.find(entry => entry.slug === choice.slug);
    if (!pair || !pair.slug.split('-vs-').every(slug => isRuntimeModelPublicCurrent(getRuntimeModelByCanonicalSlug(slug)))) return [];
    const [left, right] = pair.slug.split('-vs-');
    return [{ ...pair, question: choice[locale], src: featureStills[right] ?? covers[right] ?? featureStills[left] ?? covers[left] }];
  });
  if (!pairs.length) return null;
  return (
    <section id="compare-versions" aria-label={title} className="hub-versions scroll-mt-24">
      <HubRail title={title} labels={controls}>
        {pairs.map(pair => (
          <Link
            key={pair.slug}
            prefetch={false}
            href={{ pathname: '/ai-video-engines/[slug]', params: { slug: pair.slug } }}
            className="hub-feature"
          >
            {pair.src && (
              <span className="hub-still">
                <Image src={pair.src} alt="" aria-hidden="true" fill sizes="(max-width: 760px) 92vw, (max-width: 999px) 45vw, 420px"
                  quality={52} loading="lazy" fetchPriority="low" />
              </span>
            )}
            <span className="hub-feature-byline">{pair.label}</span>
            <h3>{pair.question}</h3>
            <ArrowUpRight aria-hidden size={19} />
          </Link>
        ))}
      </HubRail>
    </section>
  );
}
