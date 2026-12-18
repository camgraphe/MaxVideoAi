import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { UIIcon } from '@/components/ui/UIIcon';
import type { ModelsCatalogTopPick } from '../_lib/models-catalog-decision-data';

type ModelsCatalogTopPicksPanelProps = {
  title: string;
  viewAllLabel: string;
  items: ModelsCatalogTopPick[];
};

const TOP_PICK_ICON_CLASSES = [
  'bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-100',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-100',
  'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-100',
  'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-100',
] as const;

export function ModelsCatalogTopPicksPanel({ title, viewAllLabel, items }: ModelsCatalogTopPicksPanelProps) {
  return (
    <section className="catalog-top-picks min-w-0 rounded-[8px] border border-hairline bg-surface/94 p-4 shadow-[0_20px_62px_rgba(15,23,42,0.10)] backdrop-blur dark:bg-white/[0.06] sm:p-5">
      <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
      <div className="mt-4 space-y-1.5">
        {items.map((item, index) => (
          <Link
            key={item.id}
            href={item.href}
            prefetch={false}
            className="flex min-h-[62px] items-center gap-2.5 rounded-[8px] border border-hairline bg-bg/80 p-2.5 transition hover:border-text-muted hover:bg-surface-2"
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] dark:ring-1 dark:ring-white/10 ${
                TOP_PICK_ICON_CLASSES[index % TOP_PICK_ICON_CLASSES.length]
              }`}
            >
              <UIIcon icon={item.icon} size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-text-muted">{item.reason}</span>
              <span className="block truncate text-[13px] font-semibold leading-tight text-text-primary">{item.label}</span>
              <span className="mt-1 block text-xs leading-5 text-text-secondary">{item.detail}</span>
              {item.launchReview ? (
                <span title={item.launchReview.disclosure} data-score-review="launch-editorial" className="block text-[10px] font-medium text-text-muted">{item.launchReview.label}</span>
              ) : item.scoreReviewLabel ? <span title={item.scoreReviewDisclosure ?? undefined} data-score-review="editorial-estimated" className="block text-[10px] font-medium text-text-muted">{item.scoreReviewLabel}</span> : null}
            </span>
            {item.launchReview || item.score != null ? (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-hairline bg-surface text-sm font-semibold text-text-primary">
                <span>
                  {item.launchReview?.formattedScore ?? `${item.scoreReviewLabel ? '≈' : ''}${item.score?.toFixed(1)}`}
                  <span className="text-[8px] font-medium text-text-muted">/10</span>
                </span>
              </span>
            ) : <ArrowRight className="h-4 w-4 shrink-0 text-text-muted" aria-hidden />}
          </Link>
        ))}
      </div>
      <a
        href="#recommended"
        className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-text-secondary transition hover:text-text-primary"
      >
        {viewAllLabel}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </a>
    </section>
  );
}
