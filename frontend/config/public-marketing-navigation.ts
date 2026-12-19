import { FOOTER_COMPARISONS, FOOTER_EXAMPLES, FOOTER_MODELS } from './marketing-footer';
import {
  MARKETING_NAV_ASSISTANTS, MARKETING_NAV_BEST_FOR_HUB, MARKETING_NAV_DROPDOWNS, MARKETING_SITE_NAV_LINKS, MARKETING_VIDEO_RELEASES,
} from './navigation';

// Resolve publication once on the server. Interactive marketing navigation needs
// the public destinations, not the catalog and pair policy used to choose them.
function classicDropdowns() {
  const menu = MARKETING_NAV_DROPDOWNS.models;
  if (!menu || !MARKETING_VIDEO_RELEASES.length) return MARKETING_NAV_DROPDOWNS;
  const promoted = new Set(MARKETING_VIDEO_RELEASES.map(item => item.key));
  const ranked = [...MARKETING_VIDEO_RELEASES, ...menu.items.filter(item => !promoted.has(item.key))];
  return {
    ...MARKETING_NAV_DROPDOWNS,
    models: {
      ...menu,
      items: ranked.slice(0, menu.items.length),
      sections: menu.sections?.map(section => section.key !== 'moreModels' ? section : {
        ...section,
        items: [...ranked.slice(menu.items.length), ...section.items.filter(item => !promoted.has(item.key))],
      }),
    },
  };
}

export const marketingHeaderNavigation = { links: MARKETING_SITE_NAV_LINKS, dropdowns: classicDropdowns() };
export const marketingFooterNavigation = {
  models: [...MARKETING_VIDEO_RELEASES, ...FOOTER_MODELS].slice(0, FOOTER_MODELS.length),
  comparisons: FOOTER_COMPARISONS, examples: FOOTER_EXAMPLES,
  bestFor: MARKETING_NAV_BEST_FOR_HUB, assistants: MARKETING_NAV_ASSISTANTS,
};

export type MarketingHeaderNavigation = typeof marketingHeaderNavigation;
export type MarketingFooterNavigation = typeof marketingFooterNavigation & {
  guides?: typeof MARKETING_NAV_ASSISTANTS;
};
