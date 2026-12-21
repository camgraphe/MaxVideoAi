import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getRuntimeModelByCanonicalSlug, isRuntimeModelPublicCurrent } from '@/config/model-runtime';
import type { HubPair } from '@/lib/compare-hub/data';
import { versionChoices } from '@/lib/compare-hub/version-choices';

export function VersionChoices({ locale, entries, title }: {
  locale: AppLocale;
  entries: Pick<HubPair, 'slug' | 'label'>[];
  title: string;
}) {
  const pairs = versionChoices.flatMap(choice => {
    const pair = entries.find(entry => entry.slug === choice.slug);
    if (!pair || !pair.slug.split('-vs-').every(slug => isRuntimeModelPublicCurrent(getRuntimeModelByCanonicalSlug(slug)))) return [];
    return [{ ...pair, question: choice[locale] }];
  });
  if (!pairs.length) return null;
  return (
    <nav aria-label={title} className="hub-versions">
      <h3 className="text-xl font-semibold text-text-primary">{title}</h3>
      <div className="mt-4 grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {pairs.map(pair => (
          <Link
            key={pair.slug}
            prefetch={false}
            href={{ pathname: '/ai-video-engines/[slug]', params: { slug: pair.slug } }}
            className="group flex items-center justify-between gap-3 border-t border-hairline py-4"
          >
            <span>
              <span className="block text-xs font-semibold text-text-secondary">{pair.label}</span>
              <span className="mt-1 block text-base font-semibold leading-snug text-text-primary group-hover:text-brand">{pair.question}</span>
            </span>
            <span className="text-brand" aria-hidden>→</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
