'use client';

import { ArrowRight, Images, Scale } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import type {
  ModelGalleryCard,
  ModelsGalleryCardActionsCopy,
  ModelsGalleryCopy,
} from './models-gallery/models-gallery-types';
import {
  formatTemplate,
  getCapabilityIcon,
  normalizeCtaLabel,
} from './models-gallery-utils';

export function ModelCard({
  card,
  ctaLabel,
  cardActions,
  compareMode,
  compareLabel,
  compareTooltip,
  compareAria,
  strengthsLabel,
  statsLabels,
  capabilityTooltips,
  audioAvailableLabel,
  compareEnabled,
  selected,
  onToggle,
  onActivateCompare,
}: {
  card: ModelGalleryCard;
  ctaLabel: string;
  cardActions: ModelsGalleryCardActionsCopy;
  compareMode: boolean;
  compareLabel: string;
  compareTooltip: string;
  compareAria: string;
  strengthsLabel: string;
  statsLabels: Required<NonNullable<ModelsGalleryCopy['stats']>>;
  capabilityTooltips: Record<string, string>;
  audioAvailableLabel: string;
  compareEnabled: boolean;
  selected: boolean;
  onToggle: () => void;
  onActivateCompare: () => void;
}) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const reviewCopy = getBenchmarkScoreReviewCopy(locale);
  const launchReview = card.launchReview;
  const scoreEstimated = !launchReview && card.scoreReview?.status === 'editorial-estimated';
  type RouterPushInput = Parameters<typeof router.push>[0];
  const accent = card.backgroundColor ?? '#6366f1';
  const normalizedCtaLabel = normalizeCtaLabel(ctaLabel);
  const ctaText = normalizedCtaLabel.replace(/\s*→\s*$/, '');
  const viewSpecsText = cardActions.viewSpecs || ctaText;
  const viewSpecsAria = formatTemplate(cardActions.viewSpecsAria, { engine: card.label });
  const compareActionAria = formatTemplate(cardActions.compareAria, { engine: card.label });
  const examplesAria = formatTemplate(cardActions.examplesAria, { engine: card.label });
  const canCompareCard = compareEnabled && !card.compareDisabled;
  const showCompareAction = canCompareCard && Boolean(card.compareHref);
  const showCompareModeAction = canCompareCard && !card.compareHref;
  const score = launchReview?.score ?? card.overallScore;
  const scoreValue = launchReview?.formattedScore ?? (typeof score === 'number' ? score.toFixed(1) : null);
  const scoreSweep = `${Math.max(0, Math.min(360, (score ?? 0) * 36))}deg`;
  const providerBadgeBg = `color-mix(in srgb, ${accent} 2%, white 98%)`;
  const providerBadgeBorder = `color-mix(in srgb, ${accent} 10%, #dbe4ee 90%)`;
  const providerBadgeText = `color-mix(in srgb, ${accent} 16%, #111827 84%)`;
  const providerBadgeBgDark = `color-mix(in srgb, ${accent} 10%, #0f172a 90%)`;
  const providerBadgeBorderDark = `color-mix(in srgb, ${accent} 18%, #334155 82%)`;
  const providerBadgeTextDark = `color-mix(in srgb, ${accent} 20%, #f8fafc 80%)`;
  const cardSurface = `linear-gradient(180deg, color-mix(in srgb, ${accent} 1%, #ffffff 99%) 0%, color-mix(in srgb, ${accent} 2%, #fbfdff 98%) 100%)`;
  const cardSurfaceDark = `linear-gradient(180deg, color-mix(in srgb, ${accent} 5%, var(--surface) 95%) 0%, var(--surface-3) 100%)`;
  const specPanelBg = `linear-gradient(180deg, color-mix(in srgb, ${accent} 1%, #ffffff 99%) 0%, color-mix(in srgb, ${accent} 2%, #f8fafc 98%) 100%)`;
  const specPanelBgDark = 'linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.025) 100%)';
  const specPanelBorder = `color-mix(in srgb, ${accent} 9%, #dbe4ee 91%)`;
  const specPanelBorderDark = `color-mix(in srgb, ${accent} 15%, #334155 85%)`;
  const specDivider = `color-mix(in srgb, ${accent} 8%, #d7dee8 92%)`;
  const specDividerDark = `color-mix(in srgb, ${accent} 16%, #334155 84%)`;
  const chipBg = `color-mix(in srgb, ${accent} 3%, white 97%)`;
  const chipBorder = `color-mix(in srgb, ${accent} 24%, #d8dfeb 76%)`;
  const chipText = `color-mix(in srgb, ${accent} 36%, #1f2937 64%)`;
  const chipBgDark = `color-mix(in srgb, ${accent} 8%, #0f172a 92%)`;
  const chipBorderDark = `color-mix(in srgb, ${accent} 15%, #334155 85%)`;
  const chipTextDark = `color-mix(in srgb, ${accent} 18%, #f8fafc 82%)`;
  const scoreRingBackground = scoreValue
    ? `conic-gradient(from 220deg, color-mix(in srgb, ${accent} 70%, white 30%) 0deg ${scoreSweep}, rgba(148,163,184,0.1) ${scoreSweep} 360deg)`
    : `linear-gradient(135deg, color-mix(in srgb, ${accent} 72%, white 28%), color-mix(in srgb, ${accent} 42%, white 58%))`;
  const scoreGlow = `0 0 0 8px color-mix(in srgb, ${accent} 10%, transparent), 0 18px 48px color-mix(in srgb, ${accent} 36%, transparent), 0 8px 18px rgba(15,23,42,0.06)`;
  const scoreHalo = `color-mix(in srgb, ${accent} 42%, transparent)`;
  const priceNoteBg = `color-mix(in srgb, ${accent} 8%, #f8fafc 92%)`;
  const priceNoteBorder = `color-mix(in srgb, ${accent} 14%, #d2dbe7 86%)`;
  const priceNoteBgDark = `color-mix(in srgb, ${accent} 8%, #111827 92%)`;
  const priceNoteBorderDark = `color-mix(in srgb, ${accent} 16%, #334155 84%)`;
  const compareLabelExceptions = new Set(['kling-2-5-turbo']);
  const hideCompare = card.label.length > 14 && !compareLabelExceptions.has(card.id);
  const secondarySpecValueClass =
    'mt-1 min-h-[1.65rem] tabular-nums font-semibold leading-tight tracking-normal text-text-primary dark:text-white';
  const priceValueClass =
    (card.stats?.priceFrom?.length ?? 0) > 7
      ? 'text-[11px] sm:text-[15px]'
      : (card.stats?.priceFrom?.length ?? 0) > 6
        ? 'text-[12px] sm:text-[16px]'
        : 'text-[12px] sm:text-[19px]';
  const maxResolutionValueClass =
    (card.stats?.maxResolution?.length ?? 0) >= 9
      ? 'text-[10px] sm:text-[12px]'
      : (card.stats?.maxResolution?.length ?? 0) > 7
        ? 'text-[11px] sm:text-[14px]'
        : 'text-[12px] sm:text-[18px]';
  const capabilityItems = [...(card.capabilities ?? [])];
  if (card.filterMeta?.lipSync && !capabilityItems.includes('Lip sync')) {
    capabilityItems.push('Lip sync');
  }
  if (card.audioAvailable && !capabilityItems.includes('Audio')) {
    capabilityItems.push('Audio');
  }
  const visibleCapabilities = capabilityItems.slice(0, 6);
  const handleCompareToggle = (event: React.MouseEvent | React.ChangeEvent) => {
    event.stopPropagation();
    if (!canCompareCard) return;
    if (!compareMode) {
      onActivateCompare();
    }
    onToggle();
  };
  const handleClick = () => {
    if (compareMode) {
      onToggle();
      return;
    }
    router.push(card.href as RouterPushInput);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (compareMode) {
        onToggle();
        return;
      }
      router.push(card.href as RouterPushInput);
    }
  };
  return (
    <article
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`group relative isolate flex min-h-[20rem] cursor-pointer flex-col overflow-hidden rounded-[8px] border border-hairline bg-surface bg-[image:var(--card-surface)] p-2.5 text-text-primary shadow-[0_18px_44px_rgba(15,23,42,0.055),0_4px_12px_rgba(15,23,42,0.025)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[color:var(--card-border-hover)] hover:shadow-[0_24px_52px_rgba(15,23,42,0.085),0_8px_20px_rgba(15,23,42,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--card-focus-ring)] dark:border-white/10 dark:bg-[image:var(--card-surface-dark)] dark:text-white dark:hover:border-[color:var(--card-border-hover-dark)] dark:focus-visible:ring-[color:var(--card-focus-ring-dark)] sm:min-h-[24.5rem] sm:p-6 ${
        selected ? 'ring-2 ring-emerald-500/35 border-emerald-400/60' : ''
      }`}
      style={
        {
          '--card-surface': cardSurface,
          '--card-border-hover': providerBadgeBorder,
          '--card-focus-ring': providerBadgeBorder,
          '--card-surface-dark': cardSurfaceDark,
          '--card-border-hover-dark': providerBadgeBorderDark,
          '--card-focus-ring-dark': providerBadgeBorderDark,
          '--spec-panel-bg': specPanelBg,
          '--spec-panel-bg-dark': specPanelBgDark,
          '--spec-panel-border': specPanelBorder,
          '--spec-panel-border-dark': specPanelBorderDark,
          '--spec-divider': specDivider,
          '--spec-divider-dark': specDividerDark,
          '--provider-badge-bg': providerBadgeBg,
          '--provider-badge-bg-dark': providerBadgeBgDark,
          '--provider-badge-border': providerBadgeBorder,
          '--provider-badge-border-dark': providerBadgeBorderDark,
          '--provider-badge-text': providerBadgeText,
          '--provider-badge-text-dark': providerBadgeTextDark,
          '--chip-bg': chipBg,
          '--chip-bg-dark': chipBgDark,
          '--chip-border': chipBorder,
          '--chip-border-dark': chipBorderDark,
          '--chip-text': chipText,
          '--chip-text-dark': chipTextDark,
          '--price-note-bg': priceNoteBg,
          '--price-note-bg-dark': priceNoteBgDark,
          '--price-note-border': priceNoteBorder,
          '--price-note-border-dark': priceNoteBorderDark,
        } as React.CSSProperties
      }
      aria-label={`${normalizedCtaLabel} ${card.label}`}
    >
      <span className="pointer-events-none absolute inset-px rounded-[7px] border border-white/75 opacity-80 dark:border-white/[0.04]" aria-hidden />
      <div className="relative z-10 flex h-full flex-col">
        {scoreValue ? (
          <div className="absolute right-0 top-0">
            <div
              className="relative isolate grid h-[46px] w-[46px] place-items-center rounded-full p-[2px] sm:h-[74px] sm:w-[74px]"
              style={{ background: scoreRingBackground, boxShadow: scoreGlow }}
            >
              <span
                className="pointer-events-none absolute -inset-4 z-0 rounded-full opacity-80 blur-2xl dark:opacity-70"
                style={{ backgroundColor: scoreHalo }}
                aria-hidden
              />
              <span className="absolute inset-[2px] z-10 rounded-full border border-hairline bg-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-white/10 dark:bg-surface" />
              <div className="relative z-20 flex flex-col items-center justify-center leading-none">
                <div className="flex items-end gap-0.5">
                  <span className="tabular-nums text-[15px] font-semibold tracking-normal text-text-primary dark:text-white sm:text-[24px]">
                    {scoreEstimated ? '≈' : ''}{scoreValue}
                  </span>
                  <span className="mb-[2px] text-[7px] font-semibold uppercase tracking-[0.06em] text-text-secondary dark:text-white/80 sm:mb-[3px] sm:text-[8px] sm:tracking-[0.18em]">
                    /10
                  </span>
                </div>
                <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-[0.1em] text-text-secondary dark:text-white/80 sm:mt-1 sm:text-[9px] sm:tracking-[0.16em]">
                  {scoreEstimated ? reviewCopy.short : 'Score'}
                </span>
              </div>
            </div>
          </div>
        ) : null}
        <div className="min-h-7 min-w-0 pr-11 sm:min-h-8 sm:pr-24">
          {card.provider || card.badge ? (
            <div className="flex flex-wrap items-center gap-2">
              {card.provider ? (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[color:var(--provider-badge-border)] bg-[color:var(--provider-badge-bg)] px-1.5 py-1 text-[9px] font-semibold tracking-normal text-[color:var(--provider-badge-text)] shadow-[0_7px_18px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-sm dark:border-[color:var(--provider-badge-border-dark)] dark:bg-[color:var(--provider-badge-bg-dark)] dark:text-[color:var(--provider-badge-text-dark)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[11px]">
                  <EngineIcon
                    engine={{ id: card.engineId ?? card.id, label: card.label, brandId: card.brandId ?? undefined }}
                    size={14}
                    framed={false}
                    rounded="full"
                    className="shrink-0"
                  />
                  <span className="truncate">{card.provider}</span>
                </span>
              ) : null}
              {card.badge === 'new' ? (
                <span
                  data-model-novelty="new"
                  className="inline-flex shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-[9px] font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200 sm:px-2 sm:text-[11px]"
                >
                  {t('nav.badges.new')}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <h3 className="mt-2.5 line-clamp-2 pr-8 text-balance text-[16px] font-semibold leading-[1.08] tracking-normal text-text-primary dark:text-white sm:mt-4 sm:pr-20 sm:text-[24px]">
          {card.label}
        </h3>

        {launchReview || scoreEstimated ? (
          <Link
            href={{ pathname: '/benchmarks', hash: `review-${card.id}` }}
            prefetch={launchReview ? false : undefined}
            title={launchReview?.disclosure ?? card.scoreReview?.disclosure[locale]}
            data-score-review={launchReview ? 'launch-editorial' : 'editorial-estimated'}
            className="mt-2 text-[10px] font-medium text-text-secondary underline underline-offset-2 sm:text-xs"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {launchReview?.label ?? reviewCopy.label}
          </Link>
        ) : null}

        {card.strengths?.length ? (
          <p className="mt-3 flex items-center gap-1 text-[9px] leading-4 text-text-secondary dark:text-white/90 sm:mt-7 sm:gap-2 sm:text-[12px] sm:leading-5">
            <span
              className="h-2 w-2 shrink-0 rounded-full border-2 border-white shadow-[0_0_0_1px_color-mix(in_srgb,currentColor_18%,transparent),0_0_14px_currentColor] dark:border-slate-950 sm:h-2.5 sm:w-2.5"
              style={{ backgroundColor: accent, color: accent }}
              aria-hidden
            />
            <span className="min-w-0 truncate">
              <span className="font-semibold text-text-primary dark:text-white">{strengthsLabel}:</span>{' '}
              {card.strengths.join(' · ')}
            </span>
          </p>
        ) : null}

        {card.stats ? (
          <>
            <div className="mt-3 flex flex-wrap gap-1.5 sm:hidden" aria-label="Model quick specs">
              <span className="rounded-[7px] border border-[color:var(--spec-panel-border)] bg-[image:var(--spec-panel-bg)] px-2 py-1.5 text-[10px] font-semibold tabular-nums text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.94)] dark:border-[color:var(--spec-panel-border-dark)] dark:bg-[image:var(--spec-panel-bg-dark)] dark:text-white dark:shadow-none">
                <span className="sr-only">{statsLabels.from}: </span>
                {card.stats.priceFrom ?? '-'}
              </span>
              <span className="rounded-[7px] border border-[color:var(--spec-panel-border)] bg-[image:var(--spec-panel-bg)] px-2 py-1.5 text-[10px] font-semibold tabular-nums text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.94)] dark:border-[color:var(--spec-panel-border-dark)] dark:bg-[image:var(--spec-panel-bg-dark)] dark:text-white dark:shadow-none">
                <span className="sr-only">
                  {card.statsLabels?.duration ? statsLabels.typeLong : statsLabels.maxDurLong}:{' '}
                </span>
                {card.stats.maxDuration ?? '-'}
              </span>
              <span className="rounded-[7px] border border-[color:var(--spec-panel-border)] bg-[image:var(--spec-panel-bg)] px-2 py-1.5 text-[10px] font-semibold tabular-nums text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.94)] dark:border-[color:var(--spec-panel-border-dark)] dark:bg-[image:var(--spec-panel-bg-dark)] dark:text-white dark:shadow-none">
                <span className="sr-only">{statsLabels.maxResLong}: </span>
                {card.stats.maxResolution ?? '-'}
              </span>
            </div>
            <dl
              className="mt-5 hidden grid-cols-3 overflow-hidden rounded-[12px] border border-[color:var(--spec-panel-border)] bg-[image:var(--spec-panel-bg)] text-text-secondary shadow-[0_8px_22px_rgba(15,23,42,0.035),inset_0_1px_0_rgba(255,255,255,0.94)] dark:border-[color:var(--spec-panel-border-dark)] dark:bg-[image:var(--spec-panel-bg-dark)] dark:text-white/84 dark:shadow-none sm:grid"
            >
            <div className="min-w-0 border-r border-r-[color:var(--spec-divider)] px-2 py-2.5 dark:border-r-[color:var(--spec-divider-dark)] sm:px-4 sm:py-3.5">
              <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-text-secondary dark:text-white/80">
                {statsLabels.from}
              </dt>
              <dd className={`${secondarySpecValueClass} ${priceValueClass} whitespace-nowrap`}>
                {card.stats.priceFrom ?? '—'}
              </dd>
            </div>
            <div className="min-w-0 border-r border-r-[color:var(--spec-divider)] px-2 py-2.5 dark:border-r-[color:var(--spec-divider-dark)] sm:px-4 sm:py-3.5">
              <dt
                className="whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.18em] text-text-secondary dark:text-white/80"
                aria-label={card.statsLabels?.duration ? statsLabels.typeLong : statsLabels.maxDurLong}
              >
                {card.statsLabels?.duration ? statsLabels.typeShort : statsLabels.maxDurShort}
              </dt>
              <dd className={`${secondarySpecValueClass} text-[12px] sm:text-[19px]`}>
                {card.stats.maxDuration ?? '—'}
              </dd>
            </div>
            <div className="min-w-0 px-2 py-2.5 sm:px-4 sm:py-3.5">
              <dt
                className="whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.18em] text-text-secondary dark:text-white/80"
                aria-label={statsLabels.maxResLong}
              >
                {statsLabels.maxResShort}
              </dt>
              <dd className={`${secondarySpecValueClass} ${maxResolutionValueClass} whitespace-nowrap`}>
                {card.stats.maxResolution ?? '—'}
              </dd>
            </div>
            </dl>
          </>
        ) : null}

        {visibleCapabilities.length ? (
          <div className="mt-3 flex flex-wrap items-center gap-1 sm:mt-4 sm:gap-2.5">
            {visibleCapabilities.map((cap, index) => {
              const tooltip = cap === 'Audio' ? audioAvailableLabel : capabilityTooltips[cap] ?? cap;
              const CapabilityIcon = getCapabilityIcon(cap);
              return (
                <span
                  key={cap}
                  title={tooltip}
                  aria-label={tooltip}
                  className={`min-h-6 items-center gap-1 rounded-[7px] border border-[color:var(--chip-border)] bg-[color:var(--chip-bg)] px-1.5 py-[0.24rem] text-[9px] font-semibold tracking-normal text-[color:var(--chip-text)] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_1px_2px_rgba(15,23,42,0.025)] transition group-hover:border-[color:var(--card-border-hover)] dark:border-[color:var(--chip-border-dark)] dark:bg-[color:var(--chip-bg-dark)] dark:text-[color:var(--chip-text-dark)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] dark:group-hover:border-[color:var(--card-border-hover-dark)] sm:min-h-7 sm:gap-1.5 sm:rounded-[8px] sm:px-2.5 sm:py-[0.34rem] sm:text-[10px] ${
                    index > 2 ? 'hidden sm:inline-flex' : 'inline-flex'
                  }`}
                >
                  <CapabilityIcon className="h-2.5 w-2.5 sm:h-3 sm:w-3" strokeWidth={2.2} aria-hidden />
                  {cap}
                </span>
              );
            })}
          </div>
        ) : null}

        <div className="mt-3 min-h-[3.35rem] sm:mt-6 sm:min-h-[5.35rem]">
          <p className="line-clamp-3 text-[10px] font-semibold leading-[1.45] text-text-secondary dark:text-white/[0.9] sm:line-clamp-4 sm:text-[13px] sm:leading-[1.55]">
            {card.description}
          </p>
        </div>
        {card.priceNote ? (
          card.priceNoteHref ? (
            <Link
              href={card.priceNoteHref}
              prefetch={false}
              className="mt-3 inline-flex items-center rounded-full border border-[color:var(--price-note-border)] bg-[color:var(--price-note-bg)] px-3 py-1.5 text-[11px] font-medium tracking-[0.02em] text-slate-600 transition hover:text-slate-950 dark:border-[color:var(--price-note-border-dark)] dark:bg-[color:var(--price-note-bg-dark)] dark:text-white/82 dark:hover:text-white"
              onClick={(event) => event.stopPropagation()}
            >
              {card.priceNote}
            </Link>
          ) : (
            <span
              className="mt-3 inline-flex items-center rounded-full border border-[color:var(--price-note-border)] bg-[color:var(--price-note-bg)] px-3 py-1.5 text-[11px] font-medium tracking-[0.02em] text-slate-600 dark:border-[color:var(--price-note-border-dark)] dark:bg-[color:var(--price-note-bg-dark)] dark:text-white/82"
            >
              {card.priceNote}
            </span>
          )
        ) : null}
        <div className="mt-auto pt-4 sm:pt-5">
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-2">
            {compareMode && canCompareCard ? (
              <label
                className={`inline-flex items-center gap-3 text-sm font-medium transition ${
                  selected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-white/84'
                }`}
                title={compareTooltip}
                onClick={(event) => event.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={handleCompareToggle}
                  onClick={(event) => event.stopPropagation()}
                  className="peer sr-only"
                  aria-label={formatTemplate(compareAria, { engine: card.label })}
                />
                <span className="grid h-5 w-5 place-items-center rounded-[6px] border border-slate-300/90 bg-white text-[12px] text-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.88)] transition peer-checked:border-emerald-500 peer-checked:bg-emerald-500 peer-checked:text-white dark:border-white/18 dark:bg-white/[0.02] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                  ✓
                </span>
                {!hideCompare ? <span>{compareLabel}</span> : null}
              </label>
            ) : null}
            <Link
              href={card.href}
              prefetch={false}
              className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-text-primary px-3 py-2 text-[12px] font-semibold tracking-normal text-bg shadow-[0_12px_24px_rgba(15,23,42,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-text-secondary dark:bg-white dark:text-slate-950 dark:hover:bg-white/90 sm:w-auto sm:px-3"
              aria-label={viewSpecsAria}
              onClick={(event) => event.stopPropagation()}
            >
              {viewSpecsText}
              <span className="sr-only"> — {card.label}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2.2} aria-hidden />
            </Link>
            {!compareMode && showCompareAction ? (
              <Link
                href={card.compareHref!}
                prefetch={false}
                className="hidden min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-bg px-2.5 py-2 text-[12px] font-semibold tracking-normal text-text-primary transition hover:border-text-muted hover:bg-surface-2 sm:inline-flex"
                aria-label={compareActionAria}
                onClick={(event) => event.stopPropagation()}
              >
                <Scale className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden />
                {cardActions.compare}
              </Link>
            ) : null}
            {!compareMode && showCompareModeAction ? (
              <button
                type="button"
                className="hidden min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-bg px-2.5 py-2 text-[12px] font-semibold tracking-normal text-text-primary transition hover:border-text-muted hover:bg-surface-2 sm:inline-flex"
                aria-label={compareActionAria}
                onClick={handleCompareToggle}
              >
                <Scale className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden />
                {cardActions.compare}
              </button>
            ) : null}
            {!compareMode && card.examplesHref ? (
              <Link
                href={card.examplesHref}
                prefetch={false}
                className="hidden min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-bg px-2.5 py-2 text-[12px] font-semibold tracking-normal text-text-primary transition hover:border-text-muted hover:bg-surface-2 sm:inline-flex"
                aria-label={examplesAria}
                onClick={(event) => event.stopPropagation()}
              >
                <Images className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden />
                {cardActions.examples}
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
