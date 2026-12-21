import { comparisonReferences } from '../_lib/compare-references';
import { CompareReferences } from './CompareReferences';
import { CompareFraming } from './CompareFraming.client';
import WatchLink from 'next/link';
import { comparisonPromptLinks } from '@/lib/examples/prompt-films';
import { ChevronDown, Clock3, Timer, Monitor, AudioLines, Ratio } from 'lucide-react';
import { getCompareEditorialCopy, getCompareDetailActions } from '../_lib/compare-editorial-copy';
import { CompareSpecsTable } from './CompareSpecsTable';
import { compareDurationLabels } from '../_lib/compare-duration-copy';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import type { CompareDetailLabels, ComparePageCopy } from '../_lib/compare-page-copy';
import type { ComparePageOverride } from '../_lib/compare-page-overrides';
import { selectCapabilityScoreboardRows, type CompareSpecRow } from '../_lib/compare-page-spec-rows';
import {
  formatEngineName,
  localizeSpecDetailValue,
  stripAudioReferencesForSilentPair,
} from '../_lib/compare-page-helpers';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';

type CompareSpecsSectionProps = {
  activeLocale: AppLocale;
  sources: Array<{ name: string; urls: string[] }>;
  compareCopy: ComparePageCopy;
  labels: CompareDetailLabels;
  left: EngineCatalogEntry;
  pageOverride?: ComparePageOverride | null;
  pairHasNativeAudio: boolean;
  right: EngineCatalogEntry;
  specRows: CompareSpecRow[];
};

export function CompareCapabilityScoreboard({ activeLocale, compareCopy, labels, left, pageOverride, right, specRows }:
  Pick<CompareSpecsSectionProps, 'activeLocale' | 'compareCopy' | 'labels' | 'left' | 'pageOverride' | 'right' | 'specRows'>) {
  const scoreboard = pageOverride?.capabilityScoreboard;
  if (!scoreboard) return null;

  return (
    <section id="capabilities" className="compare-spec-panel mx-auto max-w-[940px]">
      <details>
        <summary className="compare-disclosure-trigger">
          <h2 className="text-xl font-semibold">{scoreboard.title}</h2>
          <span className="compare-disclosure-arrow"><ChevronDown size={22} aria-hidden="true" /></span>
        </summary>
        <CompareSpecsTable rows={selectCapabilityScoreboardRows(specRows)} locale={activeLocale} labels={labels}
          leftName={formatEngineName(left)} rightName={formatEngineName(right)}
          criterionLabel={compareCopy.keySpecs?.keyLabel ?? 'Key spec'} />
      </details>
      <p className="text-sm text-text-secondary">{scoreboard.scoreNote}</p>
    </section>
  );
}

function formatSourceEntries(values: string[]) {
  const entries = values.map(value => {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        return { value, hostname: url.hostname };
      }
    } catch {
      // Source records may contain a model identity note instead of a URL.
    }
    return { value, hostname: null };
  });
  const totals = new Map<string, number>();
  const positions = new Map<string, number>();
  for (const { hostname } of entries) {
    if (hostname) totals.set(hostname, (totals.get(hostname) ?? 0) + 1);
  }
  return entries.map(({ value, hostname }) => {
    if (!hostname) return { href: null, label: value };
    const position = (positions.get(hostname) ?? 0) + 1;
    positions.set(hostname, position);
    return { href: value, label: (totals.get(hostname) ?? 0) > 1 ? `${hostname} (${position})` : hostname };
  });
}

export function CompareSpecsSection({
  activeLocale, sources,
  compareCopy,
  labels,
  left,
  pageOverride,
  pairHasNativeAudio,
  right,
  specRows,
}: CompareSpecsSectionProps) {
  const primaryLinks = pageOverride?.primaryLinks ?? [];
  const promptLinks = comparisonPromptLinks(left.modelSlug, right.modelSlug, activeLocale)
    .filter(({ href }) => !primaryLinks.some(item => item.href === href));
  const promptHeading = { en: 'Videos with original prompts', fr: 'Vidéos et prompts originaux', es: 'Videos con sus prompts originales' };
  const editorialCopy = getCompareEditorialCopy(activeLocale);
  const actions = getCompareDetailActions(activeLocale);
  const timing = specRows.find(row => row.kind === 'latency');
  const times = timing ? [
    { entry: left, value: timing.left, lines: timing.sublines ?? [timing.subline], side: 'left' },
    { entry: right, value: timing.right, lines: timing.rightSublines ?? [timing.rightSubline], side: 'right' },
  ].filter(item => item.value !== '—') : [];
  const previewRows = [
    { key: 'maxDuration', fallback: 'Max duration', Icon: Timer },
    { key: 'maxResolution', fallback: 'Max resolution', Icon: Monitor },
    pairHasNativeAudio ? { key: 'audioOutput', fallback: 'Audio output', Icon: AudioLines } : { key: 'aspectRatios', fallback: 'Aspect ratios', Icon: Ratio },
  ].flatMap(({ key, fallback, Icon }) => {
    const row = specRows.find(item => item.key === key || item.label === (compareCopy.specLabels?.[key] ?? fallback));
    return row ? [{ row, Icon }] : [];
  });
  return (
    <section id="specs" className="compare-spec-panel">
      <div className="compare-spec-stage">
        <CompareFraming locale={activeLocale} />
        <div>
          <h2 className="compare-chapter">
            {editorialCopy.specs}
          </h2>
          <div className="compare-spec-preview">
            {previewRows.map(({ row, Icon }) => <article key={row.label}>
              <h3><span className="compare-spec-icon"><Icon size={18} aria-hidden="true" /></span>{row.label}</h3>
              <dl>{[{ entry: left, value: row.left, side: 'left' }, { entry: right, value: row.right, side: 'right' }].map(({ entry, value, side }) => <div key={entry.modelSlug} className={`compare-spec-side compare-spec-side--${side}`}>
                <dt>{formatEngineName(entry)}</dt><dd>{localizeSpecDetailValue(value, activeLocale, { pending: labels.pending, supported: labels.supported, notSupported: labels.notSupported })}</dd>
              </div>)}</dl>
            </article>)}
            {timing && times.length > 0 && (
              <article className="compare-delivery-times">
                <h3><span className="compare-spec-icon"><Clock3 size={18} aria-hidden="true" /></span>{timing.label}</h3>
                <dl>
                  {times.map(({ entry, value, lines, side }) => (
                    <div key={entry.modelSlug} className={`compare-spec-side compare-spec-side--${side}`}>
                      <dt>{formatEngineName(entry)}</dt>
                      <dd>{value}{lines.map(line => line && <small key={line}>{line}</small>)}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            )}
          </div>
        </div>
      </div>
      <CompareReferences locale={activeLocale} references={comparisonReferences(activeLocale, left, right, sources)} />
      <details className="compare-spec-details" data-comparison-section="specifications">
        <summary className="compare-disclosure-trigger">
          <span className="compare-disclosure-copy">
            <strong className="compare-when-closed">{actions.allSpecs.replace('{count}', String(specRows.length))}</strong>
            <strong className="compare-when-open">{actions.closeSpecs}</strong>
            <small>{actions.specHint}</small>
          </span>
          <span className="compare-disclosure-arrow"><ChevronDown size={22} aria-hidden="true" /></span>
        </summary>
        <p className="compare-summary">
          {stripAudioReferencesForSilentPair(
            compareCopy.keySpecs?.subtitle ??
              'Compare key AI video model specs side-by-side (pricing, inputs, resolution, duration, aspect ratios, audio, and core controls). This is a high-level snapshot — see the full engine profile for the complete feature set and prompt examples.',
            pairHasNativeAudio
          )}
        </p>

        <CompareSpecsTable rows={specRows} locale={activeLocale} labels={labels} leftName={formatEngineName(left)} rightName={formatEngineName(right)} criterionLabel={compareCopy.keySpecs?.keyLabel ?? 'Key spec'} />
        <p className="px-4 py-3 text-xs leading-5 text-text-muted">{compareDurationLabels(activeLocale).conditions}</p>

        {specRows.some((row) => row.kind === 'latency') ? (
          <p className="mt-3 text-xs leading-5 text-text-muted">
            {compareCopy.keySpecs?.latencyNote ??
              'Observed production times over 30 days; settings and queues vary. P90 means 90% of measured renders finished within this time. These are not controlled speed tests.'}{' '}
            <Link href="/benchmarks" className="font-semibold text-brand underline underline-offset-4">
              {compareCopy.keySpecs?.latencySource ?? 'Measurement method and limitations'}
            </Link>
          </p>
        ) : null}

        {sources.length > 0 && <div className="compare-spec-sources">
          <p>{activeLocale === 'fr' ? 'Documentation des capacités disponibles dans MaxVideoAI.' : activeLocale === 'es' ? 'Documentación de las capacidades disponibles en MaxVideoAI.' : 'Documentation for the capabilities available in MaxVideoAI.'}</p>
          {sources.map(source => <p key={source.name}><strong>{source.name}: </strong>{formatSourceEntries(source.urls).map((entry, index) => <span key={`${index}-${entry.label}`}>
            {index > 0 ? ' · ' : ''}{entry.href ? <a href={entry.href} target="_blank" rel="noopener noreferrer">{entry.label}</a> : <span>{entry.label}</span>}
          </span>)}</p>)}
        </div>}
      </details>

      {primaryLinks.length || promptLinks.length ? (
        <section className="mt-4 rounded-[24px] border border-hairline bg-surface/90 px-4 py-4 shadow-sm sm:px-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-micro text-text-muted">
            {pageOverride?.primaryLinksTitle ?? (promptLinks.length ? promptHeading[activeLocale] : 'Recommended next steps')}
          </h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {promptLinks.map(({ href, label }) => (
              <WatchLink key={href} href={href} prefetch={false} className="font-semibold text-brand hover:text-brandHover"
                data-analytics-event="cta_click" data-analytics-cta-name="view_example_details"
                data-analytics-cta-location="comparison_footer">{label}</WatchLink>
            ))}
            {primaryLinks.map((item) => (
              <Link key={item.label} href={item.href} className="font-semibold text-brand hover:text-brandHover">
                {item.label}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
