'use client';

import clsx from 'clsx';
import Image from 'next/image';
import { useLocale } from 'next-intl';
import { getBenchmarkScoreReviewCopy } from '@/lib/benchmark-score-review';
import type { AppLocale } from '@/i18n/locales';
import { Check, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EngineIcon } from '@/components/ui/EngineIcon';
import engineCatalog from '@/config/engine-catalog.json';
import { getModelFamilyDefinition } from '@/config/model-families';
import { getEngineSelectFamilyRank } from '@/lib/engine-family-priority';
import { formatEngineSelectScore, getCompactModeLabel } from '@/components/ui/engine-select/engine-select-helpers';
import type { SelectOption } from '@/components/ui/SelectMenu';
import type { Mode } from '@/types/engines';
import type { BenchmarkLaunchScoreDisplay } from '@/lib/benchmark-launch-reviews';

type CompareEngineFamilySelectProps = {
  options: SelectOption[];
  value: string;
  disabledValue?: string;
  searchPlaceholder: string;
  noResultsLabel: string;
  engineScores?: Record<string, number | null | undefined>;
  engineScoreReviews?: Record<string, 'editorial-estimated'>;
  engineLaunchScores?: BenchmarkLaunchScoreDisplay;
  buttonClassName?: string;
  triggerActionLabel?: string;
  triggerIconSize?: number;
  artwork?: { src?: string; side: string };
  onChange: (value: string) => void;
};

type CatalogMeta = {
  modelSlug: string;
  marketingName: string;
  provider?: string;
  brandId?: string | null;
  family?: string | null;
  versionLabel?: string | null;
  surfaces?: {
    app?: {
      discoveryRank?: number;
    };
  };
  modes?: Array<{ mode?: string }>;
};

type GroupedOption = {
  value: string;
  label: string;
  disabled: boolean;
  meta: CatalogMeta | null;
};

type OptionGroup = {
  id: string;
  label: string;
  brandId?: string;
  options: GroupedOption[];
  rank: number;
};

type DropdownPosition = {
  left: number;
  maxHeight: number;
  top: number;
  width: number;
};

const FAMILY_LABEL_OVERRIDES: Record<string, string> = {
  'luma-uni': 'Luma Uni',
};

function rawOptionLabel(option: SelectOption): string {
  return typeof option.label === 'string' ? option.label : String(option.value);
}

function titleCase(value: string) {
  return value
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function familyLabel(familyId: string) {
  return getModelFamilyDefinition(familyId)?.label ?? FAMILY_LABEL_OVERRIDES[familyId] ?? titleCase(familyId);
}

function familyBrandId(familyId: string, option: GroupedOption) {
  return getModelFamilyDefinition(familyId)?.brandId ?? option.meta?.brandId ?? undefined;
}

// Punctuation varies between the slug, the model picker and what people type.
// A named family always ranks above an incidental substring (MAGI vs Imagine).
function searchKey(value: string) {
  return value.toLowerCase().replace(/[-_.\s]+/g, '');
}

function matchRank(query: string, names: Array<string | null | undefined>) {
  let rank = Infinity;
  for (const name of names) {
    if (!name) continue;
    const key = searchKey(name);
    if (key === query) return 0;
    if (key.startsWith(query)) rank = 1;
    else if (key.includes(query)) rank = Math.min(rank, 2);
  }
  return rank;
}

export function searchFamilies(groups: OptionGroup[], query: string): OptionGroup[] {
  const key = searchKey(query);
  if (!key) return groups;
  const matches = groups.map(group => {
    const family = matchRank(key, [group.id, group.label]);
    const options = group.options.map(option => ({
      option,
      rank: Math.min(family, matchRank(key, [
        option.value, option.label, option.meta?.marketingName, option.meta?.family, option.meta?.provider,
      ])),
    })).filter(entry => Number.isFinite(entry.rank)).sort((a, b) => a.rank - b.rank);
    return { group, options };
  });
  return matches
    .filter(({ options }) => options.length > 0)
    .sort((a, b) => a.options[0].rank - b.options[0].rank)
    .map(({ group, options }) => ({ ...group, options: options.map(entry => entry.option) }));
}

function getOptionScore(option: GroupedOption, engineScores?: Record<string, number | null | undefined>) {
  const score = engineScores?.[option.value];
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

function getDropdownPosition(trigger: HTMLButtonElement): DropdownPosition {
  const rect = trigger.getBoundingClientRect();
  const viewportPadding = 12;
  const width = Math.min(window.innerWidth - viewportPadding * 2, 620);
  const centeredLeft = rect.left + rect.width / 2 - width / 2;
  const left = Math.max(viewportPadding, Math.min(centeredLeft, window.innerWidth - width - viewportPadding));
  // A large artwork trigger can end close to the bottom of a small viewport.
  const available = window.innerHeight - 2 * viewportPadding;
  const top = Math.max(viewportPadding, Math.min(rect.bottom + 8, window.innerHeight - viewportPadding - Math.min(350, available)));
  return {
    left,
    maxHeight: window.innerHeight - top - viewportPadding,
    top,
    width,
  };
}

function ScoreBadge({ value, estimatedLabel }: { value: string; estimatedLabel?: string }) {
  const numeric = Number(value);
  const progress = Number.isFinite(numeric) ? Math.max(0, Math.min(100, numeric <= 10 ? numeric * 10 : numeric)) : 0;
  const ringColor = progress < 83 ? '#f59e0b' : '#10b981';
  const textTone = progress < 83 ? 'text-amber-700' : 'text-text-primary';
  return (
    <span
      aria-label={`${estimatedLabel ?? 'Score'} ${value}/10`}
      title={estimatedLabel}
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full p-[2px]"
      style={{
        background: `conic-gradient(${ringColor} 0% ${progress}%, rgba(148,163,184,0.22) ${progress}% 100%)`,
      }}
    >
      <span className={clsx('grid h-full w-full place-items-center rounded-full bg-surface text-[9px] font-semibold leading-none', textTone)}>
        {estimatedLabel ? '≈' : ''}{value}
      </span>
    </span>
  );
}

function buildGroups(
  options: SelectOption[],
  disabledValue?: string,
  engineScores?: Record<string, number | null | undefined>
): OptionGroup[] {
  const catalog = engineCatalog as CatalogMeta[];
  const catalogBySlug = new Map(catalog.map((entry) => [entry.modelSlug, entry]));
  const groups = new Map<string, GroupedOption[]>();
  options.forEach((option) => {
    const value = String(option.value);
    const meta = catalogBySlug.get(value) ?? null;
    const familyId = (meta?.family ?? meta?.brandId ?? value.split('-')[0] ?? 'other').toLowerCase();
    const groupOptions = groups.get(familyId) ?? [];
    groupOptions.push({
      value,
      label: rawOptionLabel(option),
      disabled: Boolean(option.disabled) || value === disabledValue,
      meta,
    });
    groups.set(familyId, groupOptions);
  });

  return Array.from(groups.entries())
    .map(([familyId, groupOptions]) => {
      const firstOption = groupOptions[0];
      const rank = getEngineSelectFamilyRank({ family: familyId });
      const sortedOptions = groupOptions.sort((a, b) => {
        const scoreA = getOptionScore(a, engineScores);
        const scoreB = getOptionScore(b, engineScores);
        if (scoreA != null || scoreB != null) {
          if (scoreA == null) return 1;
          if (scoreB == null) return -1;
          if (scoreA !== scoreB) return scoreB - scoreA;
        }
        const rankA = a.meta?.surfaces?.app?.discoveryRank ?? Number.MAX_SAFE_INTEGER;
        const rankB = b.meta?.surfaces?.app?.discoveryRank ?? Number.MAX_SAFE_INTEGER;
        if (rankA !== rankB) return rankA - rankB;
        return a.label.localeCompare(b.label);
      });
      return {
        id: familyId,
        label: familyLabel(familyId),
        brandId: familyBrandId(familyId, firstOption),
        options: sortedOptions,
        rank,
      };
    })
    .sort((a, b) => {
      if (a.rank !== b.rank) {
        if (a.rank === Number.MAX_SAFE_INTEGER) return 1;
        if (b.rank === Number.MAX_SAFE_INTEGER) return -1;
        return a.rank - b.rank;
      }
      const discoveryA = a.options[0]?.meta?.surfaces?.app?.discoveryRank ?? Number.MAX_SAFE_INTEGER;
      const discoveryB = b.options[0]?.meta?.surfaces?.app?.discoveryRank ?? Number.MAX_SAFE_INTEGER;
      if (discoveryA !== discoveryB) return discoveryA - discoveryB;
      return a.label.localeCompare(b.label);
    });
}

export function CompareEngineFamilySelect({
  options,
  value,
  disabledValue,
  searchPlaceholder,
  noResultsLabel,
  engineScores,
  engineScoreReviews,
  engineLaunchScores,
  buttonClassName,
  triggerActionLabel,
  triggerIconSize = 20,
  artwork,
  onChange,
}: CompareEngineFamilySelectProps) {
  const locale = useLocale();
  const modelNoun = locale === 'fr' ? 'modèle' : locale === 'es' ? 'modelo' : 'model';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition | null>(null);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const keyboardOpen = useRef(false);
  const [failedArtwork, setFailedArtwork] = useState<string>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const groups = useMemo(() => buildGroups(options, disabledValue, engineScores), [disabledValue, engineScores, options]);
  const selectedOption = useMemo(
    () => groups.flatMap((group) => group.options).find((option) => option.value === value) ?? null,
    [groups, value]
  );
  const selectedFamilyId =
    groups.find((group) => group.options.some((option) => option.value === value))?.id ?? groups[0]?.id ?? '';
  const [activeFamilyId, setActiveFamilyId] = useState(selectedFamilyId);
  const filteredGroups = useMemo(() => searchFamilies(groups, query), [groups, query]);
  const activeFamily = filteredGroups.find((group) => group.id === activeFamilyId) ?? filteredGroups[0] ?? null;

  const updateDropdownPosition = useCallback(() => {
    if (!triggerRef.current) return;
    setDropdownPosition(getDropdownPosition(triggerRef.current));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateDropdownPosition();
    if (keyboardOpen.current) searchRef.current?.focus({ preventScroll: true });

    function handleViewportChange() {
      updateDropdownPosition();
    }

    window.addEventListener('resize', handleViewportChange, { passive: true });
    window.addEventListener('scroll', handleViewportChange, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updateDropdownPosition]);

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlur={event => {
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (!open || event.altKey || event.ctrlKey || event.metaKey) return;
        const key = event.key;
        const inSearch = event.target === searchRef.current;
        if (key !== 'ArrowDown' && key !== 'ArrowUp' && (inSearch || (key !== 'Home' && key !== 'End'))) return;
        const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]:enabled'));
        if (!options.length) return;
        const index = options.findIndex(item => item === event.target);
        event.preventDefault();
        if (key === 'Home') options[0].focus();
        else if (key === 'End') options[options.length - 1].focus();
        else if (key === 'ArrowUp' && index === 0) searchRef.current?.focus();
        else if (key === 'ArrowUp') options[index < 0 ? options.length - 1 : index - 1].focus();
        else options[Math.min(index + 1, options.length - 1)].focus();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={event => {
          if (!open) {
            keyboardOpen.current = event.detail === 0;
            setQuery('');
            setActiveFamilyId(selectedFamilyId);
            updateDropdownPosition();
          }
          setOpen((current) => !current);
        }}
        className={clsx(
          'flex h-9 w-full max-w-[220px] min-w-0 items-center justify-between gap-2 rounded-[10px] border border-hairline bg-bg/80 px-3 py-2 text-[12px] font-semibold text-text-primary shadow-sm transition hover:border-[var(--brand-border)] hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-none sm:min-w-[180px] md:min-w-[210px]',
          buttonClassName,
          artwork && 'compare-illustrated-trigger'
        )}
        aria-label={artwork ? [artwork.side, selectedOption?.label ?? value].join(' · ') : undefined}
        aria-haspopup="listbox"
        aria-controls={open && activeFamily ? listId : undefined}
        aria-expanded={open}
      >
        {artwork && (
          <span className="compare-cover" aria-hidden="true">
            {artwork.src && failedArtwork !== artwork.src
              ? <Image onError={() => setFailedArtwork(artwork.src)} key={artwork.src} src={artwork.src} alt="" aria-hidden="true" fill
                  sizes="(max-width: 540px) 300px, 54vw" loading="eager" fetchPriority="high" />
              : <EngineIcon engine={{ id: value, label: selectedOption?.label ?? value, brandId: selectedOption?.meta?.brandId ?? undefined }} size={58} framed={false} />}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-2">
          <EngineIcon
            engine={{
              id: selectedOption?.value ?? value,
              label: selectedOption?.label ?? value,
              brandId: selectedOption?.meta?.brandId ?? undefined,
            }}
            size={triggerIconSize}
            className="shrink-0"
          />
          <span className="truncate">{selectedOption?.label ?? value}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {triggerActionLabel ? <span className="compare-engine-trigger-action">{triggerActionLabel}</span> : null}
          <ChevronDown aria-hidden="true" className={clsx('h-3.5 w-3.5 text-text-muted transition', open && 'rotate-180')} />
        </span>
      </button>

      {open && dropdownPosition ? (
        <div
          className="fixed z-50 overflow-x-hidden overflow-y-auto rounded-card border border-hairline bg-surface text-left shadow-float"
          style={{
            left: dropdownPosition.left,
            maxHeight: dropdownPosition.maxHeight,
            top: dropdownPosition.top,
            width: dropdownPosition.width,
          }}
        >
          <div className="border-b border-hairline p-2.5">
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                ref={searchRef}
                aria-label={searchPlaceholder}
                value={query}
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setActiveFamilyId(event.currentTarget.value ? '' : selectedFamilyId);
                }}
                placeholder={searchPlaceholder}
                className="h-8 w-full rounded-input border border-border bg-bg pl-8 pr-3 text-[12px] text-text-primary outline-none transition placeholder:text-text-muted focus:border-border-hover focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          {filteredGroups.length ? (
            <div className="grid min-h-[250px] min-w-0 max-sm:min-h-0 sm:grid-cols-[170px_minmax(0,1fr)]">
              <div className="min-w-0 border-b border-hairline bg-surface-2/60 sm:border-b-0 sm:border-r">
                <div className="flex w-full min-w-0 max-w-full snap-x gap-2 overflow-x-auto overscroll-x-contain p-2 [scrollbar-width:thin] sm:block sm:max-h-[350px] sm:space-y-1 sm:overflow-y-auto">
                  {filteredGroups.map((group) => {
                    const active = group.id === activeFamily?.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setActiveFamilyId(group.id)}
                        className={clsx(
                          'flex min-w-[116px] snap-start items-center gap-2 rounded-input border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-full sm:min-w-0',
                          active
                            ? 'border-brand/25 bg-surface text-text-primary shadow-sm'
                            : 'border-transparent text-text-secondary hover:bg-surface'
                        )}
                      >
                        <EngineIcon
                          engine={{ id: group.id, label: group.label, brandId: group.brandId }}
                          size={24}
                          className="shrink-0"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-semibold">{group.label}</span>
                          <span className="block text-[9px] text-text-muted">{group.options.length} {modelNoun}{group.options.length === 1 ? '' : 's'}</span>
                        </span>
                        <ChevronRight aria-hidden="true" className={clsx('hidden h-3.5 w-3.5 sm:block', active ? 'text-brand' : 'text-text-muted')} />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="min-w-0">
                <ul className="max-h-[min(36vh,300px)] overflow-y-auto overscroll-contain p-2 sm:max-h-[350px]" role="listbox" id={listId} aria-label={activeFamily?.label}>
                  {activeFamily?.options.map((option) => {
                    const active = option.value === value;
                    const score = formatEngineSelectScore(engineScores?.[option.value]);
                    const launch = engineLaunchScores?.[option.value];
                    const modes = option.meta?.modes
                      ?.map((entry) => entry.mode)
                      .filter((mode): mode is Mode => Boolean(mode))
                      .slice(0, 3);
                    return (
                      <li key={option.value} role="presentation">
                        <button
                          type="button"
                          disabled={option.disabled}
                          onClick={() => {
                            if (option.disabled) return;
                            onChange(option.value);
                            setQuery('');
                            setOpen(false);
                            triggerRef.current?.focus({ preventScroll: true });
                          }}
                          className={clsx(
                            'flex w-full items-center gap-2.5 rounded-input px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            option.disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-surface-2',
                            active && 'bg-surface-2'
                          )}
                          role="option"
                          aria-selected={active}
                          aria-disabled={option.disabled}
                        >
                          <EngineIcon
                            engine={{ id: option.value, label: option.label, brandId: option.meta?.brandId ?? undefined }}
                            size={28}
                            className="shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-text-primary">{option.label}</span>
                            <span className="block truncate text-[11px] text-text-secondary">
                              {option.meta?.provider ?? option.meta?.family ?? activeFamily.label}
                              {option.meta?.versionLabel ? ` - ${option.meta.versionLabel}` : ''}
                            </span>
                            {modes?.length ? (
                              <span className="mt-1 flex flex-wrap gap-1">
                                {modes.map((mode) => (
                                  <span
                                    key={`${option.value}-${mode}`}
                                    className="rounded-[6px] border border-hairline bg-surface px-1 py-0.5 text-[8px] font-semibold uppercase text-text-muted"
                                  >
                                    {getCompactModeLabel(mode)}
                                  </span>
                                ))}
                              </span>
                            ) : null}
                          </span>
                          {launch ? (
                            <span className="max-w-24 shrink-0 text-right leading-tight">
                              <span className="block text-xs font-semibold tabular-nums">{launch.value}/10</span>
                              <span className="block text-[11px] text-text-secondary">{launch.label}</span>
                            </span>
                          ) : score ? <ScoreBadge value={score} estimatedLabel={engineScoreReviews?.[option.value] === 'editorial-estimated' ? getBenchmarkScoreReviewCopy(locale as AppLocale).label : undefined} /> : null}
                          {active ? <Check aria-hidden="true" className="h-4 w-4 text-brand" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-text-muted">{noResultsLabel}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
