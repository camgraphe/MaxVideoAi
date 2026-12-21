import { EngineIcon } from '@/components/ui/EngineIcon';
import { ArrowUpRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import type { ComparePageCopy } from '../_lib/compare-page-copy';
import type { RelatedComparisonLink } from '../_lib/compare-page-related-links';

type CompareRelatedSectionProps = {
  compareCopy: ComparePageCopy;
  locale: AppLocale;
  relatedLinks: RelatedComparisonLink[];
};

export function CompareRelatedSection({ compareCopy, locale, relatedLinks }: CompareRelatedSectionProps) {
  const mcpLink = getMcpInternalLink(locale, 'comparison');
  if (!relatedLinks.length && !mcpLink) return null;

  return (
    <section className="compare-related">
      {relatedLinks.length ? <>
      <h2 className="compare-chapter">
        {compareCopy.related?.title ?? 'Related comparisons'}
      </h2>
      <p className="compare-summary">
        {compareCopy.related?.subtitle ?? 'Explore a few more popular side-by-side matchups.'}
      </p>
      </> : null}
      {relatedLinks.length ? <div className="compare-matchups">
        {relatedLinks.map((item) => (
          <Link
            key={item.href.params.slug}
            href={item.href}
            prefetch={false}
          >
            <div className="compare-matchup-marks" aria-hidden>
              <EngineIcon engine={item.models[0]} size={36} framed={false} />
              <span>VS</span>
              <EngineIcon engine={item.models[1]} size={36} framed={false} />
            </div>
            <span>{item.label}</span>
            <ArrowUpRight size={18} aria-hidden />
          </Link>
        ))}
      </div> : null}
      {mcpLink ? (
        <Link href={mcpLink.href} className="inline-flex min-h-10 items-center border-b border-hairline text-sm font-semibold text-text-primary hover:border-text-primary">
          {mcpLink.label} <span aria-hidden="true" className="ml-1">→</span>
        </Link>
      ) : null}
    </section>
  );
}
