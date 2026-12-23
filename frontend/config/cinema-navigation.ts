import { FOOTER_MODELS } from './marketing-footer';
import {
  MARKETING_FOOTER_EXAMPLES, MARKETING_NAV_BEST_FOR_USE_CASES, MARKETING_NAV_MODELS, MARKETING_VIDEO_RELEASES,
  type MarketingNavItem, type MarketingNavDropdown,
} from './navigation';
import { marketingHeaderNavigation, marketingFooterNavigation } from './public-marketing-navigation';
import { createPublishedComparisonSlugLookup } from '@/lib/compare-hub/pairs';
import { CINEMA_EXAMPLE_FAMILIES } from '@/lib/examples/familyOrder';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';
import type { AppLocale } from '@/i18n/locales';
import { withCinemaPanels } from './cinema-dropdowns';
import { cinemaComparisons } from './cinema-comparisons';
import { listRuntimeModels } from './model-runtime';

// The public projections still decide eligibility. Reorder a copy only, so a
// staged menu cannot silently remove a launch or alter the fallback footer.
function first(items: readonly MarketingNavItem[], keys: string[]) {
  return [...keys.flatMap(key => items.filter(item => item.key === key)), ...items.filter(item => !keys.includes(item.key))];
}
const models = [...MARKETING_VIDEO_RELEASES.map(item => item.key), 'magi-2', 'seedance-2-5', 'happywan', 'wan-3', 'kling-v4', 'seedance-2-5-flash', 'kling-v4-flash'];
const families = ['all-examples', ...CINEMA_EXAMPLE_FAMILIES];

function comparisons(items: MarketingNavItem[], locale: AppLocale, includeVersions = false) {
  const featured = [...cinemaComparisons(locale), ...includeVersions ? [['wan-3-vs-wan-3-prime', 'Wan 3 vs Wan 3 Prime']] : []];
  const local = items.filter(item => isComparisonIndexable(locale, item.key));
  const published = createPublishedComparisonSlugLookup(listRuntimeModels());
  const additions: MarketingNavItem[] = [];
  for (const [key,label] of featured) {
    if (local.some(item => item.key === key) || !published(key) || !isComparisonIndexable(locale, key)) continue;
    additions.push({
      key, label, href: { pathname: '/ai-video-engines/[slug]', params: { slug: key } },
      comparisonBrands: key.split('-vs-').map(id => ({ id, brandId: MARKETING_NAV_MODELS.find(item => item.key === id)?.brandId })),
    });
  }
  return first([...local, ...additions], [
    'kling-v4-5-preview-vs-seedance-2-6', 'kling-v4-vs-kling-v4-5-preview',
    ...featured.map(([key]) => key),
  ]);
}

export function cinemaHeader(locale: AppLocale = 'en') {
  const dropdowns = { ...marketingHeaderNavigation.dropdowns };
  if (dropdowns.models) {
    const menu = dropdowns.models;
    const more = menu.sections?.find(section => section.key === 'moreModels');
    dropdowns.models = {
      ...menu, items: first([...menu.items, ...more?.items ?? []], models),
      sections: menu.sections?.filter(section => section !== more),
    };
  }
  if (dropdowns.examples) dropdowns.examples = { ...dropdowns.examples, items: first(dropdowns.examples.items, families) };
  if (dropdowns.compare) dropdowns.compare = { ...dropdowns.compare, items: comparisons(dropdowns.compare.items, locale, true) };
  if (dropdowns.connect?.items.some(item => item.key === 'chatgpt')) {
    dropdowns.connect = assistantMenu(dropdowns.connect);
  }
  return { ...marketingHeaderNavigation, dropdowns: withCinemaPanels(dropdowns, locale, models) };
}

function assistantMenu(menu: MarketingNavDropdown): MarketingNavDropdown {
  const items = first(menu.items, ['chatgpt', 'claude', 'codex', 'openclaw', 'n8n']);
  return {
    ...menu, triggerLabel: 'ChatGPT & MCP',
    items: [
      ...items.map(item => {
        if (item.key === 'chatgpt') return { ...item, badge: 'new' as const };
        if (item.key === 'codex') return { ...item, logo: '/media/mcp/hub-redesign/codex.png' };
        return item;
      }),
      ...items.some(item => item.key === 'glama') ? [] : [
        { key: 'glama', label: 'Glama', href: '/integrations/glama', logo: '/media/mcp/hub-redesign/glama.svg' },
      ],
    ],
  };
}

function retain(items: MarketingNavItem[], pool: MarketingNavItem[], key: string) {
  return items.some(item => item.key === key) ? items : [...items, ...pool.filter(item => item.key === key)];
}

export function cinemaFooter(locale: AppLocale = 'en') {
  const base = marketingFooterNavigation;
  return {
    ...base,
    models: first([...MARKETING_VIDEO_RELEASES, ...retain(FOOTER_MODELS, MARKETING_NAV_MODELS, 'kling-v4-flash')], models),
    comparisons: comparisons(base.comparisons, locale),
    examples: first(retain(base.examples, MARKETING_FOOTER_EXAMPLES, 'hailuo'), families),
    assistants: first(base.assistants, ['chatgpt', 'claude', 'codex', 'openclaw', 'n8n']),
    guides: MARKETING_NAV_BEST_FOR_USE_CASES,
  };
}
